import base64
import json
import logging
import time
from typing import Any, Dict, List, Optional

import httpx

from backend.app.core.config import settings
from backend.app.core.security import decrypt_secret, encrypt_secret, mask_secret_hint
from backend.app.db.database import DatabaseManager

logger = logging.getLogger(__name__)

PROVIDER_CATALOG: Dict[str, Dict[str, Any]] = {
    "ollama": {
        "display_name": "Local Ollama",
        "default_model": settings.DEFAULT_LLM_MODEL,
        "recommended_models": ["qwen2.5:latest", "llama3.2:latest", "mistral:latest", "qwen2.5-vl:latest"],
        "requires_api_key": False,
        "capabilities": ["text", "structured"],
        "default_base_url": settings.OLLAMA_BASE_URL,
        "auth_note": "Runs locally on http://localhost:11434 with zero external API keys.",
    },
    "openai": {
        "display_name": "OpenAI GPT",
        "default_model": "gpt-4o-mini",
        "recommended_models": ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "o4-mini"],
        "requires_api_key": True,
        "capabilities": ["text", "vision", "structured", "tools"],
        "default_base_url": "https://api.openai.com/v1",
        "auth_note": "Official OpenAI API key required (platform.openai.com). Chrome chat login cannot provide API access.",
    },
    "gemini": {
        "display_name": "Google Gemini",
        "default_model": "gemini-2.5-flash",
        "recommended_models": ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
        "requires_api_key": True,
        "capabilities": ["text", "vision", "structured", "tools"],
        "default_base_url": "https://generativelanguage.googleapis.com/v1beta",
        "auth_note": "Official Google AI Studio Gemini API key required (aistudio.google.com). Chrome chat login cannot provide API access.",
    },
    "claude": {
        "display_name": "Anthropic Claude",
        "default_model": "claude-3-5-sonnet-latest",
        "recommended_models": ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"],
        "requires_api_key": True,
        "capabilities": ["text", "vision", "structured", "tools"],
        "default_base_url": "https://api.anthropic.com/v1",
        "auth_note": "Official Anthropic Console API key required (console.anthropic.com). Chrome chat login cannot provide API access.",
    },
}


class ProviderConnectionError(RuntimeError):
    """Raised when the selected active external provider fails and silent switching is disallowed."""


class UnifiedLLMProviderManager:
    """
    Single-Active-Provider Intelligence Engine Manager.
    Enforces strictly ONE active LLM provider at a time across Tutor, RAG, Agents,
    and Artifact Studio, with AES/HMAC-protected credential storage.
    """

    def _get_env_key(self, provider_name: str) -> str:
        if provider_name == "openai":
            return settings.OPENAI_API_KEY
        if provider_name == "gemini":
            return settings.GEMINI_API_KEY
        if provider_name == "claude":
            return settings.ANTHROPIC_API_KEY
        return ""

    def _resolve_api_key(self, provider_name: str, row: Optional[Dict[str, Any]] = None) -> str:
        if row is None:
            row = DatabaseManager.get_provider_config(provider_name)
        if row and row.get("encrypted_api_key"):
            decrypted = decrypt_secret(row["encrypted_api_key"])
            if decrypted:
                return decrypted
        return self._get_env_key(provider_name)

    def get_active_provider_name(self) -> str:
        cfg = DatabaseManager.get_active_provider_config()
        return cfg["provider_name"] if cfg else "ollama"

    def get_all_provider_statuses(self) -> Dict[str, Any]:
        rows = DatabaseManager.list_provider_configs()
        active_provider = "ollama"
        active_model = settings.DEFAULT_LLM_MODEL
        allow_fallback = False

        providers_out: List[Dict[str, Any]] = []
        for r in rows:
            pname = r["provider_name"]
            meta = PROVIDER_CATALOG.get(pname, {})
            key_val = self._resolve_api_key(pname, r)
            has_key = True if not meta.get("requires_api_key", True) else bool(key_val)
            hint = r.get("api_key_hint") or (mask_secret_hint(key_val) if key_val else "")
            caps = json.loads(r.get("capabilities") or "[]")
            if r.get("is_active"):
                active_provider = pname
                active_model = r.get("model_name") or meta.get("default_model", "")
                allow_fallback = bool(r.get("allow_ollama_fallback", 0))

            providers_out.append({
                "provider": pname,
                "display_name": r.get("display_name") or meta.get("display_name", pname),
                "model_name": r.get("model_name") or meta.get("default_model", ""),
                "recommended_models": meta.get("recommended_models", []),
                "is_active": bool(r.get("is_active")),
                "requires_api_key": bool(meta.get("requires_api_key", True)),
                "has_api_key": has_key,
                "api_key_hint": hint,
                "base_url": r.get("base_url") or meta.get("default_base_url", ""),
                "capabilities": caps,
                "allow_ollama_fallback": bool(r.get("allow_ollama_fallback", 0)),
                "auth_note": meta.get("auth_note", ""),
                "ready": True if pname == "ollama" else has_key,
            })

        return {
            "active_provider": active_provider,
            "active_model": active_model,
            "allow_ollama_fallback": allow_fallback,
            "providers": providers_out,
        }

    async def validate_provider_health(
        self,
        provider_name: str,
        api_key_override: Optional[str] = None,
        base_url_override: Optional[str] = None,
        model_override: Optional[str] = None,
    ) -> Dict[str, Any]:
        if provider_name not in PROVIDER_CATALOG:
            return {"ok": False, "provider": provider_name, "error": f"Unsupported provider '{provider_name}'."}

        meta = PROVIDER_CATALOG[provider_name]
        row = DatabaseManager.get_provider_config(provider_name) or {}
        base_url = (base_url_override or row.get("base_url") or meta["default_base_url"]).rstrip("/")
        model = model_override or row.get("model_name") or meta["default_model"]
        t0 = time.monotonic()

        if provider_name == "ollama":
            try:
                is_local = "localhost" in base_url or "127.0.0.1" in base_url
                async with httpx.AsyncClient(timeout=2.5, trust_env=not is_local) as client:
                    resp = await client.get(f"{base_url}/api/tags")
                latency_ms = int((time.monotonic() - t0) * 1000)
                if resp.status_code == 200:
                    models = [m.get("name", "") for m in resp.json().get("models", [])]
                    return {
                        "ok": True,
                        "provider": "ollama",
                        "model": model,
                        "installed_models": models,
                        "latency_ms": latency_ms,
                        "capabilities": meta["capabilities"],
                        "note": "Local Ollama server connected.",
                    }
                return {"ok": False, "provider": "ollama", "error": f"Ollama HTTP {resp.status_code}", "latency_ms": latency_ms}
            except Exception as e:
                latency_ms = int((time.monotonic() - t0) * 1000)
                return {
                    "ok": False,
                    "provider": "ollama",
                    "error": f"Ollama unreachable at {base_url} ({e.__class__.__name__}).",
                    "latency_ms": latency_ms,
                    "can_use_local_synth": True,
                }

        api_key = (api_key_override if api_key_override is not None else self._resolve_api_key(provider_name, row)).strip()
        if not api_key:
            return {
                "ok": False,
                "provider": provider_name,
                "requires_credentials": True,
                "error": f"{meta['display_name']} requires an official API key before activation.",
            }

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                if provider_name == "openai":
                    resp = await client.get(
                        f"{base_url}/models",
                        headers={"Authorization": f"Bearer {api_key}"},
                    )
                elif provider_name == "gemini":
                    resp = await client.get(
                        f"{base_url}/models",
                        headers={"x-goog-api-key": api_key},
                    )
                elif provider_name == "claude":
                    resp = await client.get(
                        f"{base_url}/models",
                        headers={"x-api-key": api_key, "anthropic-version": "2023-06-01"},
                    )
                else:
                    return {"ok": False, "provider": provider_name, "error": "Unsupported provider"}

            latency_ms = int((time.monotonic() - t0) * 1000)
            if resp.status_code in (200, 201):
                return {
                    "ok": True,
                    "provider": provider_name,
                    "model": model,
                    "latency_ms": latency_ms,
                    "capabilities": meta["capabilities"],
                    "note": f"{meta['display_name']} verified and ready.",
                }
            err_detail = resp.text[:200]
            return {
                "ok": False,
                "provider": provider_name,
                "status_code": resp.status_code,
                "latency_ms": latency_ms,
                "error": f"{meta['display_name']} authentication/connectivity check returned HTTP {resp.status_code}: {err_detail}",
            }
        except Exception as e:
            latency_ms = int((time.monotonic() - t0) * 1000)
            return {
                "ok": False,
                "provider": provider_name,
                "latency_ms": latency_ms,
                "error": f"Could not reach {meta['display_name']}: {e}",
            }

    async def switch_provider(
        self,
        provider_name: str,
        model_name: Optional[str] = None,
        api_key: Optional[str] = None,
        base_url: Optional[str] = None,
        allow_ollama_fallback: Optional[bool] = None,
        verify_live: bool = True,
    ) -> Dict[str, Any]:
        """
        One-click provider switching enforcing strictly one active provider at a time.
        Validates credentials/connectivity before activating external providers.
        """
        if provider_name not in PROVIDER_CATALOG:
            raise ValueError(f"Unsupported provider '{provider_name}'. Supported: {list(PROVIDER_CATALOG.keys())}")

        meta = PROVIDER_CATALOG[provider_name]
        existing = DatabaseManager.get_provider_config(provider_name) or {}

        effective_model = (model_name or existing.get("model_name") or meta["default_model"]).strip()
        effective_base = (base_url or existing.get("base_url") or meta["default_base_url"]).strip()

        updates: Dict[str, Any] = {
            "model_name": effective_model,
            "base_url": effective_base,
        }
        if allow_ollama_fallback is not None:
            updates["allow_ollama_fallback"] = 1 if allow_ollama_fallback else 0

        if api_key is not None:
            clean_key = api_key.strip()
            if clean_key:
                updates["encrypted_api_key"] = encrypt_secret(clean_key)
                updates["api_key_hint"] = mask_secret_hint(clean_key)

        resolved_key = api_key.strip() if (api_key and api_key.strip()) else self._resolve_api_key(provider_name, existing)
        if meta["requires_api_key"] and not resolved_key:
            return {
                "switched": False,
                "requires_credentials": True,
                "provider": provider_name,
                "error": f"Credentials required: provide a valid {meta['display_name']} API key to activate.",
                "status": self.get_all_provider_statuses(),
            }

        health = {"ok": True, "latency_ms": 0}
        if verify_live and provider_name != "ollama":
            health = await self.validate_provider_health(
                provider_name=provider_name,
                api_key_override=resolved_key,
                base_url_override=effective_base,
                model_override=effective_model,
            )
            if not health.get("ok"):
                # Save any updated key hint only if it worked; do NOT switch to a failing provider
                return {
                    "switched": False,
                    "provider": provider_name,
                    "error": health.get("error", "Provider validation failed."),
                    "health": health,
                    "status": self.get_all_provider_statuses(),
                }

        DatabaseManager.update_provider_config(provider_name, updates, set_active=True)

        # Keep settings in sync for legacy readers
        settings.ACTIVE_LLM_PROVIDER = provider_name
        if provider_name == "ollama":
            settings.DEFAULT_LLM_MODEL = effective_model

        return {
            "switched": True,
            "provider": provider_name,
            "model": effective_model,
            "health": health,
            "status": self.get_all_provider_statuses(),
        }

    async def call_active_external_provider(
        self,
        provider_name: str,
        prompt: str,
        system_prompt: Optional[str] = None,
        chat_history: Optional[List[Any]] = None,
        temperature: float = 0.6,
        timeout: float = 35.0,
        json_mode: bool = False,
        image_path: Optional[str] = None,
    ) -> Optional[str]:
        """Executes chat/vision inference against OpenAI, Gemini, or Claude using stored encrypted API keys."""
        row = DatabaseManager.get_provider_config(provider_name)
        meta = PROVIDER_CATALOG.get(provider_name, {})
        api_key = self._resolve_api_key(provider_name, row)
        if not api_key:
            raise ProviderConnectionError(f"{meta.get('display_name', provider_name)} API key is not configured.")

        model = (row.get("model_name") if row else None) or meta.get("default_model", "")
        base_url = ((row.get("base_url") if row else None) or meta.get("default_base_url", "")).rstrip("/")

        img_b64: Optional[str] = None
        if image_path:
            try:
                with open(image_path, "rb") as f:
                    img_b64 = base64.b64encode(f.read()).decode("utf-8")
            except Exception as img_err:
                logger.warning(f"Could not read image for vision inference: {img_err}")

        hist_msgs: List[Dict[str, str]] = []
        if chat_history:
            for m in chat_history[-4:]:
                sender = getattr(m, "sender", "user")
                text = getattr(m, "text", "")
                if text and text.strip():
                    role = "user" if sender in ("user", "student") else "assistant"
                    hist_msgs.append({"role": role, "content": text[:800]})

        http_timeout = httpx.Timeout(connect=6.0, read=timeout, write=12.0, pool=6.0)
        async with httpx.AsyncClient(timeout=http_timeout) as client:
            if provider_name == "openai":
                messages: List[Dict[str, Any]] = []
                if system_prompt:
                    messages.append({"role": "system", "content": system_prompt})
                messages.extend(hist_msgs)
                if img_b64:
                    messages.append({
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{img_b64}"}},
                        ],
                    })
                else:
                    messages.append({"role": "user", "content": prompt})

                payload: Dict[str, Any] = {
                    "model": model,
                    "messages": messages,
                    "temperature": temperature,
                }
                if json_mode:
                    payload["response_format"] = {"type": "json_object"}

                resp = await client.post(
                    f"{base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json=payload,
                )
                if resp.status_code != 200:
                    raise ProviderConnectionError(f"OpenAI HTTP {resp.status_code}: {resp.text[:250]}")
                data = resp.json()
                return data["choices"][0]["message"]["content"].strip()

            elif provider_name == "gemini":
                contents: List[Dict[str, Any]] = []
                for hm in hist_msgs:
                    g_role = "model" if hm["role"] == "assistant" else "user"
                    contents.append({"role": g_role, "parts": [{"text": hm["content"]}]})

                user_parts: List[Dict[str, Any]] = [{"text": prompt}]
                if img_b64:
                    user_parts.append({"inlineData": {"mimeType": "image/jpeg", "data": img_b64}})
                contents.append({"role": "user", "parts": user_parts})

                payload = {
                    "contents": contents,
                    "generationConfig": {"temperature": temperature},
                }
                if system_prompt:
                    payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}
                if json_mode:
                    payload["generationConfig"]["responseMimeType"] = "application/json"

                resp = await client.post(
                    f"{base_url}/models/{model}:generateContent",
                    headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                    json=payload,
                )
                if resp.status_code != 200:
                    raise ProviderConnectionError(f"Gemini HTTP {resp.status_code}: {resp.text[:250]}")
                data = resp.json()
                candidates = data.get("candidates", [])
                if not candidates:
                    raise ProviderConnectionError("Gemini returned empty candidates.")
                parts = candidates[0].get("content", {}).get("parts", [])
                return "".join(p.get("text", "") for p in parts).strip()

            elif provider_name == "claude":
                messages = list(hist_msgs)
                if img_b64:
                    messages.append({
                        "role": "user",
                        "content": [
                            {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": img_b64}},
                            {"type": "text", "text": prompt},
                        ],
                    })
                else:
                    messages.append({"role": "user", "content": prompt})

                payload = {
                    "model": model,
                    "max_tokens": 2048,
                    "temperature": temperature,
                    "messages": messages,
                }
                if system_prompt:
                    payload["system"] = system_prompt

                resp = await client.post(
                    f"{base_url}/messages",
                    headers={
                        "x-api-key": api_key,
                        "anthropic-version": "2023-06-01",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
                if resp.status_code != 200:
                    raise ProviderConnectionError(f"Claude HTTP {resp.status_code}: {resp.text[:250]}")
                data = resp.json()
                blocks = data.get("content", [])
                return "".join(b.get("text", "") for b in blocks if b.get("type") == "text").strip()

        raise ProviderConnectionError(f"Unknown external provider '{provider_name}'.")


provider_manager = UnifiedLLMProviderManager()
