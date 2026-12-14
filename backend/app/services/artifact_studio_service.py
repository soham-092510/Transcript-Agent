import os
import re
import time
import json
import logging
from typing import Any, Dict, List, Optional

from backend.app.db.database import DatabaseManager, get_session_dir
from backend.app.models.schemas import PPTStyle
from backend.app.services.knowledge_service import knowledge_service
from backend.app.services.ppt_service import ppt_service
from backend.app.services.pdf_service import pdf_service
from backend.app.services.diagram_service import diagram_service

logger = logging.getLogger(__name__)


class ArtifactStudioService:
    """
    NotebookLM-Style Learning Artifact Studio.
    Generates grounded study decks, flashcards, concept maps, formula sheets,
    revision sheets, PDF packs, and interactive previews from one unified knowledge store.
    """

    @classmethod
    async def generate_artifact(
        cls,
        session_id: str,
        artifact_type: str = "ppt",
        style: PPTStyle = PPTStyle.TEACHING,
        slide_count: int = 8,
        custom_focus: Optional[str] = None,
        time_window_minutes: Optional[int] = None,
    ) -> Dict[str, Any]:
        session = DatabaseManager.get_session(session_id)
        if not session:
            raise ValueError(f"Session '{session_id}' not found")

        atype = artifact_type.lower().strip()
        if atype == "ppt":
            res = await ppt_service.generate_presentation_with_report(
                session_id=session_id,
                style=style,
                slide_count=slide_count,
                custom_focus=custom_focus,
            )
            return {
                "status": "SUCCESS",
                "artifact_type": "ppt",
                "filename": res["filename"],
                "download_url": res["download_url"],
                "preview_slides": res["preview_slides"],
                "validation_report": res["validation_report"],
            }

        if atype in ("slide_pdf", "teaching_report", "visual_pack"):
            pdf_type = "slide_only" if atype == "slide_pdf" else atype
            out_path = await pdf_service.generate_pdf(session_id=session_id, pdf_type=pdf_type)
            fname = os.path.basename(out_path)
            url = f"/api/exports/{session_id}/{fname}"
            DatabaseManager.add_artifact_job(
                session_id=session_id,
                artifact_type=atype,
                title=f"{session.title} ({atype})",
                file_path=out_path,
                download_url=url,
                preview_meta={"filename": fname, "type": atype},
                validation_report={"passed": True, "format": "pdf"},
            )
            return {"status": "SUCCESS", "artifact_type": atype, "filename": fname, "download_url": url}

        concepts = DatabaseManager.get_concepts(session_id)
        frames = DatabaseManager.get_frames(session_id)
        segments = DatabaseManager.get_transcript_segments(session_id)

        if time_window_minutes and segments:
            max_ts = max((s.timestamp_end or 0.0) for s in segments)
            cutoff = max(0.0, max_ts - time_window_minutes * 60.0)
            segments = [s for s in segments if (s.timestamp_end or 0.0) >= cutoff]

        if atype == "flashcards":
            cards: List[Dict[str, Any]] = []
            for c in concepts[:12]:
                cards.append({
                    "id": c.id,
                    "front": f"What is {c.name} and why is it used?",
                    "back": f"{c.definition} ({c.simple_explanation or ''})".strip(),
                    "timestamp": c.evidence_timestamp or "Lesson",
                    "importance": c.exam_importance,
                })
            if not cards:
                for idx, seg in enumerate(segments[:6]):
                    cards.append({
                        "id": f"fc_{idx}",
                        "front": f"What core point was explained around [{seg.timestamp_formatted}]?",
                        "back": seg.text[:220],
                        "timestamp": seg.timestamp_formatted,
                        "importance": "Medium",
                    })
            return {
                "status": "SUCCESS",
                "artifact_type": "flashcards",
                "title": f"Flashcards: {session.title}",
                "cards": cards,
            }

        if atype == "concept_map":
            graph = knowledge_service.get_knowledge_graph(session_id)
            diag = diagram_service.render_concept_diagram_asset(
                session_id=session_id,
                title=session.title[:46],
                nodes=[n["label"] for n in graph["nodes"][:4]] or ["Core Concept", "Mechanism", "Application"],
                subtitle="Session Concept Map",
                diagram_kind="hub",
            )
            return {
                "status": "SUCCESS",
                "artifact_type": "concept_map",
                "graph": graph,
                "download_url": diag["download_url"],
                "filename": diag["filename"],
            }

        if atype == "formula_sheet":
            formulas: List[Dict[str, str]] = []
            for f in frames:
                if f.category.value == "FORMULA" or any(sym in (f.ocr_text or "") for sym in ["=", "∑", "∫", "√", "θ", "->", "O("]):
                    formulas.append({
                        "timestamp": f.timestamp_formatted,
                        "expression": (f.ocr_text or f.visual_description)[:180],
                        "note": f.visual_description,
                    })
            for s in segments:
                eq_matches = re.findall(r"[A-Za-z0-9_()+\-*/^]+\s*=\s*[A-Za-z0-9_()+\-*/^\s]+", s.text)
                for eq in eq_matches[:2]:
                    formulas.append({"timestamp": s.timestamp_formatted, "expression": eq.strip(), "note": "Spoken derivation"})
            return {
                "status": "SUCCESS",
                "artifact_type": "formula_sheet",
                "title": f"Formula & Rule Sheet: {session.title}",
                "formulas": formulas or [{"timestamp": "Overview", "expression": "No explicit symbolic equations captured yet.", "note": "Capture formula slides or whiteboards to populate automatically."}],
            }

        # Revision sheet / summary markdown + PDF
        out_path = await pdf_service.generate_pdf(session_id=session_id, pdf_type="teaching_report")
        fname = os.path.basename(out_path)
        url = f"/api/exports/{session_id}/{fname}"
        return {
            "status": "SUCCESS",
            "artifact_type": atype,
            "filename": fname,
            "download_url": url,
            "summary_points": [f"{c.name}: {c.definition}" for c in concepts[:8]] or [s.text[:160] for s in segments[:6]],
        }


artifact_studio_service = ArtifactStudioService()
