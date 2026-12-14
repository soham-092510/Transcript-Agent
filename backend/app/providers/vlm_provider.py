import cv2
import numpy as np
import base64
import httpx
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
from backend.app.providers.base import VLMProvider
from backend.app.core.config import settings
from backend.app.models.schemas import VisualCategory

import time

logger = logging.getLogger(__name__)

class LocalOllamaVLMProvider(VLMProvider):
    def __init__(self, base_url: str = settings.OLLAMA_BASE_URL, model: str = settings.DEFAULT_VLM_MODEL):
        self.base_url = base_url
        self.model = model
        self._cached_available: Optional[bool] = None
        self._cached_models: List[str] = []
        self._last_check_time: float = 0.0
        self._client: Optional[httpx.AsyncClient] = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            timeout = httpx.Timeout(
                connect=settings.OLLAMA_CONNECT_TIMEOUT_SEC,
                read=10.0,
                write=10.0,
                pool=settings.OLLAMA_CONNECT_TIMEOUT_SEC
            )
            is_local = "localhost" in self.base_url or "127.0.0.1" in self.base_url
            self._client = httpx.AsyncClient(timeout=timeout, trust_env=not is_local)
        return self._client

    async def is_available(self, force_refresh: bool = False) -> bool:
        # If live VLM is disabled, don't even poll to save CPU/network
        if not settings.ENABLE_LIVE_VLM:
            return False

        now = time.time()
        if not force_refresh and self._cached_available is not None and (now - self._last_check_time) < settings.MODEL_CHECK_CACHE_TTL_SEC:
            return self._cached_available

        client = self._get_client()
        try:
            resp = await client.get(f"{self.base_url}/api/tags")
            if resp.status_code == 200:
                models = [m.get("name", "") for m in resp.json().get("models", [])]
                self._cached_models = models
                has_vision = any("vl" in m.lower() or "vision" in m.lower() or "llava" in m.lower() for m in models)
                self._cached_available = has_vision
                self._last_check_time = now
                return has_vision
        except Exception:
            pass

        self._cached_available = False
        self._cached_models = []
        self._last_check_time = now
        return False

    def _resolve_vision_model(self) -> str:
        for m in self._cached_models:
            m_low = m.lower()
            if any(k in m_low for k in ["vl", "vision", "llava"]):
                return m
        return self.model

    async def analyze_image(self, image_path: str, prompt: str = "Analyze this educational slide") -> Dict[str, Any]:
        # Route to active external Vision provider (OpenAI GPT / Google Gemini / Anthropic Claude) if enabled
        if settings.ENABLE_LIVE_VLM:
            try:
                from backend.app.db.database import DatabaseManager
                from backend.app.providers.provider_manager import provider_manager
                active_cfg = DatabaseManager.get_active_provider_config()
                active_name = active_cfg["provider_name"] if active_cfg else "ollama"
                if active_name in ("openai", "gemini", "claude"):
                    text_resp = await provider_manager.call_active_external_provider(
                        provider_name=active_name,
                        prompt=(
                            "Analyze this educational screen frame. Return concise summary including category "
                            "(TITLE, SLIDE, DIAGRAM, CODE, TABLE, FORMULA, WHITEBOARD, DEFINITION, LOW_VALUE) "
                            "and key visible educational concepts."
                        ),
                        image_path=image_path,
                        timeout=15.0,
                    )
                    if text_resp:
                        return self._parse_vlm_response(text_resp, image_path)
            except Exception as ext_vlm_err:
                logger.debug(f"External VLM note: {ext_vlm_err}")

        # Fast path: If live VLM is disabled or no vision model is available, use ultra-fast OpenCV heuristics (<5ms)
        if not settings.ENABLE_LIVE_VLM:
            return self._heuristic_cv_analysis(image_path)

        if await self.is_available():
            try:
                target_model = self._resolve_vision_model()
                with open(image_path, "rb") as img_f:
                    b64_img = base64.b64encode(img_f.read()).decode("utf-8")
                
                payload = {
                    "model": target_model,
                    "prompt": (
                        "Analyze this educational slide or screen frame. "
                        "Determine: 1. Category (TITLE, SLIDE, DIAGRAM, CODE, TABLE, DEFINITION, DEMO, CONFIGURATION). "
                        "2. Educational description. 3. Key concepts visible. 4. Importance score from 0.0 to 1.0."
                    ),
                    "images": [b64_img],
                    "stream": False
                }
                client = self._get_client()
                resp = await client.post(f"{self.base_url}/api/generate", json=payload)
                if resp.status_code == 200:
                    text_resp = resp.json().get("response", "")
                    if text_resp:
                        return self._parse_vlm_response(text_resp, image_path)
            except Exception as e:
                logger.debug(f"Live VLM bypassed or timed out: {e}. Using Computer Vision heuristics.")

        # Heuristic Computer Vision Fallback (instant <5ms)
        return self._heuristic_cv_analysis(image_path)

    def _heuristic_cv_analysis(self, image_path: str) -> Dict[str, Any]:
        """
        Content-aware OpenCV + visual classifier (<5ms) distinguishing:
        DIAGRAM, FORMULA, CODE, TABLE, WHITEBOARD, SLIDE, TITLE, and LOW_VALUE (blank/camera/noise).
        """
        try:
            img = cv2.imread(image_path)
            if img is None:
                return {
                    "category": VisualCategory.SLIDE,
                    "visual_description": "Educational slide content",
                    "importance_score": 0.6,
                    "concepts": ["Concept Overview"],
                    "is_educational": True,
                }

            h, w, _ = img.shape
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            edges = cv2.Canny(gray, 50, 150)
            edge_density = float(np.sum(edges > 0) / (h * w))
            contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            contour_count = len(contours)
            mean_val, std_dev = cv2.meanStdDev(gray)
            mean_lum = float(mean_val[0][0])
            std_lum = float(std_dev[0][0])

            # Detect dark code editor / terminal backgrounds with syntax highlights
            hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
            dark_ratio = float(np.sum(gray < 45) / (h * w))
            bright_ratio = float(np.sum(gray > 215) / (h * w))
            # Rough skin-tone HSV mask (to spot pure webcam closeups with negligible slide structure)
            skin_mask = (hsv[:, :, 0] <= 22) & (hsv[:, :, 1] >= 40) & (hsv[:, :, 2] >= 70)
            skin_ratio = float(np.sum(skin_mask) / (h * w))

            category = VisualCategory.SLIDE
            description = "Educational lecture slide"
            importance = 0.72
            concepts = ["Core Topic"]
            is_educational = True

            if edge_density < 0.004 or std_lum < 10.0:
                category = VisualCategory.LOW_VALUE
                description = "Blank, transition, or low-information frame."
                importance = 0.15
                concepts = []
                is_educational = False
            elif skin_ratio > 0.38 and edge_density < 0.03:
                category = VisualCategory.LOW_VALUE
                description = "Speaker camera / movement frame without slide content."
                importance = 0.2
                concepts = []
                is_educational = False
            elif dark_ratio > 0.55 and edge_density > 0.03 and contour_count > 60:
                category = VisualCategory.CODE
                description = "Code editor, terminal output, or technical configuration snippet."
                importance = 0.88
                concepts = ["Implementation", "Code Walkthrough"]
            elif bright_ratio > 0.65 and 0.018 <= edge_density <= 0.06 and contour_count > 45:
                category = VisualCategory.WHITEBOARD
                description = "Bright whiteboard or handwritten derivation / diagram."
                importance = 0.90
                concepts = ["Whiteboard Notes", "Derivation"]
            elif contour_count > 150 and edge_density > 0.08:
                category = VisualCategory.DIAGRAM
                description = "Architecture or flow diagram illustrating process relationships."
                importance = 0.95
                concepts = ["Architecture", "System Flow", "Relationships"]
            elif edge_density < 0.015 and std_lum < 32:
                category = VisualCategory.TITLE
                description = "Section header or introduction slide."
                importance = 0.35
                concepts = ["Introduction"]
            elif 50 < contour_count <= 150:
                category = VisualCategory.TABLE if edge_density > 0.05 else VisualCategory.DEFINITION
                description = "Comparative table or structured definition block."
                importance = 0.85
                concepts = ["Comparison", "Definitions"]
            else:
                category = VisualCategory.SLIDE
                description = "Lecture slide outlining key concepts and bullet points."
                importance = 0.75
                concepts = ["Key Principles"]

            return {
                "category": category,
                "visual_description": description,
                "importance_score": round(float(importance), 2),
                "concepts": concepts,
                "is_educational": is_educational,
            }
        except Exception as e:
            logger.error(f"Heuristic CV analysis error: {e}")
            return {
                "category": VisualCategory.SLIDE,
                "visual_description": "Lecture visual",
                "importance_score": 0.5,
                "concepts": [],
                "is_educational": True,
            }

    def _parse_vlm_response(self, text: str, image_path: str) -> Dict[str, Any]:
        lower = text.lower()
        category = VisualCategory.SLIDE
        if "diagram" in lower or "architecture" in lower or "topology" in lower:
            category = VisualCategory.DIAGRAM
        elif "code" in lower or "script" in lower or "terminal" in lower:
            category = VisualCategory.CODE
        elif "table" in lower or "comparison" in lower:
            category = VisualCategory.TABLE
        elif "title" in lower or "agenda" in lower:
            category = VisualCategory.TITLE
        elif "definition" in lower:
            category = VisualCategory.DEFINITION

        importance = 0.85 if category in [VisualCategory.DIAGRAM, VisualCategory.TABLE, VisualCategory.CODE] else 0.7
        return {
            "category": category,
            "visual_description": text[:200].strip(),
            "importance_score": importance,
            "concepts": ["Key Insight"]
        }

# Global singleton
vlm_provider = LocalOllamaVLMProvider()
