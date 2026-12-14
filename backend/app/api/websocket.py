import json
import base64
import logging
import asyncio
import time
from typing import Dict, Set, List
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from backend.app.services.screenshot_service import screenshot_service
from backend.app.services.knowledge_service import knowledge_service
from backend.app.services.transcript_quality_service import transcript_quality_service
from backend.app.models.schemas import TranscriptSegment
from backend.app.db.database import DatabaseManager, _deduplicate_overlap

logger = logging.getLogger(__name__)
ws_router = APIRouter()

class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, session_id: str, websocket: WebSocket):
        await websocket.accept()
        if session_id not in self.active_connections:
            self.active_connections[session_id] = set()
        self.active_connections[session_id].add(websocket)

    def disconnect(self, session_id: str, websocket: WebSocket):
        if session_id in self.active_connections:
            self.active_connections[session_id].discard(websocket)
            if not self.active_connections[session_id]:
                del self.active_connections[session_id]

    async def broadcast(self, session_id: str, message: dict):
        if session_id in self.active_connections:
            dead = []
            for ws in list(self.active_connections[session_id]):
                try:
                    await ws.send_json(message)
                except Exception:
                    dead.append(ws)
            for ws in dead:
                self.active_connections[session_id].discard(ws)

manager = ConnectionManager()

# Per-session flags to drop redundant in-flight tasks
_session_frame_busy: Dict[str, bool] = {}
_session_audio_queues: Dict[str, asyncio.Queue] = {}
_session_audio_workers: Dict[str, asyncio.Task] = {}
_session_last_concept_extract: Dict[str, float] = {}


async def _extract_concepts_async(session_id: str, text: str, formatted_ts: str):
    now = time.monotonic()
    last_time = _session_last_concept_extract.get(session_id, 0.0)
    if now - last_time < 5.0:
        return
    _session_last_concept_extract[session_id] = now
    try:
        concepts = await knowledge_service.extract_knowledge_from_chunk(
            session_id=session_id,
            transcript_text=text,
            timestamp_formatted=formatted_ts
        )
        if concepts:
            await manager.broadcast(session_id, {
                "event": "concepts_updated",
                "new_concepts": [c.dict() for c in concepts]
            })
    except Exception as e:
        logger.debug(f"Async concept extraction note: {e}")


async def _process_frame_async(session_id: str, img_bytes: bytes, timestamp_sec: float, force: bool, region_id: str | None = None):
    try:
        frame_capture = await screenshot_service.process_frame_data(
            session_id=session_id,
            image_bytes=img_bytes,
            timestamp_sec=timestamp_sec,
            force_capture=force,
            region_id=region_id,
        )
        if frame_capture:
            await manager.broadcast(session_id, {
                "event": "frame_analyzed",
                "frame": frame_capture.dict()
            })
            await manager.broadcast(session_id, {
                "event": "visual_context_updated",
                "frame_id": frame_capture.id,
                "region_id": frame_capture.region_id,
                "category": frame_capture.category.value,
                "timestamp": frame_capture.timestamp_formatted,
            })
        else:
            await manager.broadcast(session_id, {
                "event": "frame_filtered",
                "reason": "duplicate_or_low_educational_value",
                "region_id": region_id,
                "timestamp_sec": timestamp_sec,
            })
    except Exception as e:
        logger.error(f"Async frame processing error: {e}")
    finally:
        _session_frame_busy[session_id] = False


async def _process_audio_async(session_id: str, audio_bytes: bytes, speaker: str, timestamp_sec: float):
    """Transcribe audio bytes, run quality/hallucination filtering, and upsert into the minute segment."""
    try:
        from backend.app.providers.transcription_provider import transcription_provider
        segments = await transcription_provider.transcribe_audio_bytes(audio_bytes, speaker_hint=speaker)
        existing_segments = DatabaseManager.get_transcript_segments(session_id)
        latest_existing_text = existing_segments[-1].text if existing_segments else ""

        for s in (segments or []):
            raw_text = s.get("raw_text", s.get("text", "")).strip()
            clean_text = s.get("text", "").strip()
            should_discard = bool(s.get("should_discard", False))
            issue_type = s.get("issue_type")

            if issue_type:
                q_res = transcript_quality_service.process_and_log(
                    session_id=session_id,
                    raw_text=raw_text,
                    timestamp_sec=timestamp_sec,
                    avg_logprob=float(s.get("avg_logprob", -0.35)),
                    no_speech_prob=float(s.get("no_speech_prob", 0.1)),
                    compression_ratio=float(s.get("compression_ratio", 1.2)),
                )
                await manager.broadcast(session_id, {
                    "event": "transcript_quality_warning",
                    "issue_type": issue_type,
                    "action": "quarantined" if should_discard else "cleaned",
                    "raw_preview": raw_text[:120],
                    "cleaned_preview": q_res.cleaned_text[:120],
                    "timestamp_sec": timestamp_sec,
                })

            if should_discard or not clean_text:
                continue

            if transcript_quality_service.is_duplicate_of_recent(latest_existing_text, clean_text):
                continue

            seg_end = s.get("end", 0.0) + timestamp_sec
            min_idx = int(timestamp_sec // 60)
            minute_start_sec = min_idx * 60.0
            formatted_ts = screenshot_service.format_timestamp(minute_start_sec)

            segment = DatabaseManager.upsert_minute_transcript_segment(
                session_id=session_id,
                minute_start_sec=minute_start_sec,
                timestamp_end=seg_end,
                timestamp_formatted=formatted_ts,
                speaker=speaker or "Instructor",
                new_text=clean_text,
                raw_text=raw_text,
                quality_status=s.get("quality_status", "CLEAN"),
                source_type="whisper",
                confidence=float(s.get("confidence", 0.92)),
            )
            latest_existing_text = segment.text

            await manager.broadcast(session_id, {
                "event": "transcript_received",
                "segment": segment.dict(),
                "new_concepts": []
            })

            asyncio.create_task(_extract_concepts_async(session_id, segment.text, formatted_ts))

    except Exception as e:
        logger.error(f"Async audio processing error: {e}")


async def _session_audio_worker(session_id: str):
    queue = _session_audio_queues.get(session_id)
    if not queue:
        return
    while True:
        try:
            # Process every queued chunk strictly in chronological order without discarding intermediate speech
            audio_bytes, speaker, timestamp_sec = await queue.get()
            await _process_audio_async(session_id, audio_bytes, speaker, timestamp_sec)
            queue.task_done()
        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.error(f"Audio queue worker error: {e}")


@ws_router.websocket("/ws/session/{session_id}")
async def session_websocket_endpoint(websocket: WebSocket, session_id: str):
    from backend.app.core.config import settings
    # Sanitize session_id to alphanumeric/dash/underscore
    session_id = "".join(c for c in session_id if c.isalnum() or c in ("-", "_"))
    if not session_id:
        await websocket.close(code=1008, reason="Invalid session ID")
        return

    await manager.connect(session_id, websocket)
    logger.info(f"WebSocket connected for session: {session_id}")
    try:
        while True:
            data = await websocket.receive_text()
            # Reject payloads exceeding 15MB to prevent memory exhaustion
            if len(data) > 15_000_000:
                continue

            try:
                payload = json.loads(data)
            except Exception:
                continue

            event_type = payload.get("type")

            # 1. Real-time Transcript Chunk from Client Web Speech API
            # Immediately run quality/reconciliation filter, upsert, and broadcast
            if event_type == "transcript_chunk":
                raw_text = str(payload.get("text", "")).strip()[:4000]
                if not raw_text:
                    continue
                speaker = str(payload.get("speaker", "Instructor")).strip()[:60] or "Instructor"
                source_type = str(payload.get("source_type", "webspeech")).strip()[:30]
                try:
                    timestamp_sec = float(payload.get("timestamp_sec", 0.0))
                except (ValueError, TypeError):
                    timestamp_sec = 0.0

                q_res = transcript_quality_service.process_and_log(
                    session_id=session_id,
                    raw_text=raw_text,
                    timestamp_sec=timestamp_sec,
                )
                if q_res.issue_type:
                    await manager.broadcast(session_id, {
                        "event": "transcript_quality_warning",
                        "issue_type": q_res.issue_type,
                        "action": "quarantined" if q_res.should_discard else "cleaned",
                        "raw_preview": raw_text[:120],
                        "cleaned_preview": q_res.cleaned_text[:120],
                        "timestamp_sec": timestamp_sec,
                    })
                if q_res.should_discard or not q_res.cleaned_text:
                    continue

                min_idx = int(timestamp_sec // 60)
                minute_start_sec = min_idx * 60.0
                formatted_ts = screenshot_service.format_timestamp(minute_start_sec)

                segment = DatabaseManager.upsert_minute_transcript_segment(
                    session_id=session_id,
                    minute_start_sec=minute_start_sec,
                    timestamp_end=timestamp_sec,
                    timestamp_formatted=formatted_ts,
                    speaker=speaker,
                    new_text=q_res.cleaned_text,
                    raw_text=raw_text,
                    quality_status=q_res.quality_status,
                    source_type=source_type,
                    confidence=q_res.confidence,
                )

                await manager.broadcast(session_id, {
                    "event": "transcript_received",
                    "segment": segment.dict(),
                    "new_concepts": []
                })

                asyncio.create_task(_extract_concepts_async(session_id, segment.text, formatted_ts))

            # 2. Real-time Audio Stream Chunk for Whisper STT (background queue worker)
            elif event_type == "audio_chunk":
                if not settings.ENABLE_LIVE_WHISPER:
                    continue

                b64_audio = payload.get("audio_base64", "")
                # Cap audio chunk payload at 6MB
                if not b64_audio or len(b64_audio) > 6_000_000:
                    continue
                speaker = str(payload.get("speaker", "Instructor")).strip()[:60] or "Instructor"
                try:
                    timestamp_sec = float(payload.get("timestamp_sec", 0.0))
                except (ValueError, TypeError):
                    timestamp_sec = 0.0
                
                if "," in b64_audio:
                    b64_audio = b64_audio.split(",")[1]
                try:
                    audio_bytes = base64.b64decode(b64_audio)
                    if session_id not in _session_audio_queues:
                        _session_audio_queues[session_id] = asyncio.Queue(maxsize=24)
                        _session_audio_workers[session_id] = asyncio.create_task(_session_audio_worker(session_id))

                    queue = _session_audio_queues[session_id]
                    if queue.full():
                        try:
                            queue.get_nowait()
                            queue.task_done()
                        except Exception:
                            pass
                    await queue.put((audio_bytes, speaker, timestamp_sec))
                except Exception as b64_err:
                    logger.debug(f"Audio base64 decode note: {b64_err}")

            # 3. Session stop signal
            elif event_type == "session_stop":
                logger.info(f"Session stop received for {session_id}")

            # 4. Real-time Video Frame Capture (non-blocking with frame drop protection)
            elif event_type == "frame_capture":
                b64_img = payload.get("image_base64", "")
                # Cap image chunk payload at 12MB
                if not b64_img or len(b64_img) > 12_000_000:
                    continue
                try:
                    timestamp_sec = float(payload.get("timestamp_sec", 0.0))
                except (ValueError, TypeError):
                    timestamp_sec = 0.0
                force = bool(payload.get("force", False))
                region_id = str(payload.get("region_id", "")).strip()[:80] or None
                
                # If a frame is currently writing to disk and this is not a forced capture, drop it
                if _session_frame_busy.get(session_id, False) and not force:
                    continue

                if "," in b64_img:
                    b64_img = b64_img.split(",")[1]

                try:
                    img_bytes = base64.b64decode(b64_img)
                    _session_frame_busy[session_id] = True
                    asyncio.create_task(_process_frame_async(session_id, img_bytes, timestamp_sec, force, region_id=region_id))
                except Exception as img_err:
                    _session_frame_busy[session_id] = False
                    logger.debug(f"Image decode error: {img_err}")

            # 5. Heartbeat ping
            elif event_type == "ping":
                await websocket.send_json({"event": "pong"})

    except WebSocketDisconnect:
        manager.disconnect(session_id, websocket)
        _session_frame_busy.pop(session_id, None)
        _session_last_concept_extract.pop(session_id, None)
        if session_id not in manager.active_connections:
            w = _session_audio_workers.pop(session_id, None)
            if w and not w.done():
                w.cancel()
            _session_audio_queues.pop(session_id, None)
        logger.info(f"WebSocket disconnected for session: {session_id}")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        manager.disconnect(session_id, websocket)
        _session_frame_busy.pop(session_id, None)
        _session_last_concept_extract.pop(session_id, None)
        if session_id not in manager.active_connections:
            w = _session_audio_workers.pop(session_id, None)
            if w and not w.done():
                w.cancel()
            _session_audio_queues.pop(session_id, None)
