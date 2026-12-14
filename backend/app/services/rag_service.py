import re
import math
from typing import List, Dict, Any, Optional
from backend.app.models.schemas import EvidenceItem, Concept, TranscriptSegment, FrameCapture
from backend.app.db.database import DatabaseManager
from backend.app.providers.embedding_provider import embedding_provider


class SessionScopedRAGService:
    """
    Hybrid Session-Scoped Multimodal RAG Engine (v2.0).
    Combines:
      - BM25-inspired length-normalized lexical scoring
      - 128-dim character 3-gram semantic cosine similarity
      - Knowledge graph neighbor expansion
      - Deictic & temporal context resolution ("this slide", "that diagram", "last 20 minutes")
    Strictly preserves session-level isolation unless cross_session=True.
    """

    @staticmethod
    def _bm25_lexical_score(query_terms: set[str], doc_text: str, avg_len: float = 40.0) -> float:
        tokens = re.findall(r"\b[a-zA-Z0-9_-]{2,}\b", doc_text.lower())
        if not tokens or not query_terms:
            return 0.0
        dl = len(tokens)
        k1, b = 1.5, 0.75
        score = 0.0
        for term in query_terms:
            tf = tokens.count(term)
            if tf > 0:
                score += (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / max(1.0, avg_len))))
        return min(1.0, score / max(1.0, len(query_terms) * 1.4))

    @classmethod
    async def retrieve_context(
        cls,
        session_id: str,
        query: str,
        top_k: int = 4,
        cross_session: bool = False,
        current_timestamp_sec: Optional[float] = None,
        active_frame_id: Optional[str] = None,
        time_window_minutes: Optional[int] = None,
    ) -> Dict[str, Any]:
        q_lower = query.lower()
        is_deictic_visual = any(
            phrase in q_lower
            for phrase in [
                "this slide", "current slide", "that diagram", "this diagram",
                "on screen", "previous example", "what was just", "what did i just",
                "today's lecture", "taught so far", "last 20 minutes", "this formula",
            ]
        )

        # Parse relative time requests like "last 20 minutes"
        win_match = re.search(r"last\s+(\d+)\s+min", q_lower)
        if win_match and not time_window_minutes:
            time_window_minutes = int(win_match.group(1))

        query_vec = await embedding_provider.get_embedding(query)
        raw_terms = re.findall(r"\b[a-zA-Z0-9_-]{2,}\b", q_lower)
        stopwords = {
            "who", "is", "are", "the", "of", "and", "in", "to", "a", "an", "for",
            "with", "what", "how", "why", "can", "you", "tell", "me", "about",
            "hi", "hello", "hey", "this", "that", "from", "on", "at", "by", "explain",
        }
        meaningful_terms = {t for t in raw_terms if t not in stopwords and len(t) >= 3}

        # Allow contextual retrieval for deictic queries ("explain the current slide") even if domain terms aren't named
        if not meaningful_terms and not is_deictic_visual and not time_window_minutes and not active_frame_id:
            return {
                "formatted_context": "",
                "has_session_evidence": False,
                "evidence": [],
                "concepts": [],
                "transcripts": [],
                "frames": [],
                "graph_edges": [],
            }

        sessions_to_search = [session_id]
        if cross_session:
            all_s = DatabaseManager.list_sessions()
            sessions_to_search = [s.id for s in all_s]

        matched_concepts: List[Dict[str, Any]] = []
        matched_transcripts: List[Dict[str, Any]] = []
        matched_frames: List[Dict[str, Any]] = []
        evidence_citations: List[EvidenceItem] = []

        for sid in sessions_to_search:
            concepts = DatabaseManager.get_concepts(sid)
            segments = DatabaseManager.get_transcript_segments(sid)
            frames = DatabaseManager.get_frames(sid)

            max_ts = max(
                [s.timestamp_end or 0.0 for s in segments] + [f.timestamp_sec or 0.0 for f in frames] + [0.0]
            )
            min_window_ts = (max_ts - time_window_minutes * 60.0) if time_window_minutes else None

            for c in concepts:
                c_text = f"{c.name} {c.definition} {c.simple_explanation or ''} {' '.join(c.related_concepts)}"
                c_words = set(re.findall(r"\b\w+\b", c_text.lower()))
                overlap = len(c_words.intersection(meaningful_terms))
                if overlap == 0 and not is_deictic_visual:
                    continue

                c_vec = await embedding_provider.get_embedding(c_text)
                sem = embedding_provider.cosine_similarity(query_vec, c_vec)
                lex = cls._bm25_lexical_score(meaningful_terms, c_text, avg_len=35.0)
                score = 0.55 * sem + 0.45 * lex + (0.2 if (is_deictic_visual and c.exam_importance == "High") else 0.0)
                matched_concepts.append({"concept": c, "score": score, "session_id": sid})

            for seg in segments:
                if min_window_ts is not None and (seg.timestamp_end or 0.0) < min_window_ts:
                    continue
                seg_words = set(re.findall(r"\b\w+\b", seg.text.lower()))
                overlap = len(seg_words.intersection(meaningful_terms))
                is_recent_window = min_window_ts is not None or is_deictic_visual
                if overlap == 0 and not is_recent_window:
                    continue

                s_vec = await embedding_provider.get_embedding(seg.text)
                sem = embedding_provider.cosine_similarity(query_vec, s_vec)
                lex = cls._bm25_lexical_score(meaningful_terms, seg.text, avg_len=60.0)
                recency_boost = 0.35 if is_recent_window else 0.0
                if current_timestamp_sec is not None and abs((seg.timestamp_start or 0.0) - current_timestamp_sec) <= 90.0:
                    recency_boost += 0.25
                matched_transcripts.append({"segment": seg, "score": 0.5 * sem + 0.5 * lex + recency_boost, "session_id": sid})

            for f in frames:
                if min_window_ts is not None and (f.timestamp_sec or 0.0) < min_window_ts:
                    continue
                f_text = f"{f.topic_label or ''} {f.ocr_text} {f.visual_description} {' '.join(f.concepts)}"
                f_words = set(re.findall(r"\b\w+\b", f_text.lower()))
                overlap = len(f_words.intersection(meaningful_terms))
                is_active = active_frame_id is not None and f.id == active_frame_id
                if overlap == 0 and not is_active and not is_deictic_visual and min_window_ts is None:
                    continue

                f_vec = await embedding_provider.get_embedding(f_text)
                sem = embedding_provider.cosine_similarity(query_vec, f_vec)
                lex = cls._bm25_lexical_score(meaningful_terms, f_text, avg_len=35.0)
                boost = 0.8 if is_active else (0.3 if is_deictic_visual else 0.0)
                if f.is_pinned:
                    boost += 0.1
                matched_frames.append({"frame": f, "score": 0.5 * sem + 0.5 * lex + boost, "session_id": sid})

        matched_concepts.sort(key=lambda x: x["score"], reverse=True)
        matched_transcripts.sort(key=lambda x: x["score"], reverse=True)
        matched_frames.sort(key=lambda x: x["score"], reverse=True)

        threshold = 0.22 if (is_deictic_visual or time_window_minutes or active_frame_id) else 0.35
        top_concepts = [item["concept"] for item in matched_concepts[:top_k] if item["score"] >= threshold]
        top_transcripts = [item["segment"] for item in matched_transcripts[:top_k] if item["score"] >= threshold]
        top_frames = [item["frame"] for item in matched_frames[:top_k] if item["score"] >= threshold]

        # Ensure deictic visual queries always attach latest/active frame if available
        if (is_deictic_visual or active_frame_id) and not top_frames:
            all_frames = DatabaseManager.get_frames(session_id)
            if active_frame_id:
                hit = next((f for f in all_frames if f.id == active_frame_id), None)
                if hit:
                    top_frames = [hit]
            elif all_frames:
                top_frames = [all_frames[-1]]

        # Expand knowledge graph edges connected to retrieved concepts
        graph_edges = DatabaseManager.get_concept_relationships(session_id)
        top_c_names = {c.name.lower() for c in top_concepts}
        relevant_edges = [
            e for e in graph_edges
            if e.source_concept.lower() in top_c_names or e.target_concept.lower() in top_c_names
        ][:6]

        seen_ts = set()
        for c in top_concepts:
            if c.evidence_timestamp and c.evidence_timestamp not in seen_ts:
                seen_ts.add(c.evidence_timestamp)
                evidence_citations.append(EvidenceItem(
                    timestamp=c.evidence_timestamp,
                    frame_id=c.evidence_frame_id,
                    thumbnail_url=f"/api/frames/{c.evidence_frame_id}/thumbnail" if c.evidence_frame_id else None,
                    quote=c.definition,
                    concept_name=c.name,
                ))

        for seg in top_transcripts:
            if seg.timestamp_formatted not in seen_ts:
                seen_ts.add(seg.timestamp_formatted)
                evidence_citations.append(EvidenceItem(
                    timestamp=seg.timestamp_formatted,
                    timestamp_sec=seg.timestamp_start,
                    frame_id=seg.associated_frame_id,
                    thumbnail_url=f"/api/frames/{seg.associated_frame_id}/thumbnail" if seg.associated_frame_id else None,
                    quote=seg.text[:140] + "..." if len(seg.text) > 140 else seg.text,
                    concept_name=seg.topic or "Lecture Speech",
                ))

        for f in top_frames:
            if f.timestamp_formatted not in seen_ts and len(evidence_citations) < 6:
                seen_ts.add(f.timestamp_formatted)
                evidence_citations.append(EvidenceItem(
                    timestamp=f.timestamp_formatted,
                    timestamp_sec=f.timestamp_sec,
                    frame_id=f.id,
                    thumbnail_url=f"/api/frames/{f.id}/thumbnail",
                    quote=f.ocr_text[:120] if f.ocr_text else f.visual_description,
                    concept_name=f.topic_label or f.category.value,
                ))

        context_parts = []
        if top_concepts:
            context_parts.append("### [OBSERVED CONCEPTS & DEFINITIONS FROM LECTURE]:")
            for c in top_concepts:
                context_parts.append(f"- **{c.name}** (at {c.evidence_timestamp or 'lesson'}): {c.definition}")
                if c.simple_explanation:
                    context_parts.append(f"  *Simple summary*: {c.simple_explanation}")

        if top_transcripts:
            context_parts.append("\n### [LECTURE TRANSCRIPT EVIDENCE]:")
            for s in top_transcripts:
                context_parts.append(f"[{s.timestamp_formatted}] ({s.speaker or 'Instructor'}): {s.text}")

        if top_frames:
            context_parts.append("\n### [OBSERVED SLIDES & VISUAL REGIONS]:")
            for f in top_frames:
                lbl = f.topic_label or f.category.value
                context_parts.append(f"[{f.timestamp_formatted}] ({lbl}) - {f.visual_description}")
                if f.ocr_text:
                    context_parts.append(f"  *Slide Text (OCR)*: {f.ocr_text[:180]}")

        if relevant_edges:
            context_parts.append("\n### [CONCEPT GRAPH RELATIONSHIPS]:")
            for e in relevant_edges:
                context_parts.append(f"- {e.source_concept} --[{e.relation_type}]--> {e.target_concept}")

        has_evidence = bool(top_concepts or top_transcripts or top_frames)
        formatted_context = "\n".join(context_parts) if context_parts else "No specific matching segment found in current session."

        return {
            "formatted_context": formatted_context,
            "has_session_evidence": has_evidence,
            "concepts": top_concepts,
            "transcripts": top_transcripts,
            "frames": top_frames,
            "evidence": evidence_citations,
            "graph_edges": relevant_edges,
        }


rag_service = SessionScopedRAGService()
