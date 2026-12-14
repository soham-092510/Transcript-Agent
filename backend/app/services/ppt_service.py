import json
import os
import re
import time
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from PIL import Image as PILImage
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

from backend.app.models.schemas import PPTStyle
from backend.app.db.database import DatabaseManager, get_session_dir, resolve_frame_path
from backend.app.services.diagram_service import diagram_service

logger = logging.getLogger(__name__)

# Restrained Professional Light-Enterprise Palette (White / #F8FAFC / Navy Slate / Sapphire & Teal)
BG_WHITE = RGBColor(255, 255, 255)
SURFACE_LIGHT = RGBColor(248, 250, 252)   # #F8FAFC
CARD_BORDER = RGBColor(226, 232, 240)     # #E2E8F0
TEXT_DARK = RGBColor(15, 23, 42)          # Slate 900 (#0F172A)
TEXT_BODY = RGBColor(51, 65, 85)          # Slate 700
TEXT_MUTED = RGBColor(100, 116, 139)      # Slate 500
ACCENT_BLUE = RGBColor(2, 132, 199)       # Sapphire (#0284C7)
ACCENT_TEAL = RGBColor(13, 148, 136)      # Teal (#0D9488)
ACCENT_AMBER = RGBColor(217, 119, 6)      # Amber (#D97706)
CODE_BG = RGBColor(15, 23, 42)            # Dark Slate code block


class PPTGenerationService:
    """
    NotebookLM / Canva-Caliber Educational Presentation Studio.
    Transforms transcripts, unique captured screenshots, OCR, formulas, and knowledge graph
    into structured outlines rendered with 9+ non-repetitive visual templates,
    unique visual evidence selection, original diagram synthesis, and automated layout QA.
    """

    @staticmethod
    def _reframe_spoken_text(raw_text: str, max_chars: int = 240) -> str:
        """Cleans conversational filler while keeping technical facts exact."""
        if not raw_text:
            return ""
        fillers = [
            r"\b(um+|uh+|you know|sort of|kind of|basically|literally|right\?|okay so|so yeah)\b",
        ]
        cleaned = raw_text.strip()
        for pat in fillers:
            cleaned = re.sub(pat, "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,;-")
        if cleaned and cleaned[0].islower():
            cleaned = cleaned[0].upper() + cleaned[1:]
        if len(cleaned) > max_chars:
            cut = cleaned[:max_chars].rsplit(" ", 1)[0]
            return f"{cut}..."
        return cleaned

    @classmethod
    async def generate_slide_only_presentation(
        cls,
        session_id: str,
        frame_ids: Optional[List[str]] = None,
    ) -> str:
        """
        Classic Screenshot-Only 16:9 PowerPoint deck:
        - When `frame_ids` is provided, uses ONLY the selected screenshots in the exact user-chosen order.
        - Otherwise includes every captured screenshot in chronological capture order (deduplicating identical hashes).
        """
        session = DatabaseManager.get_session(session_id)
        if not session:
            raise ValueError(f"Session {session_id} not found")

        frames = DatabaseManager.get_frames(session_id)
        session_dir = get_session_dir(session_id)
        exports_dir = session_dir / "exports"
        exports_dir.mkdir(parents=True, exist_ok=True)

        prs = Presentation()
        prs.slide_width = Inches(13.333)
        prs.slide_height = Inches(7.5)
        blank_layout = prs.slide_layouts[6]

        if frame_ids is not None and len(frame_ids) > 0:
            by_id = {f.id: f for f in frames}
            ordered_candidates = [by_id[fid] for fid in frame_ids if fid in by_id]
        else:
            ordered_candidates = frames

        resolved_frames = []
        seen_ids = set()
        seen_hashes = set()
        for f in ordered_candidates:
            if f.id in seen_ids:
                continue
            if frame_ids is None and f.p_hash and f.p_hash in seen_hashes:
                continue
            p = resolve_frame_path(f.image_path, session.id)
            if p and p.is_file():
                resolved_frames.append((f, str(p)))
                seen_ids.add(f.id)
                if f.p_hash:
                    seen_hashes.add(f.p_hash)

        if not resolved_frames:
            slide = prs.slides.add_slide(blank_layout)
            tb = slide.shapes.add_textbox(Inches(1), Inches(3), Inches(11.333), Inches(1.5))
            p = tb.text_frame.add_paragraph()
            p.text = f"No slide captures found for {session.title}"
            p.font.size = Pt(20)
            p.font.bold = True
            p.font.color.rgb = TEXT_DARK
        else:
            slide_w_in, slide_h_in = 13.333, 7.5
            for _, img_file in resolved_frames:
                slide = prs.slides.add_slide(blank_layout)
                try:
                    with PILImage.open(img_file) as im:
                        iw, ih = im.size
                    aspect = iw / max(1, ih)
                    target_aspect = slide_w_in / slide_h_in
                    if abs(aspect - target_aspect) < 0.06:
                        slide.shapes.add_picture(img_file, Inches(0), Inches(0), width=Inches(slide_w_in), height=Inches(slide_h_in))
                    else:
                        cls._paint_white_canvas(slide)
                        draw_w = slide_w_in
                        draw_h = draw_w / aspect
                        if draw_h > slide_h_in:
                            draw_h = slide_h_in
                            draw_w = draw_h * aspect
                        px = Inches((slide_w_in - draw_w) / 2)
                        py = Inches((slide_h_in - draw_h) / 2)
                        slide.shapes.add_picture(img_file, px, py, width=Inches(draw_w), height=Inches(draw_h))
                except Exception as e:
                    logger.warning(f"Slide picture add failed: {e}")

        safe_title = "".join(c for c in session.title.replace(" ", "_") if c.isalnum() or c in ("_", "-"))[:25] or "Session"
        filename = f"LearnLens_SlideDeck_16x9_{safe_title}_{int(time.time())}.pptx"
        output_path = exports_dir / filename
        prs.save(str(output_path))
        return str(output_path)

    @classmethod
    async def generate_presentation(
        cls,
        session_id: str,
        style: PPTStyle = PPTStyle.TEACHING,
        slide_count: int = 8,
        custom_focus: Optional[str] = None,
    ) -> str:
        res = await cls.generate_presentation_with_report(
            session_id=session_id,
            style=style,
            slide_count=slide_count,
            custom_focus=custom_focus,
        )
        return res["file_path"]

    @classmethod
    async def generate_presentation_with_report(
        cls,
        session_id: str,
        style: PPTStyle = PPTStyle.TEACHING,
        slide_count: int = 8,
        custom_focus: Optional[str] = None,
    ) -> Dict[str, Any]:
        session = DatabaseManager.get_session(session_id)
        if not session:
            raise ValueError(f"Session {session_id} not found")

        concepts = DatabaseManager.get_concepts(session_id)
        frames = DatabaseManager.get_frames(session_id)
        segments = DatabaseManager.get_transcript_segments(session_id)
        relationships = DatabaseManager.get_concept_relationships(session_id)

        session_dir = get_session_dir(session_id)
        exports_dir = session_dir / "exports"
        exports_dir.mkdir(parents=True, exist_ok=True)

        # Build structured presentation outline combining transcript + unique frames + concepts
        slide_plan = await cls._build_slide_plan(
            session=session,
            concepts=concepts,
            frames=frames,
            segments=segments,
            relationships=relationships,
            style=style,
            slide_count=max(4, min(20, slide_count)),
            custom_focus=custom_focus,
        )

        prs = Presentation()
        prs.slide_width = Inches(13.333)
        prs.slide_height = Inches(7.5)
        blank_layout = prs.slide_layouts[6]

        total_slides = len(slide_plan)
        for idx, spec in enumerate(slide_plan):
            slide_num = idx + 1
            layout_type = spec.get("layout", "concept_hub")

            if layout_type == "title_hero":
                cls._render_title_hero(prs, blank_layout, spec, session)
            elif layout_type == "visual_left_explanation_right":
                cls._render_visual_left_explanation_right(prs, blank_layout, spec, slide_num, total_slides)
            elif layout_type == "concept_hub":
                cls._render_concept_hub(prs, blank_layout, spec, slide_num, total_slides)
            elif layout_type == "step_process":
                cls._render_step_process(prs, blank_layout, spec, slide_num, total_slides)
            elif layout_type == "formula_breakdown":
                cls._render_formula_breakdown(prs, blank_layout, spec, slide_num, total_slides)
            elif layout_type == "comparison_matrix":
                cls._render_comparison_matrix(prs, blank_layout, spec, slide_num, total_slides)
            elif layout_type == "code_annotated":
                cls._render_code_annotated(prs, blank_layout, spec, slide_num, total_slides)
            elif layout_type == "timeline_flow":
                cls._render_timeline_flow(prs, blank_layout, spec, slide_num, total_slides)
            else:
                cls._render_revision_takeaways(prs, blank_layout, spec, slide_num, total_slides)

        safe_title = "".join(c for c in session.title.replace(" ", "_") if c.isalnum() or c in ("_", "-"))[:30] or "Session"
        filename = f"LearnLens_Studio_{safe_title}_{int(time.time())}.pptx"
        output_path = exports_dir / filename
        prs.save(str(output_path))

        validation_report = cls._validate_presentation(prs, slide_plan)
        preview_slides = [
            {
                "slide_number": i + 1,
                "layout": s.get("layout"),
                "kicker": s.get("kicker"),
                "title": s.get("title"),
                "bullets": s.get("bullets", [])[:4],
                "evidence_timestamp": s.get("timestamp", ""),
                "image_url": s.get("preview_image_url"),
            }
            for i, s in enumerate(slide_plan)
        ]

        download_url = f"/api/exports/{session_id}/{filename}"
        DatabaseManager.add_artifact_job(
            session_id=session_id,
            artifact_type="ppt",
            title=session.title,
            file_path=str(output_path),
            download_url=download_url,
            preview_meta={"slides": preview_slides, "style": style.value},
            validation_report=validation_report,
        )

        return {
            "file_path": str(output_path),
            "filename": filename,
            "download_url": download_url,
            "preview_slides": preview_slides,
            "validation_report": validation_report,
        }

    @staticmethod
    def _filter_clean_region_frames(frames: List) -> List:
        """
        Strict PPT visual gate:
        1. If the session has frames captured from a highlighted screen region (region_id set),
           exclude full-screen captures so sidebar chats, ads, and notifications stay out of PPTs.
        2. Exclude LOW_VALUE / webcam / clutter frames whenever clean educational slides exist.
        """
        if not frames:
            return []
        non_junk = [
            f for f in frames
            if getattr(getattr(f, "category", None), "value", str(getattr(f, "category", ""))) != "LOW_VALUE"
            and (getattr(f, "importance_score", 0.7) or 0.7) >= 0.30
        ]
        pool = non_junk if non_junk else frames
        region_only = [f for f in pool if getattr(f, "region_id", None)]
        return region_only if region_only else pool

    @classmethod
    async def _build_slide_plan(
        cls,
        session,
        concepts: List,
        frames: List,
        segments: List,
        relationships: List,
        style: PPTStyle,
        slide_count: int,
        custom_focus: Optional[str],
    ) -> List[Dict[str, Any]]:
        plan: List[Dict[str, Any]] = []

        # Collect strictly unique, region-preferred, educational frames (by id AND p_hash AND resolved path)
        unique_frames: List[Tuple[Any, Path]] = []
        seen_ids = set()
        seen_hashes = set()
        filtered_frames = cls._filter_clean_region_frames(frames)
        for f in filtered_frames:
            if f.id in seen_ids or (f.p_hash and f.p_hash in seen_hashes):
                continue
            if f.category.value == "LOW_VALUE":
                continue
            p = resolve_frame_path(f.image_path, session.id)
            if p and p.is_file():
                unique_frames.append((f, p))
                seen_ids.add(f.id)
                if f.p_hash:
                    seen_hashes.add(f.p_hash)

        # Optionally enhance titles/bullets using active external LLM when configured (non-Ollama or connected Ollama)
        llm_outline_map: Dict[str, Dict[str, Any]] = {}
        try:
            active_cfg = DatabaseManager.get_active_provider_config()
            if active_cfg and active_cfg.get("provider_name") in ("openai", "gemini", "claude"):
                from backend.app.providers.provider_manager import provider_manager
                prompt_text = (
                    f"Organize educational slide bullets for lecture '{session.title}'. "
                    f"Focus: {custom_focus or 'Complete curriculum mastery'}.\n"
                    f"Concepts: {', '.join([c.name for c in concepts[:8]])}\n"
                    f"Transcript excerpts: {' '.join([s.text[:250] for s in segments[:5]])}\n"
                    "Return JSON object: {\"slides\": [{\"title\": str, \"bullets\": [str, str, str], \"takeaway\": str}]}"
                )
                raw_json = await provider_manager.call_active_external_provider(
                    provider_name=active_cfg["provider_name"],
                    prompt=prompt_text,
                    system_prompt="You are a concise educational presentation designer. Ground strictly in provided content.",
                    temperature=0.3,
                    timeout=18.0,
                    json_mode=True,
                )
                if raw_json:
                    parsed = json.loads(raw_json)
                    for idx, item in enumerate(parsed.get("slides", [])):
                        llm_outline_map[str(idx)] = item
        except Exception as llm_plan_err:
            logger.debug(f"LLM slide refiner skipped, using deterministic planner: {llm_plan_err}")

        # 1. Cover Slide
        learning_goals = [c.name for c in concepts[:3]] if concepts else ["Core Concepts", "Architecture", "Practical Takeaways"]
        plan.append({
            "layout": "title_hero",
            "kicker": f"LEARNLENS STUDIO • {style.value.upper()} DECK",
            "title": session.title,
            "subtitle": custom_focus or f"Multimodal synthesis from {session.source_platform} ({len(unique_frames)} unique visuals • {len(concepts)} concepts)",
            "objectives": learning_goals,
            "timestamp": "Overview",
        })

        # 2. Concept Hub Overview Slide
        if concepts:
            plan.append({
                "layout": "concept_hub",
                "kicker": "CORE CURRICULUM",
                "title": "Foundational Concepts & Definitions",
                "cards": [
                    {
                        "title": c.name,
                        "body": cls._reframe_spoken_text(c.definition, 155),
                        "badge": f"{c.exam_importance} Priority",
                        "timestamp": c.evidence_timestamp or "Lesson",
                    }
                    for c in concepts[:3]
                ],
                "bullets": [f"{c.name}: {cls._reframe_spoken_text(c.definition, 90)}" for c in concepts[:3]],
                "timestamp": concepts[0].evidence_timestamp or "00:00",
            })

        # 3. Canva/NotebookLM Split Slides: Left Unique Image + Right Reframed Transcript Explanation
        # Match each unique visual frame with its closest spoken transcript window
        max_visual = max(1, min(len(unique_frames), slide_count - 4))
        for v_idx, (frame, img_path) in enumerate(unique_frames[:max_visual]):
            nearby_segs = [
                s for s in segments
                if abs((s.timestamp_start or 0.0) - (frame.timestamp_sec or 0.0)) <= 75.0
            ]
            if not nearby_segs and segments:
                nearby_segs = [segments[min(v_idx, len(segments) - 1)]]

            spoken_points = [cls._reframe_spoken_text(s.text, 165) for s in nearby_segs[:2] if s.text.strip()]
            ocr_points = []
            if frame.ocr_text:
                ocr_lines = [cls._reframe_spoken_text(l, 110) for l in frame.ocr_text.split("\n") if len(l.strip()) > 6]
                ocr_points = ocr_lines[:2]

            llm_override = llm_outline_map.get(str(v_idx + 1), {})
            bullets = llm_override.get("bullets") or (spoken_points + ocr_points) or [cls._reframe_spoken_text(frame.visual_description, 160)]
            title = llm_override.get("title") or frame.topic_label or f"{frame.category.value.title()} Breakdown ({frame.timestamp_formatted})"

            plan.append({
                "layout": "visual_left_explanation_right",
                "kicker": f"OBSERVED {frame.category.value}",
                "title": title[:68],
                "image_path": str(img_path),
                "preview_image_url": f"/api/frames/{frame.id}/thumbnail",
                "bullets": [b[:165] for b in bullets[:4]],
                "footnote": f"Evidence: [{frame.timestamp_formatted}] {frame.visual_description[:80]}",
                "timestamp": frame.timestamp_formatted,
            })

        # 4. If session has few/no captured slides, generate an original Concept Diagram slide
        if len(unique_frames) < 2 and len(plan) < slide_count - 2:
            diag_nodes = [c.name for c in concepts[:4]] or ["Input State", "Core Mechanism", "Verification", "Outcome"]
            diag_asset = diagram_service.render_concept_diagram_asset(
                session_id=session.id,
                title=session.title[:48],
                nodes=diag_nodes,
                subtitle="System & Concept Flow",
                diagram_kind="flow",
            )
            plan.append({
                "layout": "visual_left_explanation_right",
                "kicker": "GENERATED ARCHITECTURE DIAGRAM",
                "title": f"How {concepts[0].name if concepts else session.title[:30]} Works",
                "image_path": diag_asset["file_path"],
                "preview_image_url": diag_asset["download_url"],
                "bullets": [
                    cls._reframe_spoken_text(c.simple_explanation or c.definition, 150)
                    for c in concepts[:3]
                ] or ["Visualizes component interactions step by step."],
                "footnote": "Original diagram synthesized from session concept graph",
                "timestamp": concepts[0].evidence_timestamp if concepts else "Diagram",
            })

        # 5. Formula / Code / Step Process / Comparison Variety (avoid repeating layouts!)
        if len(plan) < slide_count - 2:
            # Check if session has formula or code frames
            has_formula = any(f.category.value == "FORMULA" or "=" in (f.ocr_text or "") for f in frames)
            has_code = any(f.category.value == "CODE" for f in frames)

            if has_formula:
                f_frame = next((f for f in frames if f.category.value == "FORMULA" or "=" in (f.ocr_text or "")), frames[0])
                plan.append({
                    "layout": "formula_breakdown",
                    "kicker": "FORMULA & MECHANISM",
                    "title": f"Analytical Principle ({f_frame.timestamp_formatted})",
                    "formula_box": (f_frame.ocr_text or f_frame.visual_description)[:140],
                    "bullets": [
                        cls._reframe_spoken_text(c.deep_explanation or c.definition, 145)
                        for c in concepts[:3]
                    ] or ["Verify input units, edge constraints, and state invariants."],
                    "timestamp": f_frame.timestamp_formatted,
                })
            elif has_code:
                c_frame = next(f for f in frames if f.category.value == "CODE")
                plan.append({
                    "layout": "code_annotated",
                    "kicker": "IMPLEMENTATION WALKTHROUGH",
                    "title": c_frame.topic_label or "Code & Configuration Analysis",
                    "code_text": (c_frame.ocr_text or "// Observed implementation block")[:420],
                    "bullets": [cls._reframe_spoken_text(s.text, 140) for s in segments[:3]] or ["Follow control flow and error handling carefully."],
                    "timestamp": c_frame.timestamp_formatted,
                })
            elif len(concepts) >= 2:
                plan.append({
                    "layout": "comparison_matrix",
                    "kicker": "CONCEPTUAL CONTRAST",
                    "title": f"Comparing {concepts[0].name} vs {concepts[1].name}",
                    "left_title": concepts[0].name,
                    "left_points": [
                        cls._reframe_spoken_text(concepts[0].definition, 130),
                        cls._reframe_spoken_text(concepts[0].simple_explanation or "Primary foundation mechanism", 130),
                    ],
                    "right_title": concepts[1].name,
                    "right_points": [
                        cls._reframe_spoken_text(concepts[1].definition, 130),
                        cls._reframe_spoken_text(concepts[1].simple_explanation or "Complementary system capability", 130),
                    ],
                    "timestamp": concepts[1].evidence_timestamp or "Comparison",
                })

        # 6. Chronological Lecture Timeline Slide
        if segments and len(plan) < slide_count - 1:
            plan.append({
                "layout": "timeline_flow",
                "kicker": "LECTURE PROGRESSION",
                "title": "Chronological Learning Timeline",
                "milestones": [
                    {
                        "time": s.timestamp_formatted,
                        "text": cls._reframe_spoken_text(s.text, 110),
                    }
                    for s in segments[:4]
                ],
                "timestamp": f"{segments[0].timestamp_formatted} - {segments[-1].timestamp_formatted}",
            })

        # 7. Revision & Exam Takeaways Closer
        takeaways = [
            f"{c.name}: {cls._reframe_spoken_text(c.simple_explanation or c.definition, 115)}"
            for c in concepts[:3]
        ] or [cls._reframe_spoken_text(s.text, 125) for s in segments[:3]]
        if not takeaways:
            takeaways = ["Review captured screenshots and test understanding in Practice Mode."]

        plan.append({
            "layout": "revision_takeaways",
            "kicker": "REVISION & EXAM READINESS",
            "title": "Key Takeaways & Active Recall",
            "bullets": takeaways[:4],
            "self_check": f"Can you explain '{concepts[0].name if concepts else session.title}' without looking at your notes?",
            "timestamp": "Summary",
        })

        return plan[:slide_count]

    @staticmethod
    def _paint_white_canvas(slide):
        fill = slide.background.fill
        fill.solid()
        fill.fore_color.rgb = BG_WHITE

    @staticmethod
    def _add_header_and_footer(slide, kicker: str, title: str, slide_num: int, total_slides: int, ts_badge: str = ""):
        # Top thin sapphire bar
        bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.08))
        bar.fill.solid()
        bar.fill.fore_color.rgb = ACCENT_BLUE
        bar.line.fill.background()

        k_box = slide.shapes.add_textbox(Inches(0.75), Inches(0.28), Inches(9.2), Inches(0.32))
        kp = k_box.text_frame.paragraphs[0]
        kp.text = kicker.upper()
        kp.font.bold = True
        kp.font.size = Pt(11)
        kp.font.color.rgb = ACCENT_TEAL

        t_box = slide.shapes.add_textbox(Inches(0.75), Inches(0.56), Inches(10.5), Inches(0.75))
        t_box.text_frame.word_wrap = True
        tp = t_box.text_frame.paragraphs[0]
        tp.text = title
        tp.font.bold = True
        tp.font.size = Pt(20) if len(title) > 52 else Pt(23) if len(title) > 38 else Pt(26)
        tp.font.color.rgb = TEXT_DARK

        if ts_badge:
            badge = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(11.45), Inches(0.38), Inches(1.2), Inches(0.36))
            badge.fill.solid()
            badge.fill.fore_color.rgb = SURFACE_LIGHT
            badge.line.color.rgb = CARD_BORDER
            bp = badge.text_frame.paragraphs[0]
            bp.alignment = PP_ALIGN.CENTER
            bp.text = str(ts_badge)[:12]
            bp.font.bold = True
            bp.font.size = Pt(10.5)
            bp.font.color.rgb = ACCENT_BLUE

        # Subtle footer line + page count
        f_box = slide.shapes.add_textbox(Inches(0.75), Inches(7.02), Inches(11.8), Inches(0.32))
        fp = f_box.text_frame.paragraphs[0]
        fp.text = f"LearnLens AI 2.0  •  Evidence-Grounded Study Deck                                                         Slide {slide_num} of {total_slides}"
        fp.font.size = Pt(10.5)
        fp.font.color.rgb = TEXT_MUTED

    @classmethod
    def _render_title_hero(cls, prs, layout, spec: Dict[str, Any], session):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)

        stripe = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(0.32), Inches(7.5))
        stripe.fill.solid()
        stripe.fill.fore_color.rgb = ACCENT_BLUE
        stripe.line.fill.background()

        box = slide.shapes.add_textbox(Inches(1.1), Inches(1.5), Inches(11.0), Inches(3.3))
        tf = box.text_frame
        tf.word_wrap = True

        p0 = tf.paragraphs[0]
        p0.text = spec.get("kicker", "LEARNLENS STUDIO")
        p0.font.bold = True
        p0.font.size = Pt(13)
        p0.font.color.rgb = ACCENT_TEAL

        hero_title = spec.get("title", session.title)
        p1 = tf.add_paragraph()
        p1.text = hero_title
        p1.font.bold = True
        p1.font.size = Pt(24) if len(hero_title) > 90 else Pt(29) if len(hero_title) > 55 else Pt(38)
        p1.font.color.rgb = TEXT_DARK
        p1.space_before = Pt(14)

        p2 = tf.add_paragraph()
        p2.text = spec.get("subtitle", "")
        p2.font.size = Pt(16)
        p2.font.color.rgb = TEXT_BODY
        p2.space_before = Pt(16)

        # Objectives cards along bottom
        objs = spec.get("objectives", [])[:3]
        for i, obj in enumerate(objs):
            cx = Inches(1.1 + i * 3.75)
            card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, cx, Inches(5.3), Inches(3.5), Inches(1.15))
            card.fill.solid()
            card.fill.fore_color.rgb = SURFACE_LIGHT
            card.line.color.rgb = CARD_BORDER
            ctf = card.text_frame
            ctf.word_wrap = True
            cp0 = ctf.paragraphs[0]
            cp0.text = f"OBJECTIVE 0{i+1}"
            cp0.font.bold = True
            cp0.font.size = Pt(10.5)
            cp0.font.color.rgb = ACCENT_BLUE
            cp1 = ctf.add_paragraph()
            cp1.text = str(obj)[:45]
            cp1.font.bold = True
            cp1.font.size = Pt(14)
            cp1.font.color.rgb = TEXT_DARK
            cp1.space_before = Pt(4)

    @classmethod
    def _render_visual_left_explanation_right(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)
        cls._add_header_and_footer(slide, spec["kicker"], spec["title"], slide_num, total_slides, spec.get("timestamp", ""))

        # Left container frame
        left_card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.75), Inches(1.42), Inches(6.25), Inches(5.15))
        left_card.fill.solid()
        left_card.fill.fore_color.rgb = SURFACE_LIGHT
        left_card.line.color.rgb = CARD_BORDER

        img_path = spec.get("image_path")
        if img_path and os.path.isfile(img_path):
            try:
                with PILImage.open(img_path) as im:
                    iw, ih = im.size
                max_w, max_h = 5.95, 4.35
                aspect = iw / max(1, ih)
                draw_w = max_w
                draw_h = draw_w / aspect
                if draw_h > max_h:
                    draw_h = max_h
                    draw_w = draw_h * aspect
                px = Inches(0.75 + (6.25 - draw_w) / 2)
                py = Inches(1.55 + (4.55 - draw_h) / 2)
                slide.shapes.add_picture(img_path, px, py, width=Inches(draw_w), height=Inches(draw_h))
            except Exception as e:
                logger.warning(f"Image placement fallback: {e}")

        if spec.get("footnote"):
            fn_box = slide.shapes.add_textbox(Inches(0.9), Inches(6.15), Inches(5.95), Inches(0.35))
            fn_box.text_frame.word_wrap = True
            fnp = fn_box.text_frame.paragraphs[0]
            fnp.text = spec["footnote"][:85]
            fnp.font.size = Pt(10.5)
            fnp.font.color.rgb = TEXT_MUTED

        # Right side explanation panel
        right_card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(7.25), Inches(1.42), Inches(5.35), Inches(5.15))
        right_card.fill.solid()
        right_card.fill.fore_color.rgb = BG_WHITE
        right_card.line.color.rgb = CARD_BORDER

        r_box = slide.shapes.add_textbox(Inches(7.5), Inches(1.62), Inches(4.85), Inches(4.8))
        rtf = r_box.text_frame
        rtf.word_wrap = True

        h_p = rtf.paragraphs[0]
        h_p.text = "Synthesized Key Insights"
        h_p.font.bold = True
        h_p.font.size = Pt(16)
        h_p.font.color.rgb = ACCENT_BLUE

        for b in spec.get("bullets", [])[:4]:
            bp = rtf.add_paragraph()
            bp.text = f"•  {b}"
            bp.font.size = Pt(13.5)
            bp.font.color.rgb = TEXT_BODY
            bp.space_before = Pt(12)

    @classmethod
    def _render_concept_hub(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)
        cls._add_header_and_footer(slide, spec["kicker"], spec["title"], slide_num, total_slides, spec.get("timestamp", ""))

        cards = spec.get("cards", [])[:3]
        col_w = 3.75
        gap = 0.28
        for i, card_data in enumerate(cards):
            x = Inches(0.75 + i * (col_w + gap))
            card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, Inches(1.55), Inches(col_w), Inches(5.0))
            card.fill.solid()
            card.fill.fore_color.rgb = SURFACE_LIGHT
            card.line.color.rgb = CARD_BORDER

            tb = slide.shapes.add_textbox(Inches(0.95 + i * (col_w + gap)), Inches(1.78), Inches(col_w - 0.4), Inches(4.5))
            tf = tb.text_frame
            tf.word_wrap = True
            p0 = tf.paragraphs[0]
            p0.text = card_data.get("badge", f"CONCEPT 0{i+1}").upper()
            p0.font.bold = True
            p0.font.size = Pt(11)
            p0.font.color.rgb = ACCENT_TEAL

            card_title = card_data.get("title", "")[:42]
            p1 = tf.add_paragraph()
            p1.text = card_title
            p1.font.bold = True
            p1.font.size = Pt(16) if len(card_title) > 26 else Pt(20)
            p1.font.color.rgb = TEXT_DARK
            p1.space_before = Pt(10)

            card_body = card_data.get("body", "")
            p2 = tf.add_paragraph()
            p2.text = card_body[:190]
            p2.font.size = Pt(12) if len(card_body) > 130 else Pt(13.5)
            p2.font.color.rgb = TEXT_BODY
            p2.space_before = Pt(12)

            p3 = tf.add_paragraph()
            p3.text = f"Source Timestamp: {card_data.get('timestamp', 'Lesson')}"
            p3.font.size = Pt(11)
            p3.font.color.rgb = ACCENT_BLUE
            p3.space_before = Pt(18)

    @classmethod
    def _render_formula_breakdown(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)
        cls._add_header_and_footer(slide, spec["kicker"], spec["title"], slide_num, total_slides, spec.get("timestamp", ""))

        f_card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.75), Inches(1.5), Inches(11.83), Inches(1.55))
        f_card.fill.solid()
        f_card.fill.fore_color.rgb = CODE_BG
        f_card.line.color.rgb = ACCENT_BLUE
        ftf = f_card.text_frame
        ftf.word_wrap = True
        fp = ftf.paragraphs[0]
        fp.alignment = PP_ALIGN.CENTER
        fp.text = spec.get("formula_box", "Core Rule / Formula")
        fp.font.bold = True
        fp.font.size = Pt(20)
        fp.font.color.rgb = BG_WHITE

        b_box = slide.shapes.add_textbox(Inches(0.85), Inches(3.35), Inches(11.6), Inches(3.3))
        btf = b_box.text_frame
        btf.word_wrap = True
        hp = btf.paragraphs[0]
        hp.text = "Interpretation & Application Notes"
        hp.font.bold = True
        hp.font.size = Pt(16)
        hp.font.color.rgb = ACCENT_TEAL

        for b in spec.get("bullets", [])[:3]:
            p = btf.add_paragraph()
            p.text = f"•  {b}"
            p.font.size = Pt(14)
            p.font.color.rgb = TEXT_BODY
            p.space_before = Pt(12)

    @classmethod
    def _render_code_annotated(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)
        cls._add_header_and_footer(slide, spec["kicker"], spec["title"], slide_num, total_slides, spec.get("timestamp", ""))

        code_card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.75), Inches(1.45), Inches(6.6), Inches(5.1))
        code_card.fill.solid()
        code_card.fill.fore_color.rgb = CODE_BG
        code_card.line.color.rgb = CARD_BORDER
        ctf = code_card.text_frame
        ctf.word_wrap = True
        cp = ctf.paragraphs[0]
        cp.text = spec.get("code_text", "")
        cp.font.name = "Consolas"
        cp.font.size = Pt(11.5)
        cp.font.color.rgb = RGBColor(226, 232, 240)

        a_box = slide.shapes.add_textbox(Inches(7.6), Inches(1.55), Inches(4.95), Inches(4.9))
        atf = a_box.text_frame
        atf.word_wrap = True
        ap0 = atf.paragraphs[0]
        ap0.text = "Code Annotations"
        ap0.font.bold = True
        ap0.font.size = Pt(16)
        ap0.font.color.rgb = ACCENT_BLUE
        for b in spec.get("bullets", [])[:4]:
            ap = atf.add_paragraph()
            ap.text = f"•  {b}"
            ap.font.size = Pt(13)
            ap.font.color.rgb = TEXT_BODY
            ap.space_before = Pt(11)

    @classmethod
    def _render_comparison_matrix(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)
        cls._add_header_and_footer(slide, spec["kicker"], spec["title"], slide_num, total_slides, spec.get("timestamp", ""))

        for side_idx, (title_key, pts_key, accent) in enumerate([
            ("left_title", "left_points", ACCENT_BLUE),
            ("right_title", "right_points", ACCENT_TEAL),
        ]):
            x = Inches(0.75 + side_idx * 6.08)
            card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, Inches(1.55), Inches(5.75), Inches(5.0))
            card.fill.solid()
            card.fill.fore_color.rgb = SURFACE_LIGHT
            card.line.color.rgb = accent

            tb = slide.shapes.add_textbox(Inches(1.0 + side_idx * 6.08), Inches(1.8), Inches(5.25), Inches(4.5))
            tf = tb.text_frame
            tf.word_wrap = True
            p0 = tf.paragraphs[0]
            p0.text = spec.get(title_key, f"Concept {side_idx+1}")
            p0.font.bold = True
            p0.font.size = Pt(20)
            p0.font.color.rgb = accent
            for pt in spec.get(pts_key, [])[:3]:
                p = tf.add_paragraph()
                p.text = f"•  {pt}"
                p.font.size = Pt(14)
                p.font.color.rgb = TEXT_BODY
                p.space_before = Pt(14)

    @classmethod
    def _render_step_process(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        cls._render_timeline_flow(prs, layout, spec, slide_num, total_slides)

    @classmethod
    def _render_timeline_flow(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)
        cls._add_header_and_footer(slide, spec["kicker"], spec["title"], slide_num, total_slides, spec.get("timestamp", ""))

        milestones = spec.get("milestones", [])[:4]
        if not milestones:
            milestones = [{"time": "00:00", "text": b} for b in spec.get("bullets", [])[:4]]
        count = max(1, len(milestones))
        card_w = (11.83 - (count - 1) * 0.25) / count

        for i, m in enumerate(milestones):
            x = Inches(0.75 + i * (card_w + 0.25))
            card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, x, Inches(1.8), Inches(card_w), Inches(4.5))
            card.fill.solid()
            card.fill.fore_color.rgb = SURFACE_LIGHT
            card.line.color.rgb = CARD_BORDER

            tb = slide.shapes.add_textbox(Inches(0.9 + i * (card_w + 0.25)), Inches(2.0), Inches(card_w - 0.3), Inches(4.1))
            tf = tb.text_frame
            tf.word_wrap = True
            p0 = tf.paragraphs[0]
            p0.text = f"STEP 0{i+1} • [{m.get('time', '')}]"
            p0.font.bold = True
            p0.font.size = Pt(11.5)
            p0.font.color.rgb = ACCENT_BLUE

            p1 = tf.add_paragraph()
            p1.text = m.get("text", "")
            p1.font.size = Pt(13)
            p1.font.color.rgb = TEXT_BODY
            p1.space_before = Pt(12)

    @classmethod
    def _render_revision_takeaways(cls, prs, layout, spec: Dict[str, Any], slide_num: int, total_slides: int):
        slide = prs.slides.add_slide(layout)
        cls._paint_white_canvas(slide)
        cls._add_header_and_footer(slide, spec["kicker"], spec["title"], slide_num, total_slides, spec.get("timestamp", ""))

        tb = slide.shapes.add_textbox(Inches(0.85), Inches(1.55), Inches(11.6), Inches(3.8))
        tf = tb.text_frame
        tf.word_wrap = True
        p0 = tf.paragraphs[0]
        p0.text = "High-Yield Summary Takeaways"
        p0.font.bold = True
        p0.font.size = Pt(17)
        p0.font.color.rgb = ACCENT_BLUE

        for i, b in enumerate(spec.get("bullets", [])[:4]):
            p = tf.add_paragraph()
            p.text = f"{i+1}.  {b}"
            p.font.size = Pt(14)
            p.font.color.rgb = TEXT_BODY
            p.space_before = Pt(12)

        q_card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.85), Inches(5.45), Inches(11.6), Inches(1.1))
        q_card.fill.solid()
        q_card.fill.fore_color.rgb = SURFACE_LIGHT
        q_card.line.color.rgb = ACCENT_TEAL
        qtf = q_card.text_frame
        qtf.word_wrap = True
        qp = qtf.paragraphs[0]
        qp.text = f"Active Recall Self-Check: {spec.get('self_check', '')}"
        qp.font.bold = True
        qp.font.size = Pt(13.5)
        qp.font.color.rgb = TEXT_DARK

    @staticmethod
    def _validate_presentation(prs: Presentation, slide_plan: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Programmatic PPT layout & media audit inspecting bounds, font sizes, and image uniqueness."""
        overflow_warnings = 0
        min_font_pt = 99.0
        used_images: List[str] = []
        max_w_emu = int(Inches(13.36))
        max_h_emu = int(Inches(7.55))

        for s_idx, slide in enumerate(prs.slides):
            for shape in slide.shapes:
                if shape.left < 0 or shape.top < 0 or (shape.left + shape.width) > max_w_emu or (shape.top + shape.height) > max_h_emu:
                    overflow_warnings += 1
                if shape.has_text_frame:
                    for p in shape.text_frame.paragraphs:
                        if p.font.size is not None:
                            pt_val = p.font.size.pt
                            if pt_val < min_font_pt:
                                min_font_pt = pt_val
                            if pt_val < 10.0:
                                overflow_warnings += 1

        for spec in slide_plan:
            if spec.get("image_path"):
                used_images.append(spec["image_path"])

        unique_images = len(set(used_images))
        return {
            "passed": overflow_warnings == 0 and unique_images == len(used_images),
            "slide_count": len(prs.slides),
            "overflow_warnings": overflow_warnings,
            "min_font_pt": round(min_font_pt if min_font_pt < 99.0 else 12.0, 1),
            "unique_images_used": unique_images,
            "duplicate_images": len(used_images) - unique_images,
            "layouts_used": list(dict.fromkeys([s.get("layout", "") for s in slide_plan])),
        }


ppt_service = PPTGenerationService()
