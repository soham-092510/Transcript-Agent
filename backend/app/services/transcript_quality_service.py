import re
import struct
import math
import difflib
import logging
from typing import Dict, Any, List, Optional, Tuple
from dataclasses import dataclass

from backend.app.models.schemas import TranscriptQualityEvent
from backend.app.db.database import DatabaseManager

logger = logging.getLogger(__name__)

# Known Whisper silence/music hallucination phrases (lowercased, punctuation stripped)
WHISPER_HALLUCINATION_PHRASES = {
    "thank you",
    "thank you very much",
    "thank you so much",
    "thanks for watching",
    "thanks for listening",
    "thank you for watching",
    "subscribe",
    "please subscribe",
    "like and subscribe",
    "subtitles by the amara org community",
    "amara org",
    "mbc",
    "you",
    "bye",
    "bye bye",
    "okay",
    "hmm",
    "uh",
    "um",
}


@dataclass
class TranscriptQualityResult:
    raw_text: str
    cleaned_text: str
    quality_status: str  # "CLEAN" | "CLEANED" | "QUARANTINED"
    issue_type: Optional[str]
    severity: str  # "none" | "low" | "medium" | "high"
    repetition_ratio: float
    confidence: float
    should_discard: bool


class TranscriptQualityService:
    """
    Production Transcript Correction & Anti-Hallucination Pipeline:
    Raw Audio -> PCM Acoustic Energy Check -> ASR -> Overlap Reconciliation
    -> Character-Run & N-Gram Loop Detection -> Hallucination Suppression
    -> Genuine Repetition Preservation -> Sentence Reconstruction -> Storage.
    """

    @staticmethod
    def analyze_pcm_energy(audio_bytes: bytes) -> Dict[str, Any]:
        """
        Inspects RIFF/WAV 16-bit PCM bytes directly in memory before calling Whisper.
        Filters pure silence, microphone disconnect buzz, or flat digital zeros.
        """
        if not audio_bytes or len(audio_bytes) < 48:
            return {"is_wav": False, "has_speech": True, "rms_norm": 0.05}

        if audio_bytes[:4] != b"RIFF":
            # Non-WAV formats (e.g. WebM/Opus) pass through to Whisper's Silero VAD
            return {"is_wav": False, "has_speech": True, "rms_norm": 0.05}

        try:
            # Locate 'data' chunk
            data_idx = audio_bytes.find(b"data")
            if data_idx == -1 or data_idx + 8 >= len(audio_bytes):
                return {"is_wav": True, "has_speech": False, "rms_norm": 0.0}

            pcm_data = audio_bytes[data_idx + 8:]
            sample_count = len(pcm_data) // 2
            if sample_count < 80:
                return {"is_wav": True, "has_speech": False, "rms_norm": 0.0}

            samples = struct.unpack(f"<{sample_count}h", pcm_data[:sample_count * 2])
            mean_dc = sum(samples) / sample_count
            sum_sq = 0.0
            peak = 0.0
            for s in samples:
                centered = s - mean_dc
                abs_c = abs(centered)
                if abs_c > peak:
                    peak = abs_c
                sum_sq += centered * centered

            rms_norm = math.sqrt(sum_sq / sample_count) / 32768.0
            peak_norm = peak / 32768.0
            has_speech = rms_norm >= 0.0005 and peak_norm >= 0.003
            return {
                "is_wav": True,
                "has_speech": has_speech,
                "rms_norm": round(rms_norm, 6),
                "peak_norm": round(peak_norm, 6),
            }
        except Exception as e:
            logger.debug(f"PCM analysis fallback: {e}")
            return {"is_wav": True, "has_speech": True, "rms_norm": 0.03}

    @staticmethod
    def normalize_phrase(text: str) -> str:
        return re.sub(r"[^a-z0-9\s]", "", text.lower()).strip()

    @classmethod
    def detect_and_clean(
        cls,
        raw_text: str,
        avg_logprob: float = -0.35,
        no_speech_prob: float = 0.1,
        compression_ratio: float = 1.2,
    ) -> TranscriptQualityResult:
        raw = (raw_text or "").strip()
        if not raw:
            return TranscriptQualityResult(
                raw_text="", cleaned_text="", quality_status="QUARANTINED",
                issue_type="empty_segment", severity="low", repetition_ratio=0.0,
                confidence=0.0, should_discard=True
            )

        issues: List[str] = []
        text = raw

        # 1. Whisper segment-level acoustic/hallucination metadata gate
        if no_speech_prob > 0.72 and avg_logprob < -0.95:
            return TranscriptQualityResult(
                raw_text=raw, cleaned_text="", quality_status="QUARANTINED",
                issue_type="silence_hallucination", severity="high",
                repetition_ratio=1.0, confidence=max(0.0, 1.0 - no_speech_prob),
                should_discard=True
            )

        # 2. Collapse pathological character-run glitches ("rrrrrrr...", "aaaaaahhhh", "r r r r r")
        char_run_pattern = re.compile(r"([a-zA-Z])\1{4,}")
        if char_run_pattern.search(text):
            issues.append("character_run_glitch")
            text = char_run_pattern.sub(r"\1", text)

        # Single-letter spaced loops like "r r r r r r"
        spaced_single = re.compile(r"\b([a-zA-Z])(?:\s+\1){3,}\b", re.IGNORECASE)
        if spaced_single.search(text):
            issues.append("spaced_char_loop")
            text = spaced_single.sub("", text).strip()

        # Punctuation / dot flood (".......")
        text = re.sub(r"\.{4,}", "...", text)
        text = re.sub(r"\s+", " ", text).strip()

        # 3. Check if entire segment is purely known Whisper silence filler hallucination
        norm_full = cls.normalize_phrase(text)
        tokens_norm = [t for t in norm_full.split() if t]
        if not tokens_norm or all(len(t) == 1 and t not in ("a", "i") for t in tokens_norm):
            return TranscriptQualityResult(
                raw_text=raw, cleaned_text="", quality_status="QUARANTINED",
                issue_type="character_glitch_noise", severity="high",
                repetition_ratio=1.0, confidence=0.1, should_discard=True
            )

        # Detect repeated acknowledgement loops ("Thank you" x N, "Thanks for watching", etc.)
        # Split into sentence-like clauses or tokens
        clauses = [c.strip() for c in re.split(r"[.!?]+", text) if c.strip()]
        if clauses:
            norm_clauses = [cls.normalize_phrase(c) for c in clauses if cls.normalize_phrase(c)]
            if norm_clauses:
                filler_clause_hits = sum(1 for nc in norm_clauses if nc in WHISPER_HALLUCINATION_PHRASES)
                if filler_clause_hits == len(norm_clauses) and (len(norm_clauses) >= 2 or no_speech_prob > 0.35 or avg_logprob < -0.75):
                    return TranscriptQualityResult(
                        raw_text=raw, cleaned_text="", quality_status="QUARANTINED",
                        issue_type="hallucinated_acknowledgement_loop", severity="high",
                        repetition_ratio=1.0, confidence=0.15, should_discard=True
                    )

        # 4. N-gram consecutive repetition cycle detector (handles both "Thank you Thank you Thank you" and "the the the")
        words = text.split()
        original_word_count = len(words)
        collapsed_loops = 0

        # Check consecutive n-gram cycles from longest (8) down to 1
        n = 8
        while n >= 1:
            if len(words) < n * 2:
                n -= 1
                continue
            new_words: List[str] = []
            i = 0
            while i < len(words):
                gram = [w.lower().strip(".,?!;:") for w in words[i:i + n]]
                if len(gram) == n:
                    # Count consecutive repeats of this exact gram
                    repeats = 1
                    j = i + n
                    while j + n <= len(words):
                        next_gram = [w.lower().strip(".,?!;:") for w in words[j:j + n]]
                        if next_gram == gram:
                            repeats += 1
                            j += n
                        else:
                            break

                    gram_phrase = " ".join(gram).strip()
                    is_filler = gram_phrase in WHISPER_HALLUCINATION_PHRASES or (n == 1 and len(gram_phrase) <= 3)

                    # Genuine pedagogical repetition:
                    # If an instructor repeats a meaningful phrase (not filler, >=2 chars) cleanly 2 times
                    # with good acoustic confidence, preserve it! Collapse >= 3 or low-confidence filler repeats.
                    if repeats >= 3 or (repeats == 2 and (is_filler or avg_logprob < -0.85 or no_speech_prob > 0.45)):
                        collapsed_loops += repeats - 1
                        if "ngram_repetition_loop" not in issues:
                            issues.append("ngram_repetition_loop")
                        if is_filler and repeats >= 3:
                            # Skip pathological repeated filler entirely
                            i = j
                            continue
                        new_words.extend(words[i:i + n])
                        i = j
                        continue
                new_words.append(words[i])
                i += 1
            words = new_words
            n -= 1

        text = " ".join(words).strip()

        # 5. Global repetition ratio check after collapsing
        clean_tokens = [w.lower().strip(".,?!;:") for w in text.split() if w.strip(".,?!;:")]
        unique_ratio = len(set(clean_tokens)) / max(1, len(clean_tokens))
        rep_ratio = round(1.0 - unique_ratio, 3)

        # If compression_ratio is extreme or text is still overwhelmingly repetitive nonsense
        if not text or (len(clean_tokens) >= 6 and unique_ratio < 0.25) or (compression_ratio > 2.8 and unique_ratio < 0.4):
            return TranscriptQualityResult(
                raw_text=raw, cleaned_text="", quality_status="QUARANTINED",
                issue_type=issues[0] if issues else "excessive_repetition",
                severity="high", repetition_ratio=max(rep_ratio, round(collapsed_loops / max(1, original_word_count), 3)),
                confidence=0.2, should_discard=True
            )

        # Also check single surviving hallucination phrase if low logprob
        if cls.normalize_phrase(text) in WHISPER_HALLUCINATION_PHRASES and (avg_logprob < -0.65 or no_speech_prob > 0.30 or collapsed_loops > 0):
            return TranscriptQualityResult(
                raw_text=raw, cleaned_text="", quality_status="QUARANTINED",
                issue_type="hallucinated_acknowledgement_loop",
                severity="high", repetition_ratio=1.0,
                confidence=0.2, should_discard=True
            )

        # 6. Punctuation & sentence capitalization reconstruction
        text = cls._reconstruct_sentences(text)

        quality_status = "CLEANED" if issues else "CLEAN"
        confidence = round(max(0.1, min(0.99, (1.0 - no_speech_prob * 0.6) * (0.98 if not issues else 0.85))), 3)

        return TranscriptQualityResult(
            raw_text=raw,
            cleaned_text=text,
            quality_status=quality_status,
            issue_type=issues[0] if issues else None,
            severity="medium" if issues else "none",
            repetition_ratio=rep_ratio,
            confidence=confidence,
            should_discard=False
        )

    @staticmethod
    def _reconstruct_sentences(text: str) -> str:
        text = re.sub(r"\s+([.,?!;:])", r"\1", text)
        text = re.sub(r"([.,?!;:])([^\s\d\"'])", r"\1 \2", text)
        text = re.sub(r"\s+", " ", text).strip()
        if not text:
            return ""
        # Capitalize first character and character after sentence enders
        parts = re.split(r"([.!?]\s+)", text)
        rebuilt: List[str] = []
        for idx, part in enumerate(parts):
            if idx % 2 == 0 and part:
                rebuilt.append(part[0].upper() + part[1:])
            else:
                rebuilt.append(part)
        return "".join(rebuilt).strip()

    @classmethod
    def is_duplicate_of_recent(cls, existing_text: str, candidate_text: str) -> bool:
        """
        Source-aware reconciliation between Web Speech API and Whisper.
        Only treats a chunk as completely redundant when >=4 consecutive words closely duplicate
        the existing tail; shorter boundary overlaps are stitched cleanly by _deduplicate_overlap.
        """
        if not existing_text or not candidate_text:
            return False
        cand_norm = cls.normalize_phrase(candidate_text)
        if not cand_norm:
            return True
        cand_words = cand_norm.split()
        if len(cand_words) < 4:
            return False
        tail_words = cls.normalize_phrase(existing_text).split()[-max(18, len(cand_words) + 6):]
        tail_str = " ".join(tail_words)
        if cand_norm in tail_str:
            return True
        ratio = difflib.SequenceMatcher(None, tail_str[-len(cand_norm) - 10:], cand_norm).ratio()
        return ratio >= 0.90

    @classmethod
    def process_and_log(
        cls,
        session_id: str,
        raw_text: str,
        timestamp_sec: float,
        avg_logprob: float = -0.35,
        no_speech_prob: float = 0.1,
        compression_ratio: float = 1.2,
    ) -> TranscriptQualityResult:
        res = cls.detect_and_clean(
            raw_text=raw_text,
            avg_logprob=avg_logprob,
            no_speech_prob=no_speech_prob,
            compression_ratio=compression_ratio,
        )
        if res.issue_type:
            try:
                evt = TranscriptQualityEvent(
                    session_id=session_id,
                    raw_text=res.raw_text[:2000],
                    cleaned_text=res.cleaned_text[:2000],
                    issue_type=res.issue_type,
                    severity=res.severity,
                    repetition_ratio=res.repetition_ratio,
                    timestamp_sec=timestamp_sec,
                    action_taken="quarantined" if res.should_discard else "cleaned",
                    recoverable=True,
                )
                DatabaseManager.add_transcript_quality_event(evt)
            except Exception as e:
                logger.debug(f"Could not log transcript quality event: {e}")
        return res


transcript_quality_service = TranscriptQualityService()
