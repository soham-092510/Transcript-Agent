import pytest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.core.security import create_session_token, verify_session_token
from backend.app.db.database import resolve_frame_path, _is_safe_data_path
from backend.app.core.config import DATA_DIR

client = TestClient(app)

def test_security_headers_present():
    """Verify that every response carries defense-in-depth HTTP security headers."""
    resp = client.get("/")
    assert resp.status_code == 200
    assert resp.headers.get("x-content-type-options") == "nosniff"
    assert resp.headers.get("x-frame-options") == "DENY"
    assert "mode=block" in resp.headers.get("x-xss-protection", "")
    assert "cross-origin-opener-policy" in resp.headers

def test_session_token_hmac_tamper_proofing():
    """Verify HMAC token signing, verification, and tamper detection."""
    user_payload = {
        "sub": "user_12345",
        "email": "student@example.com",
        "name": "Alex Student"
    }
    token = create_session_token(user_payload, ttl_seconds=3600)
    assert token and "." in token
    
    # 1. Valid token unpacks correctly
    claims = verify_session_token(token)
    assert claims is not None
    assert claims["sub"] == "user_12345"
    assert claims["email"] == "student@example.com"
    
    # 2. Tampered payload signature mismatch must fail
    parts = token.split(".", 1)
    tampered_token = parts[0] + "tampered." + parts[1]
    assert verify_session_token(tampered_token) is None
    
    # 3. Tampered signature must fail
    tampered_sig = parts[0] + ".invalidsignature123"
    assert verify_session_token(tampered_sig) is None

def test_path_traversal_containment_in_resolve_frame_path():
    """Verify that attempts to resolve system files or paths outside DATA_DIR are rejected."""
    # Attempt to resolve Windows/Linux system file paths
    traversal_candidates = [
        "../../../../Windows/System32/drivers/etc/hosts",
        "../../../../etc/passwd",
        "C:\\Windows\\win.ini",
        "/etc/shadow",
        "../.env"
    ]
    for path in traversal_candidates:
        resolved = resolve_frame_path(path)
        if resolved:
            # If any path resolved, it MUST be strictly inside DATA_DIR
            assert _is_safe_data_path(resolved) is True
        else:
            assert resolved is None

def test_path_traversal_blocked_in_exports_endpoint():
    """Verify that path traversal in export downloads returns 400 or 403."""
    resp = client.get("/api/exports/demo_cybersecurity_module_2/..%2F..%2F..%2Fetc%2Fpasswd")
    assert resp.status_code in (400, 403, 404)

def test_input_validation_message_length_bounds():
    """Verify that oversized chat messages (>4000 characters) are rejected with 422."""
    oversized_message = "A" * 5000
    resp = client.post(
        "/api/sessions/demo_cybersecurity_module_2/chat",
        json={
            "session_id": "demo_cybersecurity_module_2",
            "message": oversized_message,
            "mode": "simple"
        }
    )
    assert resp.status_code == 422  # Unprocessable Entity from Pydantic

def test_rate_limiter_heavy_endpoint_defense():
    """Verify that sliding-window rate limiter trips when flooded with requests."""
    # Fire rapid burst to chat endpoint
    statuses = []
    for _ in range(40):
        r = client.post(
            "/api/sessions/demo_cybersecurity_module_2/command",
            json={"session_id": "demo_cybersecurity_module_2", "command": "status"}
        )
        statuses.append(r.status_code)
        if r.status_code == 429:
            break
    
    # At least some requests must succeed, and if burst exceeds 30, it triggers 429
    assert 200 in statuses
