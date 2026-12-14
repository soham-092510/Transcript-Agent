import logging
import os
import io
import asyncio
import tempfile
from typing import List, Dict, Any, Optional
from backend.app.providers.base import TranscriptionProvider
from backend.app.core.config import settings
from backend.app.services.transcript_quality_service import transcript_quality_service

logger = logging.getLogger(__name__)

SUPPORTED_WHISPER_MODELS = [
    {"id": "tiny.en", "label": "Tiny English (~75MB, fastest)", "min_ram_gb": 1},
    {"id": "tiny", "label": "Tiny Multilingual (~75MB)", "min_ram_gb": 1},
    {"id": "base.en", "label": "Base English (~145MB, balanced)", "min_ram_gb": 2},
    {"id": "base", "label": "Base Multilingual (~145MB)", "min_ram_gb": 2},
    {"id": "small.en", "label": "Small English (~480MB, high accuracy)", "min_ram_gb": 4},
    {"id": "small", "label": "Small Multilingual (~480MB)", "min_ram_gb": 4},
]


class LocalWhisperTranscriptionProvider(TranscriptionProvider):
    def __init__(self, model_size: str = settings.WHISPER_MODEL):
        self.model_size = model_size
        self.language: Optional[str] = getattr(settings, "WHISPER_LANGUAGE", "en")
        self._model = None
        self._checked = False

    def configure_model(self, model_size: Optional[str] = None, language: Optional[str] = None) -> Dict[str, Any]:
        """Allows runtime switching of Whisper model and language with safe resource checks."""
        if model_size and any(m["id"] == model_size for m in SUPPORTED_WHISPER_MODELS):
            if model_size != self.model_size:
                self.model_size = model_size
                self._model = None
                self._checked = False
        if language is not None:
            self.language = None if language.lower() in ("auto", "") else language.lower()
        return {
            "model": self.model_size,
            "language": self.language or "auto",
            "supported_models": SUPPORTED_WHISPER_MODELS,
        }

    def _load_model(self):
        if self._model is None and not self._checked:
            from faster_whisper import WhisperModel
            cpu_count = os.cpu_count() or 2
            threads = 2 if (cpu_count >= 4 and not settings.IS_CLOUD) else 1
            for candidate in dict.fromkeys([self.model_size, "tiny.en"]):
                try:
                    logger.info(f"Loading faster-whisper model ({candidate})...")
                    self._model = WhisperModel(
                        candidate,
                        device="cpu",
                        compute_type="int8",
                        cpu_threads=threads,
                        num_workers=1,
                    )
                    self.model_size = candidate
                    break
                except Exception as e:
                    logger.warning(f"faster-whisper model {candidate} load fallback: {e}")
            self._checked = True
        return self._model

    async def is_available(self) -> bool:
        return self._load_model() is not None

    def _build_decode_kwargs(self) -> Dict[str, Any]:
        lang = None if not self.language or self.language == "auto" else self.language
        # English-only models (.en) must not receive conflicting non-English lang tags
        if self.model_size.endswith(".en"):
            lang = "en"
        return dict(
            beam_size=2,
            best_of=2,
            temperature=[0.0, 0.2],
            language=lang,
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=400, speech_pad_ms=250, threshold=0.35),
            condition_on_previous_text=False,
            repetition_penalty=1.08,
            no_repeat_ngram_size=5,
            hallucination_silence_threshold=0.6,
            log_prob_threshold=-1.2,
            no_speech_threshold=0.68,
            compression_ratio_threshold=2.4,
            initial_prompt="Clear educational lecture speech. Transcribe every word accurately with proper punctuation.",
            word_timestamps=False,
        )

    def _extract_segments(self, segments_iter, speaker_hint: str = "Instructor") -> List[Dict[str, Any]]:
        results: List[Dict[str, Any]] = []
        for s in segments_iter:
            raw_text = (s.text or "").strip()
            if not raw_text:
                continue
            avg_lp = float(getattr(s, "avg_logprob", -0.35) or -0.35)
            no_sp = float(getattr(s, "no_speech_prob", 0.1) or 0.1)
            comp_r = float(getattr(s, "compression_ratio", 1.2) or 1.2)
            q_res = transcript_quality_service.detect_and_clean(
                raw_text=raw_text,
                avg_logprob=avg_lp,
                no_speech_prob=no_sp,
                compression_ratio=comp_r,
            )
            results.append({
                "start": float(s.start),
                "end": float(s.end),
                "text": q_res.cleaned_text,
                "raw_text": q_res.raw_text,
                "quality_status": q_res.quality_status,
                "issue_type": q_res.issue_type,
                "repetition_ratio": q_res.repetition_ratio,
                "should_discard": q_res.should_discard,
                "confidence": q_res.confidence,
                "avg_logprob": avg_lp,
                "no_speech_prob": no_sp,
                "compression_ratio": comp_r,
                "speaker": speaker_hint,
            })
        return results

    async def transcribe_audio_file(self, audio_path: str) -> List[Dict[str, Any]]:
        model = self._load_model()
        if model is None:
            return []

        def _sync_transcribe():
            try:
                segments, _ = model.transcribe(audio_path, **self._build_decode_kwargs())
                return [s for s in self._extract_segments(segments) if not s["should_discard"] and s["text"]]
            except Exception as e:
                logger.error(f"Whisper transcription failed: {e}")
                return []

        return await asyncio.to_thread(_sync_transcribe)

    async def transcribe_audio_bytes(self, audio_bytes: bytes, speaker_hint: str = "Instructor") -> List[Dict[str, Any]]:
        if not audio_bytes:
            return []

        # Fast acoustic energy pre-gate before invoking Whisper (rejects pure silence/buzz in <1ms)
        pcm_info = transcript_quality_service.analyze_pcm_energy(audio_bytes)
        if pcm_info.get("is_wav") and not pcm_info.get("has_speech", True):
            return []

        model = self._load_model()
        if model is None:
            return []

        def _sync_transcribe_bytes():
            try:
                is_wav = audio_bytes[:4] == b"RIFF"
                is_webm = audio_bytes[:4] == b"\x1a\x45\xdf\xa3"
                decode_kwargs = self._build_decode_kwargs()

                if is_wav or is_webm:
                    try:
                        audio_stream = io.BytesIO(audio_bytes)
                        segments, _ = model.transcribe(audio_stream, **decode_kwargs)
                        return self._extract_segments(segments, speaker_hint=speaker_hint)
                    except Exception as in_mem_err:
                        logger.debug(f"In-memory transcription fallback required: {in_mem_err}")

                suffix = ".wav" if is_wav else ".webm"
                with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
                    tmp.write(audio_bytes)
                    tmp_path = tmp.name

                try:
                    segments, _ = model.transcribe(tmp_path, **decode_kwargs)
                    return self._extract_segments(segments, speaker_hint=speaker_hint)
                finally:
                    try:
                        if os.path.exists(tmp_path):
                            os.remove(tmp_path)
                    except Exception:
                        pass
            except Exception as e:
                logger.error(f"Whisper transcription failed: {e}")
                return []

        return await asyncio.to_thread(_sync_transcribe_bytes)


transcription_provider = LocalWhisperTranscriptionProvider()
