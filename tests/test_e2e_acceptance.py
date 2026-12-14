"""
End-to-End Real-World Acceptance Verification Suite for LearnLens AI 2.0.
Exercises real FastAPI endpoints, WebSocket streams, SQLite WAL persistence,
local Faster-Whisper speech recognition on synthesized spoken WAV audio,
OpenCV visual filtering, multi-agent orchestration, RAG isolation,
NotebookLM PPTX ZIP/XML/media integrity, and provider switching safeguards.
"""
import io
import os
import sys
import json
import wave
import time
import struct
import shutil
import base64
import hashlib
import zipfile
import asyncio
import subprocess
from pathlib import Path

import pytest
from PIL import Image, ImageDraw
from pptx import Presentation
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.main import app
from backend.app.db.database import init_db, DatabaseManager
from backend.app.providers.transcription_provider import transcription_provider
from backend.app.providers.provider_manager import provider_manager
from backend.app.models.schemas import TranscriptSegment, Concept


client = TestClient(app)


def _synthesize_english_wav(text: str, out_wav: Path, repeat_count: int = 1) -> bool:
    """Synthesize genuine 16kHz mono PCM spoken WAV using Windows System.Speech when available."""
    if sys.platform != "win32":
        return False
    safe_text = (text * repeat_count).replace("'", "''")
    ps_script = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$s.Rate = 0; "
        "$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono); "
        f"$s.SetOutputToWaveFile('{str(out_wav)}', $fmt); "
        f"$s.Speak('{safe_text}'); "
        "$s.Dispose()"
    )
    res = subprocess.run(
        ["powershell", "-NoProfile", "-Command", ps_script],
        capture_output=True,
        text=True,
        timeout=25,
    )
    return res.returncode == 0 and out_wav.exists() and out_wav.stat().st_size > 1000


def _make_silence_wav(duration_sec: float = 1.5, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * int(duration_sec * sample_rate))
    return buf.getvalue()


def _make_slide_png_bytes(title: str, subtitle: str, accent=(14, 165, 233), shape_offset: int = 0) -> bytes:
    img = Image.new("RGB", (960, 540), color=(248, 250, 252))
    draw = ImageDraw.Draw(img)
    # Header bar + structured diagram boxes to give high edge density
    draw.rectangle([0, 0, 960, 78], fill=(15, 23, 42))
    draw.text((36, 26), title, fill=(255, 255, 255))
    draw.rectangle([50 + shape_offset, 120, 420 + shape_offset, 440], outline=accent, width=5, fill=(255, 255, 255))
    draw.rectangle([470, 120, 900, 440], outline=(13, 148, 136), width=4, fill=(241, 245, 249))
    draw.line([(420 + shape_offset, 280), (470, 280)], fill=accent, width=4)
    for idx in range(5):
        y = 155 + idx * 48
        draw.text((495, y), f"{idx+1}. {subtitle} — step {idx+1}", fill=(30, 41, 59))
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def _make_blank_webcam_png_bytes() -> bytes:
    img = Image.new("RGB", (320, 180), color=(32, 34, 38))
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def _cleanup_session(session_id: str):
    if session_id:
        DatabaseManager.delete_session(session_id)


def test_real_speech_wav_through_faster_whisper_and_ws_transcript_pipeline(tmp_path):
    """Test real spoken English WAV + pure silence via Faster-Whisper AND WS hallucination quarantine/recovery."""
    init_db()
    # Ensure default tiny.en config for consistent fast CPU execution
    transcription_provider.configure_model(model_size="tiny.en", language="en")

    # 1. Pure silence WAV must produce zero segments (pre-gate + VAD reject)
    silence_bytes = _make_silence_wav(1.5)
    sil_res = asyncio.run(transcription_provider.transcribe_audio_bytes(silence_bytes))
    assert sil_res == []

    # 2. Synthesized spoken English lecture WAV via real Whisper model
    wav_path = tmp_path / "lecture_sample.wav"
    if _synthesize_english_wav("Backpropagation computes gradients for neural network training weights.", wav_path):
        wav_bytes = wav_path.read_bytes()
        segs = asyncio.run(transcription_provider.transcribe_audio_bytes(wav_bytes, speaker_hint="Instructor"))
        combined = " ".join(s["text"].lower() for s in segs)
        assert len(segs) >= 1, f"Expected real speech transcription from {wav_path}"
        assert any(w in combined for w in ("gradient", "neural", "network", "weight", "training", "propagation")), (
            f"Unexpected ASR output on spoken WAV: {combined}"
        )

    # 3. Live WebSocket hallucination quarantine + recovery + genuine 2x repetition
    sess = client.post("/api/sessions", json={"title": "E2E Speech Audit", "source_platform": "youtube"}).json()
    sid = sess["id"]
    try:
        with client.websocket_connect(f"/ws/session/{sid}") as ws:
            # Glitch characters should emit quarantine warning and be discarded
            ws.send_text(json.dumps({
                "type": "transcript_chunk",
                "text": "rrrrrrrrrrrrrrrrrrrr",
                "speaker": "Instructor",
                "timestamp_sec": 5.0,
            }))
            msg_glitch = json.loads(ws.receive_text())
            assert msg_glitch["event"] == "transcript_quality_warning"
            assert msg_glitch["action"] == "quarantined"

            # Pathological "Thank you" loop should be quarantined and logged
            ws.send_text(json.dumps({
                "type": "transcript_chunk",
                "text": "Thank you. " * 20,
                "speaker": "Instructor",
                "timestamp_sec": 12.0,
            }))
            warn_msg = json.loads(ws.receive_text())
            assert warn_msg["event"] == "transcript_quality_warning"
            assert warn_msg["action"] == "quarantined"

            # Genuine intentional 2x teaching repetition must pass through intact as transcript_received
            ws.send_text(json.dumps({
                "type": "transcript_chunk",
                "text": "Learning rate controls step size. Learning rate controls step size.",
                "speaker": "Instructor",
                "timestamp_sec": 20.0,
            }))
            rec_msg = json.loads(ws.receive_text())
            assert rec_msg["event"] == "transcript_received"
            assert "learning rate" in rec_msg["segment"]["text"].lower()

            # Multi-chunk overlapping real WAV audio over WebSocket (must process all queued chunks in order)
            wav_a = tmp_path / "chunk_a.wav"
            wav_b = tmp_path / "chunk_b.wav"
            if (
                _synthesize_english_wav("Convolutional layers extract spatial image features.", wav_a)
                and _synthesize_english_wav("Pooling layers reduce spatial dimensions efficiently.", wav_b)
            ):
                ws.send_text(json.dumps({
                    "type": "audio_chunk",
                    "audio_base64": base64.b64encode(wav_a.read_bytes()).decode("ascii"),
                    "speaker": "Instructor",
                    "timestamp_sec": 25.0,
                }))
                ws.send_text(json.dumps({
                    "type": "audio_chunk",
                    "audio_base64": base64.b64encode(wav_b.read_bytes()).decode("ascii"),
                    "speaker": "Instructor",
                    "timestamp_sec": 28.0,
                }))
                got_events = []
                for _ in range(2):
                    m = json.loads(ws.receive_text())
                    if m.get("event") == "transcript_received":
                        got_events.append(m["segment"]["text"].lower())
                merged = " ".join(got_events)
                assert any(w in merged for w in ("convolutional", "spatial", "features"))
                assert any(w in merged for w in ("pooling", "dimensions", "reduce"))

        diag = client.get(f"/api/sessions/{sid}/transcript-quality").json()
        assert diag["quarantined_or_cleaned_count"] >= 2
        ev_id = diag["events"][0]["id"]
        recov = client.post(f"/api/sessions/{sid}/transcript-quality/{ev_id}/recover")
        assert recov.status_code == 200
        assert recov.json()["status"] == "RECOVERED"
    finally:
        _cleanup_session(sid)


def test_multiregion_crud_cross_session_security_and_visual_filtering():
    """Verify capture regions CRUD, cross-session deletion guard, slide vs blank/duplicate filtering."""
    init_db()
    sA = client.post("/api/sessions", json={"title": "Capture Session A", "source_platform": "meet"}).json()["id"]
    sB = client.post("/api/sessions", json={"title": "Capture Session B", "source_platform": "meet"}).json()["id"]
    try:
        r1 = client.post(f"/api/sessions/{sA}/regions", json={
            "label": "Slide Box", "x": 0.05, "y": 0.1, "width": 0.7, "height": 0.8, "capture_mode": "region"
        }).json()
        r2 = client.post(f"/api/sessions/{sA}/regions", json={
            "label": "Code Panel", "x": 0.76, "y": 0.1, "width": 0.22, "height": 0.8, "capture_mode": "region"
        }).json()
        # Update r1 geometry
        upd = client.put(f"/api/sessions/{sA}/regions/{r1['id']}", json={
            "label": "Main Slide Crop", "x": 0.02, "y": 0.05, "width": 0.75, "height": 0.85, "capture_mode": "region"
        })
        assert upd.status_code == 200
        assert upd.json()["label"] == "Main Slide Crop"

        # Cross-session guard: sB cannot delete sA's region
        cross_del = client.delete(f"/api/sessions/{sB}/regions/{r1['id']}").json()
        assert cross_del["status"] == "NOT_FOUND"

        # Valid owner deletes r2
        own_del = client.delete(f"/api/sessions/{sA}/regions/{r2['id']}").json()
        assert own_del["status"] == "DELETED"
        remaining = client.get(f"/api/sessions/{sA}/regions").json()
        assert len(remaining) == 1 and remaining[0]["id"] == r1["id"]

        # Visual capture via WS: Slide 1 saved, Identical Slide 1 deduplicated, Blank webcam filtered, Slide 2 saved
        slide1 = _make_slide_png_bytes("Neural Networks Overview", "Input Hidden Output", shape_offset=0)
        slide2 = _make_slide_png_bytes("Attention Mechanism Equation", "Q K V Matrix Product", accent=(234, 88, 12), shape_offset=40)
        blank = _make_blank_webcam_png_bytes()

        from backend.app.services.screenshot_service import screenshot_service
        f1 = asyncio.run(screenshot_service.process_frame_data(sA, slide1, 15.0, force_capture=False, region_id=r1["id"]))
        time.sleep(0.95)
        f1_dup = asyncio.run(screenshot_service.process_frame_data(sA, slide1, 18.0, force_capture=False, region_id=r1["id"]))
        f_blank = asyncio.run(screenshot_service.process_frame_data(sA, blank, 22.0, force_capture=False, region_id=r1["id"]))
        f2 = asyncio.run(screenshot_service.process_frame_data(sA, slide2, 45.0, force_capture=False, region_id=r1["id"]))

        assert f1 is not None
        assert f1_dup is None, "Identical frame should be deduplicated"
        assert f_blank is None, "Blank uniform frame should be filtered out"
        assert f2 is not None and f2.id != f1.id
    finally:
        _cleanup_session(sA)
        _cleanup_session(sB)


def test_multiagent_collaboration_rag_isolation_quiz_mastery_and_pptx_audit():
    """Verify multi-agent orchestration, RAG session isolation, quiz mastery profile update, and real PPTX ZIP/image audit."""
    init_db()
    sA = client.post("/api/sessions", json={"title": "Transformer Architecture Deep Dive", "source_platform": "youtube"}).json()["id"]
    sB = client.post("/api/sessions", json={"title": "Completely Unrelated Biology Session", "source_platform": "meet"}).json()["id"]
    try:
        # Populate grounded multimodal session data in sA
        DatabaseManager.add_transcript_segment(TranscriptSegment(
            session_id=sA,
            timestamp_start=0.0,
            timestamp_end=55.0,
            timestamp_formatted="00:00",
            speaker="Instructor",
            text="Self-attention computes scaled dot products between Queries, Keys, and Values using softmax normalization.",
        ))
        DatabaseManager.add_transcript_segment(TranscriptSegment(
            session_id=sA,
            timestamp_start=60.0,
            timestamp_end=115.0,
            timestamp_formatted="01:00",
            speaker="Instructor",
            text="Multi-head attention projects embeddings into multiple subspaces so the model attends to different positions simultaneously.",
        ))
        DatabaseManager.add_concept(Concept(
            session_id=sA,
            name="Scaled Dot-Product Attention",
            definition="Computes attention weights via Q*K^T / sqrt(d_k) passed through softmax.",
            simple_explanation="Compares what you look for (Query) against available keys to blend values.",
            example="Matching search terms against document tags.",
            exam_importance="HIGH",
            evidence_timestamp="00:00",
        ))
        DatabaseManager.add_concept(Concept(
            session_id=sA,
            name="Multi-Head Attention",
            definition="Runs parallel attention projections across h representation subspaces.",
            simple_explanation="Multiple spotlights reading different relationships in the same sentence.",
            example="Tracking syntax and coreference at once.",
            exam_importance="HIGH",
            evidence_timestamp="01:00",
        ))

        slide1 = _make_slide_png_bytes("Scaled Dot-Product Attention", "Softmax(QK^T / sqrt(dk))V", shape_offset=0)
        slide2 = _make_slide_png_bytes("Multi-Head Projection", "Concat(head_1..head_h)W^O", accent=(234, 88, 12), shape_offset=35)
        clutter_full = _make_slide_png_bytes("Unwanted Browser Notifications", "Ads and Chat Popups", accent=(220, 38, 38), shape_offset=75)
        from backend.app.services.screenshot_service import screenshot_service
        f_clutter = asyncio.run(screenshot_service.process_frame_data(sA, clutter_full, 5.0, force_capture=True, region_id=None))
        f1 = asyncio.run(screenshot_service.process_frame_data(sA, slide1, 10.0, force_capture=True, region_id="reg_slide_only"))
        f2 = asyncio.run(screenshot_service.process_frame_data(sA, slide2, 70.0, force_capture=True, region_id="reg_slide_only"))
        assert f_clutter is not None and f1 is not None and f2 is not None

        # Populate private isolated term ONLY in sB to confirm zero cross-session bleed
        DatabaseManager.add_transcript_segment(TranscriptSegment(
            session_id=sB,
            timestamp_start=0.0,
            timestamp_end=20.0,
            timestamp_formatted="00:00",
            speaker="Instructor",
            text="Photosynthesis chloroplast thylakoid secret token XQZ991.",
        ))

        # 1. Execute Multi-Agent pipeline ("Explain the current slide")
        ag_res = client.post(f"/api/sessions/{sA}/agent/execute", json={
            "query": "Explain the current slide about attention",
            "mode": "simple",
            "source": "voice",
            "active_frame_id": f1.id,
            "current_timestamp_sec": 12.0,
        })
        assert ag_res.status_code == 200
        ag_json = ag_res.json()
        traced_agents = [t["agent"] for t in ag_json.get("pipeline_trace", [])]
        assert "LearningContextAgent" in traced_agents
        assert "LectureIntelligenceAgent" in traced_agents
        assert "VisualIntelligenceAgent" in traced_agents
        assert "PersonalTutorAgent" in traced_agents
        assert len(ag_json.get("evidence", [])) >= 1

        # Verify agent tasks logged
        tasks = client.get(f"/api/sessions/{sA}/agent/tasks").json()
        assert len(tasks) >= 1

        # 2. Strict session isolation: asking sA about sB's private token returns NO evidence containing sB
        iso_chat = client.post(f"/api/sessions/{sA}/chat", json={
            "message": "What is XQZ991 photosynthesis chloroplast?",
            "mode": "simple",
        }).json()
        ev_texts = " ".join(e.get("text_snippet", "") for e in iso_chat.get("evidence", []))
        assert "XQZ991" not in ev_texts
        assert "chloroplast" not in ev_texts.lower()

        # 3. Quiz generation + interactive submission -> LearnerProfile mastery update
        q_payload = client.post(f"/api/sessions/{sA}/quiz/generate").json()
        q_res = q_payload["questions"]
        assert len(q_res) >= 2
        q0, q1 = q_res[0], q_res[1]
        sub0 = client.post(f"/api/quiz/{q0['id']}/submit", json={"selected_option_index": q0["correct_option_index"]}).json()
        wrong_idx = (q1["correct_option_index"] + 1) % max(2, len(q1["options"]))
        sub1 = client.post(f"/api/quiz/{q1['id']}/submit", json={"selected_option_index": wrong_idx}).json()
        assert sub0["is_correct"] is True
        assert sub1["is_correct"] is False

        prof = client.get(f"/api/sessions/{sA}/learner-profile").json()
        assert q0["concept_tested"] in prof["concepts_grasped"]
        assert q1["concept_tested"] in prof["weak_areas"]
        assert 0.0 < prof["practice_accuracy"] < 1.0

        # 4. Generate NotebookLM-style Teaching PPTX and audit internal ZIP + XML + SHA-256 unique media images
        ppt_res = client.post(f"/api/sessions/{sA}/generate-ppt", json={
            "session_id": sA,
            "style": "teaching",
            "slide_count": 7,
        })
        assert ppt_res.status_code == 200
        ppt_data = ppt_res.json()
        assert ppt_data["validation_report"]["passed"] is True
        assert ppt_data["validation_report"]["duplicate_images"] == 0
        # Ensure cluttered un-regioned full-screen frame was excluded when highlighted region frames exist
        preview_imgs = " ".join(str(ps.get("image_url") or "") for ps in ppt_data.get("preview_slides", []))
        assert f_clutter.id not in preview_imgs, "Un-regioned full-screen clutter leaked into PPT despite highlighted region captures"

        dl = client.get(ppt_data["download_url"])
        assert dl.status_code == 200
        pptx_bytes = io.BytesIO(dl.content)

        # Open as ZIP and audit embedded media uniqueness
        with zipfile.ZipFile(pptx_bytes, "r") as zf:
            media_files = [n for n in zf.namelist() if n.startswith("ppt/media/")]
            hashes = [hashlib.sha256(zf.read(m)).hexdigest() for m in media_files]
            assert len(media_files) >= 1
            assert len(hashes) == len(set(hashes)), "Duplicate image binary embedded inside PPTX!"

        # Open with python-pptx and verify slide text & dimensions
        pptx_bytes.seek(0)
        prs = Presentation(pptx_bytes)
        assert len(prs.slides) >= 4
        for slide in prs.slides:
            slide_text = " ".join(
                sh.text_frame.text.strip()
                for sh in slide.shapes
                if sh.has_text_frame and sh.text_frame.text.strip()
            )
            assert len(slide_text) > 10

        # 5. Classic Ordered Screenshot-Only PPT & PDF (default all screenshots + user-selected custom order)
        classic_all = client.post(f"/api/sessions/{sA}/export/slide-pptx")
        assert classic_all.status_code == 200
        dl_all = client.get(classic_all.json()["download_url"])
        assert dl_all.status_code == 200
        prs_all = Presentation(io.BytesIO(dl_all.content))
        assert len(prs_all.slides) == 3

        classic_sel = client.post(f"/api/sessions/{sA}/export/slide-pptx", json={"frame_ids": [f2.id, f1.id]})
        assert classic_sel.status_code == 200
        dl_sel = client.get(classic_sel.json()["download_url"])
        assert dl_sel.status_code == 200
        prs_sel = Presentation(io.BytesIO(dl_sel.content))
        assert len(prs_sel.slides) == 2

        classic_pdf_sel = client.post(f"/api/sessions/{sA}/export/slide-pdf", json={"frame_ids": [f2.id]})
        assert classic_pdf_sel.status_code == 200
        assert client.get(classic_pdf_sel.json()["download_url"]).status_code == 200

        # 6. Path traversal guard on export download
        trav = client.get(f"/api/exports/{sA}/..%2F..%2Fmain.py")
        assert trav.status_code in (400, 403, 404)
    finally:
        _cleanup_session(sA)
        _cleanup_session(sB)


def test_provider_switching_guards_and_secret_masking():
    """Verify single-active provider enforcement, invalid key rejection, and secret masking."""
    init_db()
    # Record initial active provider
    status = client.get("/api/providers").json()
    assert status["active_provider"] in ("ollama", "openai", "gemini", "claude")
    active_count = sum(1 for p in status["providers"] if p.get("is_active"))
    assert active_count == 1, "Only one provider can be active at a time"

    # Attempt switch to cloud providers without keys or with invalid keys -> must fail gracefully without exposing keys
    for prov, bad_key in [("openai", ""), ("gemini", "AIza-invalid-key-000"), ("claude", "")]:
        res = client.post("/api/providers/switch", json={
            "provider": prov,
            "api_key": bad_key,
        })
        assert res.status_code == 200
        body = res.json()
        assert body["switched"] is False

    # Verify invalid key is never echoed in plaintext in /api/providers
    after = client.get("/api/providers").json()
    assert "AIza-invalid-key-000" not in json.dumps(after)
    assert sum(1 for p in after["providers"] if p.get("is_active")) == 1
