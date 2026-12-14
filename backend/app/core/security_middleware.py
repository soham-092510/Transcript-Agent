import time
import logging
from typing import Dict, List, Tuple
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, JSONResponse

from backend.app.core.config import settings

logger = logging.getLogger(__name__)

class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Applies strict HTTP defense-in-depth security headers to every response."""
    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        
        # Defense-in-depth headers
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        
        # Allow Google OAuth popup while protecting cross-origin opener
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"
        
        return response


class RateLimiterMiddleware(BaseHTTPMiddleware):
    """
    In-memory, sliding-window rate limiter designed to defend against brute-force,
    accidental infinite-loops, and Denial of Service (DoS) attacks on heavy endpoints.
    """
    def __init__(self, app):
        super().__init__(app)
        # client_ip -> list of timestamp floats
        self._general_hits: Dict[str, List[float]] = {}
        self._heavy_hits: Dict[str, List[float]] = {}
        self._last_cleanup = time.monotonic()

    def _cleanup_old_entries(self, now: float):
        """Periodically prune expired timestamps to prevent memory leakage."""
        if now - self._last_cleanup < 60.0:
            return
        self._last_cleanup = now
        window = 60.0
        
        for ip in list(self._general_hits.keys()):
            self._general_hits[ip] = [t for t in self._general_hits[ip] if now - t < window]
            if not self._general_hits[ip]:
                del self._general_hits[ip]

        for ip in list(self._heavy_hits.keys()):
            self._heavy_hits[ip] = [t for t in self._heavy_hits[ip] if now - t < window]
            if not self._heavy_hits[ip]:
                del self._heavy_hits[ip]

    def _is_rate_limited(self, ip: str, path: str, now: float) -> Tuple[bool, int]:
        # Heavy endpoints (AI inference & PDF/PPT generation)
        is_heavy = any(x in path for x in ("/chat", "/generate-ppt", "/generate-pdf", "/quiz/generate"))
        
        if is_heavy:
            # 30 requests per minute for heavy AI endpoints
            window = 60.0
            max_allowed = 30
            timestamps = self._heavy_hits.setdefault(ip, [])
            timestamps = [t for t in timestamps if now - t < window]
            self._heavy_hits[ip] = timestamps
            if len(timestamps) >= max_allowed:
                return True, int(window - (now - timestamps[0])) + 1
            timestamps.append(now)
            return False, 0
        else:
            # 180 requests per minute for general REST endpoints
            window = 60.0
            max_allowed = 180
            timestamps = self._general_hits.setdefault(ip, [])
            timestamps = [t for t in timestamps if now - t < window]
            self._general_hits[ip] = timestamps
            if len(timestamps) >= max_allowed:
                return True, int(window - (now - timestamps[0])) + 1
            timestamps.append(now)
            return False, 0

    async def dispatch(self, request: Request, call_next):
        if not getattr(settings, "RATE_LIMIT_ENABLED", True):
            return await call_next(request)
            
        path = request.url.path
        
        # Never rate-limit static frame assets, websockets, or health checks
        if path.startswith("/frames/") or path.startswith("/ws") or path == "/":
            return await call_next(request)

        # Identify client IP
        client_ip = request.headers.get("x-forwarded-for")
        if client_ip:
            client_ip = client_ip.split(",")[0].strip()
        else:
            client_ip = request.client.host if request.client else "127.0.0.1"

        now = time.monotonic()
        self._cleanup_old_entries(now)
        
        limited, retry_after = self._is_rate_limited(client_ip, path, now)
        if limited:
            logger.warning(f"Rate limit triggered for IP {client_ip} on path {path}")
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Too many requests. Please wait a moment before trying again.",
                    "retry_after_seconds": retry_after
                },
                headers={"Retry-After": str(retry_after)}
            )

        return await call_next(request)
