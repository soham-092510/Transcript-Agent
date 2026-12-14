import cv2
import numpy as np
from PIL import Image
import io
import base64
import os
import time
import asyncio
import logging
from pathlib import Path
from typing import Optional, Tuple, Dict, Any

from backend.app.core.config import settings
from backend.app.models.schemas import FrameCapture, VisualCategory
from backend.app.db.database import DatabaseManager, get_session_dir
from backend.app.providers.vlm_provider import vlm_provider
from backend.app.providers.ocr_provider import ocr_provider

logger = logging.getLogger(__name__)

class ScreenshotIntelligenceService:
    """
    Intelligent Frame Extraction and Deduplication Engine.
    Prevents taking thousands of redundant frames.
    Uses perceptual difference hashing (dHash), scene change thresholds,
    OCR text extraction, and VLM classification.
    """

    @staticmethod
    def calculate_dhash(image: Image.Image, hash_size: int = 8) -> str:
        """Calculate difference hash (dHash) of an image."""
        # Resize to hash_size + 1 by hash_size
        resized = image.convert('L').resize((hash_size + 1, hash_size), Image.Resampling.BILINEAR)
        pixels = list(resized.getdata())
        
        # Compare adjacent pixels
        diff = []
        for row in range(hash_size):
            for col in range(hash_size):
                pixel_left = pixels[row * (hash_size + 1) + col]
                pixel_right = pixels[row * (hash_size + 1) + col + 1]
                diff.append(pixel_left > pixel_right)
                
        # Convert bools to hex string
        decimal_val = 0
        hex_str = []
        for i, val in enumerate(diff):
            if val:
                decimal_val += 2 ** (i % 4)
            if i % 4 == 3:
                hex_str.append(hex(decimal_val)[2:])
                decimal_val = 0
        return "".join(hex_str)

    @staticmethod
    def hamming_distance(hash1: str, hash2: str) -> int:
        """Calculate Hamming distance between two hex hash strings."""
        if not hash1 or not hash2 or len(hash1) != len(hash2):
            return 999
        return sum(c1 != c2 for c1, c2 in zip(hash1, hash2))

    _last_seen: Dict[str, Dict[str, Any]] = {}

    @classmethod
    async def process_frame_data(
        cls,
        session_id: str,
        image_bytes: bytes,
        timestamp_sec: float,
        force_capture: bool = False,
        region_id: Optional[str] = None,
    ) -> Optional[FrameCapture]:
        """
        Evaluate frame:
        1. Compute dHash scoped per (session_id, region_id).
        2. Check similarity against the latest frame for that region.
        3. Filter non-educational camera movement/blank transitions unless force_capture=True.
        4. Save image and thumbnail + persist to DB with topic & confidence.
        5. Trigger async OCR + multimodal concept linking.
        """
        try:
            pil_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            cur_hash = cls.calculate_dhash(pil_image)
            cache_key = f"{session_id}::{region_id or 'full'}"

            last_saved = cls._last_seen.get(cache_key)
            if not last_saved:
                last_db_frame = DatabaseManager.get_latest_frame(session_id, region_id=region_id)
                if last_db_frame and last_db_frame.p_hash:
                    last_saved = {
                        "p_hash": last_db_frame.p_hash,
                        "timestamp_sec": last_db_frame.timestamp_sec,
                        "saved_at": time.time() - 10,
                        "ocr_text": last_db_frame.ocr_text or "",
                    }
                    cls._last_seen[cache_key] = last_saved

            if not force_capture and last_saved and last_saved.get("p_hash"):
                last_hash = last_saved["p_hash"]
                dist = cls.hamming_distance(cur_hash, last_hash)

                # Brief 0.9s debounce unless forced so fast slide flips are captured cleanly
                time_since_last = time.time() - last_saved.get("saved_at", 0)
                if time_since_last < 0.9:
                    return None

                if dist < settings.PERCEPTUAL_HASH_DIFF_THRESHOLD:
                    return None

            session_dir = get_session_dir(session_id)
            screenshots_dir = session_dir / "screenshots"

            formatted_time = cls.format_timestamp(timestamp_sec)
            safe_ts = formatted_time.replace(":", "-")
            region_tag = f"_{region_id[:6]}" if region_id else ""
            ms_tag = int(time.time() * 1000) % 10000
            filename = f"frame_{safe_ts}{region_tag}_{ms_tag}.jpg"
            thumb_name = f"thumb_{safe_ts}{region_tag}_{ms_tag}.jpg"

            img_path = screenshots_dir / filename
            thumb_path = screenshots_dir / thumb_name

            pil_image.save(img_path, "JPEG", quality=85)

            thumb_img = pil_image.copy()
            thumb_img.thumbnail((320, 180), Image.Resampling.LANCZOS)
            thumb_img.save(thumb_path, "JPEG", quality=80)

            # Content-aware visual heuristics (<5ms)
            cv_res = vlm_provider._heuristic_cv_analysis(str(img_path))
            category = cv_res.get("category", VisualCategory.SLIDE)
            description = cv_res.get("visual_description", "Lecture visual")
            importance = float(cv_res.get("importance_score", 0.7))
            concepts = cv_res.get("concepts", [])
            is_educational = cv_res.get("is_educational", True)

            # Drop low-value blank/camera-only frames if not forced (and delete temp JPEGs).
            # Important: never overwrite _last_seen on a dropped low-value frame so the very next real slide transition is not debounced!
            if not force_capture and (not is_educational or category == VisualCategory.LOW_VALUE):
                try:
                    if img_path.exists():
                        img_path.unlink()
                    if thumb_path.exists():
                        thumb_path.unlink()
                except Exception:
                    pass
                return None

            frame_capture = FrameCapture(
                session_id=session_id,
                timestamp_sec=timestamp_sec,
                timestamp_formatted=formatted_time,
                image_path=str(img_path),
                thumbnail_path=str(thumb_path),
                p_hash=cur_hash,
                ocr_text="",
                visual_description=description,
                category=category,
                importance_score=importance,
                concepts=concepts,
                region_id=region_id,
                confidence=round(min(0.98, max(0.55, importance)), 2),
                topic_label=concepts[0] if concepts else None,
            )

            DatabaseManager.add_frame(frame_capture)

            cls._last_seen[cache_key] = {
                "p_hash": cur_hash,
                "timestamp_sec": timestamp_sec,
                "saved_at": time.time(),
                "ocr_text": "",
            }

            asyncio.create_task(cls._enrich_frame_async(
                session_id=session_id,
                frame_id=frame_capture.id,
                img_path=str(img_path),
                formatted_time=formatted_time,
                timestamp_sec=timestamp_sec,
            ))

            return frame_capture

        except Exception as e:
            logger.error(f"Error processing frame: {e}", exc_info=True)
            return None

    _enrich_semaphore: Optional[asyncio.Semaphore] = None

    @classmethod
    async def _enrich_frame_async(
        cls,
        session_id: str,
        frame_id: str,
        img_path: str,
        formatted_time: str,
        timestamp_sec: float = 0.0,
    ):
        """Non-blocking background worker that enriches frame with OCR, formula classification, and multimodal links."""
        if cls._enrich_semaphore is None:
            cls._enrich_semaphore = asyncio.Semaphore(2)
        async with cls._enrich_semaphore:
            try:
                from backend.app.services.knowledge_service import knowledge_service
                ocr_text = await ocr_provider.extract_text(img_path)
                updates: Dict[str, Any] = {}
                if ocr_text:
                    updates["ocr_text"] = ocr_text
                    if len(ocr_text) > settings.MIN_OCR_CHARS_SIGNIFICANT:
                        updates["importance_score"] = 0.88
                    # Detect mathematical equations / formulas in OCR text
                    if any(sym in ocr_text for sym in ["=", "∑", "∫", "√", "lim ", "dx", "θ", "σ", "∇"]) and len(ocr_text) > 10:
                        updates["category"] = VisualCategory.FORMULA.value
                        updates["visual_description"] = "Mathematical formula / derivation slide"
                    # Derive topic label from first significant OCR headline
                    first_lines = [l.strip() for l in ocr_text.split("\n") if 4 <= len(l.strip()) <= 70]
                    if first_lines:
                        updates["topic_label"] = first_lines[0]

                if settings.ENABLE_LIVE_VLM:
                    try:
                        vlm_res = await vlm_provider.analyze_image(img_path)
                        if vlm_res:
                            updates["category"] = vlm_res.get("category", VisualCategory.SLIDE).value
                            updates["visual_description"] = vlm_res.get("visual_description", "")
                    except Exception as vlm_err:
                        logger.debug(f"Live VLM background error: {vlm_err}")

                if updates:
                    DatabaseManager.update_frame_metadata(frame_id, updates)

                # Multimodal timeline linking: link nearby transcript segments (+/- 45s) to this frame
                try:
                    conn_segments = DatabaseManager.get_transcript_segments(session_id)
                    nearby_seg = next(
                        (s for s in conn_segments if abs((s.timestamp_start or 0.0) - timestamp_sec) <= 45.0),
                        None,
                    )
                    context_snippet = f" {nearby_seg.text[:160]}" if nearby_seg else ""
                except Exception:
                    context_snippet = ""

                if ocr_text and len(ocr_text.strip()) > 15:
                    await knowledge_service.extract_knowledge_from_chunk(
                        session_id=session_id,
                        transcript_text=f"Slide Title/Notes: {ocr_text}.{context_snippet}",
                        timestamp_formatted=formatted_time,
                    )
            except Exception as e:
                logger.debug(f"Background frame enrichment note: {e}")

    @staticmethod
    def format_timestamp(sec: float) -> str:
        mins = int(sec // 60)
        secs = int(sec % 60)
        hrs = int(mins // 60)
        if hrs > 0:
            return f"{hrs:02d}:{mins % 60:02d}:{secs:02d}"
        return f"{mins:02d}:{secs:02d}"

screenshot_service = ScreenshotIntelligenceService()
