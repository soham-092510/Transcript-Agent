import hmac
import hashlib
import base64
import json
import time
import secrets
import logging
from typing import Optional, Dict, Any
from fastapi import Header, HTTPException, status
import httpx

from backend.app.core.config import settings

logger = logging.getLogger(__name__)

# Fallback in-memory secret if not configured in environment
_RUNTIME_SECRET = secrets.token_hex(32)

def get_session_secret() -> bytes:
    configured = getattr(settings, "SESSION_SECRET", None)
    if configured and len(configured) >= 16:
        return configured.encode("utf-8")
    # Persist a local machine secret outside repo logs so encrypted provider keys survive server restarts
    key_file = settings.DB_PATH.parent / ".vault_key"
    try:
        if key_file.exists():
            raw = key_file.read_text(encoding="utf-8").strip()
            if len(raw) >= 32:
                return raw.encode("utf-8")
        key_file.parent.mkdir(parents=True, exist_ok=True)
        generated = secrets.token_hex(32)
        key_file.write_text(generated, encoding="utf-8")
        return generated.encode("utf-8")
    except Exception:
        return _RUNTIME_SECRET.encode("utf-8")

def _derive_vault_keys(salt: bytes) -> tuple[bytes, bytes]:
    master = hashlib.pbkdf2_hmac("sha256", get_session_secret(), salt, 50_000, dklen=64)
    return master[:32], master[32:]

def encrypt_secret(plaintext: str) -> str:
    """
    Encrypts a provider API key using PBKDF2-SHA256 + SHA256-CTR stream cipher + HMAC-SHA256 tag.
    Never stores raw API keys in SQLite or logs.
    """
    if not plaintext:
        return ""
    salt = secrets.token_bytes(16)
    enc_key, mac_key = _derive_vault_keys(salt)
    data = plaintext.encode("utf-8")
    keystream = bytearray()
    counter = 0
    while len(keystream) < len(data):
        block = hashlib.sha256(enc_key + counter.to_bytes(8, "big")).digest()
        keystream.extend(block)
        counter += 1
    ciphertext = bytes(b ^ k for b, k in zip(data, keystream[:len(data)]))
    tag = hmac.new(mac_key, salt + ciphertext, hashlib.sha256).digest()
    blob = salt + tag + ciphertext
    return "enc:v1:" + base64.urlsafe_b64encode(blob).decode("utf-8")

def decrypt_secret(token: str) -> str:
    """Decrypts and verifies authenticity of an encrypted provider API key."""
    if not token:
        return ""
    if not token.startswith("enc:v1:"):
        return ""
    try:
        raw = base64.urlsafe_b64decode(token[7:].encode("utf-8"))
        if len(raw) < 48:
            return ""
        salt, tag, ciphertext = raw[:16], raw[16:48], raw[48:]
        enc_key, mac_key = _derive_vault_keys(salt)
        expected_tag = hmac.new(mac_key, salt + ciphertext, hashlib.sha256).digest()
        if not hmac.compare_digest(tag, expected_tag):
            return ""
        keystream = bytearray()
        counter = 0
        while len(keystream) < len(ciphertext):
            block = hashlib.sha256(enc_key + counter.to_bytes(8, "big")).digest()
            keystream.extend(block)
            counter += 1
        plaintext = bytes(b ^ k for b, k in zip(ciphertext, keystream[:len(ciphertext)]))
        return plaintext.decode("utf-8")
    except Exception:
        return ""

def mask_secret_hint(secret: str) -> str:
    if not secret:
        return ""
    s = secret.strip()
    if len(s) <= 8:
        return "*" * len(s)
    return f"{s[:4]}...{s[-4:]}"

def create_session_token(user_data: Dict[str, Any], ttl_seconds: int = 7 * 86400) -> str:
    """Creates a tamper-proof, HMAC-SHA256 signed session token."""
    now = int(time.time())
    payload = {
        "sub": str(user_data.get("sub", "")),
        "email": str(user_data.get("email", "")),
        "name": str(user_data.get("name", "")),
        "picture": str(user_data.get("picture", "")),
        "iat": now,
        "exp": now + ttl_seconds
    }
    
    payload_json = json.dumps(payload, separators=(',', ':'), sort_keys=True).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(payload_json).decode("utf-8").rstrip("=")
    
    secret = get_session_secret()
    sig = hmac.new(secret, b64_payload.encode("utf-8"), hashlib.sha256).digest()
    b64_sig = base64.urlsafe_b64encode(sig).decode("utf-8").rstrip("=")
    
    return f"{b64_payload}.{b64_sig}"

def verify_session_token(token: str) -> Optional[Dict[str, Any]]:
    """Validates an HMAC-SHA256 session token with constant-time signature comparison."""
    if not token or "." not in token:
        return None
    
    try:
        b64_payload, b64_sig = token.strip().split(".", 1)
        
        # Recompute expected signature
        secret = get_session_secret()
        expected_sig = hmac.new(secret, b64_payload.encode("utf-8"), hashlib.sha256).digest()
        b64_expected_sig = base64.urlsafe_b64encode(expected_sig).decode("utf-8").rstrip("=")
        
        # Constant-time comparison to prevent timing attacks
        if not hmac.compare_digest(b64_sig, b64_expected_sig):
            return None
        
        # Decode payload with padding restoration
        padding = "=" * (4 - (len(b64_payload) % 4)) if (len(b64_payload) % 4) != 0 else ""
        payload_bytes = base64.urlsafe_b64decode(b64_payload + padding)
        payload = json.loads(payload_bytes.decode("utf-8"))
        
        # Expiration check
        if payload.get("exp", 0) < time.time():
            return None
            
        return payload
    except Exception as e:
        logger.debug(f"Session token verification note: {e}")
        return None

async def verify_google_id_token(id_token_str: str) -> Dict[str, Any]:
    """
    Verifies a Google OpenID Connect ID token using Google's official public tokeninfo endpoint.
    Zero local client secret exposure required.
    """
    if not id_token_str or len(id_token_str) < 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Google ID token string."
        )
    
    google_url = f"https://oauth2.googleapis.com/tokeninfo?id_token={id_token_str.strip()}"
    try:
        async with httpx.AsyncClient(timeout=7.0) as client:
            resp = await client.get(google_url)
            
        if resp.status_code != 200:
            logger.warning(f"Google tokeninfo rejection: {resp.status_code} {resp.text}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google token verification failed or expired."
            )
            
        claims = resp.json()
        
        # Issuer verification
        issuer = claims.get("iss", "")
        if issuer not in ("accounts.google.com", "https://accounts.google.com"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token issuer."
            )
            
        # Client ID verification if configured
        expected_client_id = getattr(settings, "GOOGLE_CLIENT_ID", "")
        if expected_client_id and claims.get("aud") != expected_client_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token was not issued for this application."
            )
            
        # Return standardized profile
        return {
            "sub": claims.get("sub", ""),
            "email": claims.get("email", ""),
            "name": claims.get("name", claims.get("email", "Learner")),
            "picture": claims.get("picture", ""),
            "email_verified": claims.get("email_verified", "false").lower() == "true"
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error communicating with Google token service: {e}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach Google authentication server."
        )

async def get_current_user_optional(authorization: Optional[str] = Header(None)) -> Optional[Dict[str, Any]]:
    """
    Optional user dependency. If valid Bearer token is provided, returns user dict.
    If omitted or guest mode, returns None without throwing 401.
    """
    if not authorization or not authorization.startswith("Bearer "):
        return None
    
    token = authorization.split("Bearer ", 1)[1].strip()
    return verify_session_token(token)

async def get_current_user(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    """
    Strict user dependency. Throws 401 if token is missing or invalid.
    """
    user = await get_current_user_optional(authorization)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in with Google.",
            headers={"WWW-Authenticate": "Bearer"}
        )
    return user
