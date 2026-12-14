import re
import logging
from typing import List, Optional, Dict, Any
from backend.app.models.schemas import Concept, FrameCapture, ConceptRelationship
from backend.app.db.database import DatabaseManager

logger = logging.getLogger(__name__)


class KnowledgeExtractionService:
    """
    Multimodal Knowledge Graph & Timeline Extractor.
    Transforms raw transcripts and visual frames into connected Concepts, Formulas,
    Examples, and ConceptRelationships strictly grounded in session evidence.
    """

    @classmethod
    async def extract_knowledge_from_chunk(
        cls,
        session_id: str,
        transcript_text: str,
        timestamp_formatted: str,
        frame: Optional[FrameCapture] = None,
    ) -> List[Concept]:
        if not transcript_text or len(transcript_text.strip()) < 15:
            return []

        found_concepts: List[Concept] = []

        def_patterns = [
            r"\b([A-Z][a-zA-Z0-9\s-]{2,32})\s+(?:is|are|refers to|means|is defined as)\s+([^.\n]{10,180})",
            r"(?:what is|concept of|architecture of|principle of)\s+([A-Za-z0-9\s-]{3,32})\?*\s*[-:]?\s*([^.\n]{10,180})",
            r"\b([A-Z][a-zA-Z0-9\s-]{2,32}):\s+([^.\n]{10,180})",
        ]

        extracted_pairs = []
        for pattern in def_patterns:
            matches = re.findall(pattern, transcript_text, re.IGNORECASE)
            for m in matches:
                name = re.sub(r"\s+", " ", m[0]).strip().title()
                definition = re.sub(r"\s+", " ", m[1]).strip()
                if 2 < len(name) < 42 and len(definition) > 10:
                    extracted_pairs.append((name, definition))

        if not extracted_pairs and frame and frame.ocr_text:
            lines = [l.strip() for l in frame.ocr_text.split("\n") if len(l.strip()) > 3]
            if lines:
                extracted_pairs.append((lines[0][:40].title(), " ".join(lines[1:3]) or transcript_text[:140]))

        existing = DatabaseManager.get_concepts(session_id)
        existing_names = {c.name.lower(): c for c in existing}

        for name, defn in extracted_pairs:
            low_name = name.lower()
            if low_name in existing_names:
                continue

            related = [
                w.strip().title()
                for w in re.findall(r"\b[A-Z][a-zA-Z0-9]{3,}\b", transcript_text)[:4]
                if w.lower() != low_name
            ]
            # Also connect sequentially to existing concepts mentioned in the same text
            mentioned_existing = [
                ex.name for ex in existing if ex.name.lower() in transcript_text.lower() and ex.name.lower() != low_name
            ]
            for target_name in (mentioned_existing or related)[:3]:
                DatabaseManager.add_concept_relationship(
                    ConceptRelationship(
                        session_id=session_id,
                        source_concept=name,
                        target_concept=target_name,
                        relation_type="relates_to" if target_name in related else "depends_on",
                        evidence_timestamp=timestamp_formatted,
                        evidence_frame_id=frame.id if frame else None,
                        confidence=0.88,
                    )
                )

            is_exam_high = any(
                w in transcript_text.lower()
                for w in ["important", "exam", "critical", "remember", "key", "formula", "must know"]
            )
            concept = Concept(
                session_id=session_id,
                name=name,
                definition=defn,
                simple_explanation=f"In simple terms, {name} is {defn[0].lower() + defn[1:] if defn else defn}",
                deep_explanation=f"{name}: {defn} — Observed at [{timestamp_formatted}] in: '{transcript_text[:180]}'",
                evidence_timestamp=timestamp_formatted,
                evidence_frame_id=frame.id if frame else None,
                related_concepts=list(dict.fromkeys(mentioned_existing + related))[:4],
                exam_importance="High" if is_exam_high else "Medium",
                difficulty="Intermediate",
                confidence=0.92,
            )
            DatabaseManager.add_concept(concept)
            existing_names[low_name] = concept
            found_concepts.append(concept)

        return found_concepts

    @classmethod
    def build_multimodal_timeline(cls, session_id: str) -> List[Dict[str, Any]]:
        """
        Merges captured visual frames, transcript segments, and extracted concepts
        into one synchronized chronological timeline linking slides <-> spoken explanations.
        """
        frames = DatabaseManager.get_frames(session_id)
        segments = DatabaseManager.get_transcript_segments(session_id)
        concepts = DatabaseManager.get_concepts(session_id)

        timeline: List[Dict[str, Any]] = []

        for f in frames:
            nearby_speech = [
                s.text[:220]
                for s in segments
                if abs((s.timestamp_start or 0.0) - (f.timestamp_sec or 0.0)) <= 60.0
            ]
            timeline.append({
                "kind": "visual_slide",
                "timestamp_sec": f.timestamp_sec,
                "timestamp": f.timestamp_formatted,
                "category": f.category.value,
                "title": f.topic_label or f.visual_description[:70],
                "summary": f.ocr_text[:200] if f.ocr_text else f.visual_description,
                "spoken_context": " ".join(nearby_speech)[:260],
                "frame_id": f.id,
                "region_id": f.region_id,
                "importance": f.importance_score,
            })

        for seg in segments:
            timeline.append({
                "kind": "transcript",
                "timestamp_sec": seg.timestamp_start,
                "timestamp": seg.timestamp_formatted,
                "category": "SPEECH",
                "title": f"{seg.speaker or 'Instructor'} Explanation",
                "summary": seg.text[:280],
                "frame_id": seg.associated_frame_id,
                "quality_status": seg.quality_status,
            })

        for c in concepts:
            ts_str = c.evidence_timestamp or "00:00"
            sec = 0.0
            try:
                parts = [int(p) for p in ts_str.split(":")]
                if len(parts) == 2:
                    sec = parts[0] * 60 + parts[1]
                elif len(parts) == 3:
                    sec = parts[0] * 3600 + parts[1] * 60 + parts[2]
            except Exception:
                sec = 0.0
            timeline.append({
                "kind": "concept",
                "timestamp_sec": sec,
                "timestamp": ts_str,
                "category": "CONCEPT",
                "title": c.name,
                "summary": c.definition,
                "frame_id": c.evidence_frame_id,
                "exam_importance": c.exam_importance,
            })

        timeline.sort(key=lambda item: (item.get("timestamp_sec", 0.0), item.get("kind", "")))
        return timeline

    @classmethod
    def get_knowledge_graph(cls, session_id: str) -> Dict[str, Any]:
        """Returns nodes (concepts + frames) and directed edges for the interactive Knowledge Graph UI."""
        concepts = DatabaseManager.get_concepts(session_id)
        rels = DatabaseManager.get_concept_relationships(session_id)
        frames = DatabaseManager.get_frames(session_id)

        nodes: List[Dict[str, Any]] = []
        seen_names = set()
        for c in concepts:
            nodes.append({
                "id": c.name,
                "label": c.name,
                "type": "concept",
                "definition": c.definition,
                "timestamp": c.evidence_timestamp,
                "frame_id": c.evidence_frame_id,
                "exam_importance": c.exam_importance,
            })
            seen_names.add(c.name.lower())

        edges: List[Dict[str, Any]] = []
        for r in rels:
            if r.target_concept.lower() not in seen_names:
                nodes.append({
                    "id": r.target_concept,
                    "label": r.target_concept,
                    "type": "subconcept",
                    "definition": f"Connected concept referenced alongside {r.source_concept}",
                    "timestamp": r.evidence_timestamp,
                })
                seen_names.add(r.target_concept.lower())
            edges.append({
                "id": r.id,
                "source": r.source_concept,
                "target": r.target_concept,
                "relation": r.relation_type,
                "timestamp": r.evidence_timestamp,
                "confidence": r.confidence,
            })

        # Fallback: connect sequential concepts if no explicit relationship edges exist yet
        if len(concepts) >= 2 and not edges:
            for i in range(len(concepts) - 1):
                edges.append({
                    "id": f"seq_{i}",
                    "source": concepts[i].name,
                    "target": concepts[i + 1].name,
                    "relation": "leads_to",
                    "timestamp": concepts[i + 1].evidence_timestamp,
                    "confidence": 0.75,
                })

        return {
            "session_id": session_id,
            "nodes": nodes,
            "edges": edges,
            "frame_count": len(frames),
            "timeline": cls.build_multimodal_timeline(session_id),
        }


knowledge_service = KnowledgeExtractionService()
