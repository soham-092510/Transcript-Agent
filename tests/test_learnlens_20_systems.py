import asyncio
import io
import json
import struct
import time
import pytest
from PIL import Image, ImageDraw
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.core.security import encrypt_secret, decrypt_secret, mask_secret_hint
from backend.app.db.database import init_db, DatabaseManager
from backend.app.models.schemas import CaptureRegion, LearningSession, TaskState
from backend.app.providers.provider_manager import provider_manager
from backend.app.providers.transcription_provider import transcription_provider
from backend.app.services.transcript_quality_service import transcript_quality_service
from backend.app.services.screenshot_service import screenshot_service
from backend.app.services.knowledge_service import knowledge_service
from backend.app.services.ppt_service import ppt_service
from backend.app.services.agents_service import orchestrator_agent
from backend.app.services.demo_service import demo_service

client = TestClient(app)


@pytest.fixture(scope="module", autouse=True)
def ensure_db_initialized():
    init_db()
    demo_service.seed_demo_session()


# ---------------------------------------------------------
# 1. TRANSCRIPTION ACCURACY & ANTI-HALLUCINATION TESTS
# ---------------------------------------------------------
def test_rejects_repeated_thank_you_hallucination():
    spam = " ".join(["Thank you."] * 60)
    res = transcript_quality_service.detect_and_clean(spam, avg_logprob=-0.9, no_speech_prob=0.5)
    assert res.should_discard is True
    assert res.cleaned_text == ""
    assert res.issue_type in ("hallucinated_acknowledgement_loop", "ngram_repetition_loop", "excessive_repetition")


def test_rejects_elongated_char_glitch_rrrrr():
    glitch = "rrrrrrrrrrrrrrrrrrrr r r r r r r"
    res = transcript_quality_service.detect_and_clean(glitch)
    assert res.should_discard is True
    assert res.cleaned_text == ""


def test_preserves_legitimate_pedagogical_repetition():
    genuine = "Neural networks learn weights through backpropagation. Neural networks learn weights through backpropagation."
    res = transcript_quality_service.detect_and_clean(genuine, avg_logprob=-0.25, no_speech_prob=0.05)
    assert res.should_discard is False
    assert "Neural networks learn weights through backpropagation" in res.cleaned_text


def test_silent_wav_pcm_rejected_before_whisper():
    # Generate 0.5s pure zero-amplitude 16kHz mono PCM WAV
    num_samples = 8000
    header = (
        b"RIFF" + struct.pack("<I", 36 + num_samples * 2) + b"WAVE"
        + b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, 16000, 32000, 2, 16)
        + b"data" + struct.pack("<I", num_samples * 2)
    )
    silent_wav = header + (b"\x00\x00" * num_samples)
    info = transcript_quality_service.analyze_pcm_energy(silent_wav)
    assert info["is_wav"] is True
    assert info["has_speech"] is False


def test_whisper_model_configuration_and_duplicate_reconciliation():
    cfg = transcription_provider.configure_model(model_size="tiny.en", language="en")
    assert cfg["model"] == "tiny.en"
    assert cfg["language"] == "en"
    existing = "Today we study how stateful firewalls inspect every active TCP connection."
    dup = "stateful firewalls inspect every active TCP connection"
    assert transcript_quality_service.is_duplicate_of_recent(existing, dup) is True


# ---------------------------------------------------------
# 2. REGION CAPTURE, PER-REGION DHASH & CONTENT FILTERING
# ---------------------------------------------------------
def test_region_crud_and_per_region_frame_filtering():
    sess = DatabaseManager.create_session(LearningSession(
        title="Region Capture Test Session",
        source_platform="YouTube",
        status=TaskState.OBSERVING,
    ))

    r_res = client.post(f"/api/sessions/{sess.id}/regions", json={
        "label": "Slide Area",
        "x": 0.05, "y": 0.10, "width": 0.70, "height": 0.80,
        "capture_mode": "region", "is_active": True, "is_paused": False,
    })
    assert r_res.status_code == 200
    reg_id = r_res.json()["id"]

    # Create a complex slide image with sharp geometry/text-like boxes
    slide_img = Image.new("RGB", (800, 450), (245, 248, 252))
    d = ImageDraw.Draw(slide_img)
    for i in range(12):
        d.rectangle([40 + i * 55, 60, 80 + i * 55, 380], outline=(15, 23, 42), width=3)
        d.line([40, 80 + i * 25, 760, 80 + i * 25], fill=(2, 132, 199), width=2)
    buf = io.BytesIO()
    slide_img.save(buf, format="JPEG")
    slide_bytes = buf.getvalue()

    async def _run():
        f1 = await screenshot_service.process_frame_data(sess.id, slide_bytes, 10.0, force_capture=False, region_id=reg_id)
        assert f1 is not None
        assert f1.region_id == reg_id

        # Duplicate identical frame inside same region is filtered out
        f_dup = await screenshot_service.process_frame_data(sess.id, slide_bytes, 12.0, force_capture=False, region_id=reg_id)
        assert f_dup is None

        # Blank uniform frame (no educational content) is rejected when non-forced
        blank = Image.new("RGB", (800, 450), (20, 25, 30))
        b_buf = io.BytesIO()
        blank.save(b_buf, format="JPEG")
        f_blank = await screenshot_service.process_frame_data(sess.id, b_buf.getvalue(), 20.0, force_capture=False, region_id=reg_id)
        assert f_blank is None

    asyncio.run(_run())
    DatabaseManager.delete_session(sess.id)


# ---------------------------------------------------------
# 3. UNIFIED SINGLE-ACTIVE PROVIDER & VAULT SECURITY
# ---------------------------------------------------------
def test_encrypted_credential_vault_and_one_provider_at_a_time():
    secret = "sk-test-secret-key-9876543210"
    enc = encrypt_secret(secret)
    assert enc.startswith("enc:v1:")
    assert secret not in enc
    assert decrypt_secret(enc) == secret
    assert mask_secret_hint(secret) == "sk-t...3210"

    async def _run():
        # Missing credentials for OpenAI must be blocked without switching
        res_missing = await provider_manager.switch_provider("openai", api_key="")
        assert res_missing["switched"] is False
        assert res_missing.get("requires_credentials") is True

        # Ensure only ONE provider is marked active in status
        status = provider_manager.get_all_provider_statuses()
        active_rows = [p for p in status["providers"] if p["is_active"]]
        assert len(active_rows) == 1
        assert active_rows[0]["provider"] == "ollama"

        # Switching to Ollama works cleanly
        res_ol = await provider_manager.switch_provider("ollama", verify_live=False)
        assert res_ol["switched"] is True
        assert res_ol["provider"] == "ollama"

    asyncio.run(_run())


# ---------------------------------------------------------
# 4. MULTI-AGENT ORCHESTRATION, VOICE & KNOWLEDGE GRAPH
# ---------------------------------------------------------
def test_agents_orchestration_voice_and_knowledge_graph():
    sid = "demo_cybersecurity_module_2"

    # Voice PPT confirmation gate check
    v_ppt = client.post(f"/api/sessions/{sid}/voice", json={
        "transcript": "Create a presentation from today's lecture",
        "confirm_action": False,
    })
    assert v_ppt.status_code == 200
    assert v_ppt.json()["requires_confirmation"] is True

    # Explain current slide via agent
    v_slide = client.post(f"/api/sessions/{sid}/agent/execute", json={
        "query": "Explain the current slide",
        "source": "voice",
    })
    assert v_slide.status_code == 200
    data = v_slide.json()
    assert data["agent_used"] == "PersonalTutorAgent"
    assert len(data["response"]) > 40

    # Mark topic important
    v_pin = client.post(f"/api/sessions/{sid}/agent/execute", json={
        "query": "Mark this topic as important",
        "source": "voice",
    })
    assert v_pin.status_code == 200
    assert v_pin.json()["action_taken"] == "pinned_topic"

    # Knowledge graph + timeline endpoint
    kg = client.get(f"/api/sessions/{sid}/knowledge-graph")
    assert kg.status_code == 200
    kg_json = kg.json()
    assert len(kg_json["nodes"]) > 0
    assert len(kg_json["timeline"]) > 0

    # Learning strategy gap analysis endpoint
    ls = client.get(f"/api/sessions/{sid}/learning-strategy")
    assert ls.status_code == 200
    assert "recommendations" in ls.json()


# ---------------------------------------------------------
# 5. NOTEBOOKLM ARTIFACT STUDIO, PPT QA & SECURITY
# ---------------------------------------------------------
def test_notebooklm_ppt_validation_and_studio_artifacts():
    sid = "demo_cybersecurity_module_2"

    async def _run():
        res = await ppt_service.generate_presentation_with_report(sid, slide_count=7)
        report = res["validation_report"]
        assert report["passed"] is True
        assert report["overflow_warnings"] == 0
        assert report["duplicate_images"] == 0
        assert len(res["preview_slides"]) >= 5

    asyncio.run(_run())

    # Flashcards, Concept Map, Formula Sheet via Studio endpoint
    for atype in ("flashcards", "concept_map", "formula_sheet"):
        resp = client.post(f"/api/sessions/{sid}/artifacts/generate", json={"artifact_type": atype})
        assert resp.status_code == 200
        assert resp.json()["status"] == "SUCCESS"

    # Security headers & path traversal block
    root_res = client.get("/")
    assert root_res.headers.get("X-Content-Type-Options") == "nosniff"
    assert root_res.headers.get("X-Frame-Options") == "DENY"

    bad_export = client.get(f"/api/exports/{sid}/..%5C..%5Cmain.py")
    assert bad_export.status_code in (400, 403, 404)
