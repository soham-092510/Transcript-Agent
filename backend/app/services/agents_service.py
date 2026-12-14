import logging
import re
import time
from typing import Any, Dict, List, Optional

from backend.app.db.database import DatabaseManager
from backend.app.models.schemas import TeacherMode
from backend.app.services.knowledge_service import knowledge_service
from backend.app.services.rag_service import rag_service

logger = logging.getLogger(__name__)


class LearningContextAgent:
    """Maintains structured live learning context for the active session."""

    @staticmethod
    def build_context_state(
        session_id: str,
        current_timestamp_sec: Optional[float] = None,
        active_frame_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        session = DatabaseManager.get_session(session_id)
        frames = DatabaseManager.get_frames(session_id)
        segments = DatabaseManager.get_transcript_segments(session_id)
        concepts = DatabaseManager.get_concepts(session_id)
        regions = DatabaseManager.get_capture_regions(session_id)

        active_frame = None
        if active_frame_id:
            active_frame = next((f for f in frames if f.id == active_frame_id), None)
        if not active_frame and frames:
            active_frame = frames[-1]

        latest_seg = segments[-1] if segments else None
        current_topic = (
            (active_frame.topic_label if active_frame and active_frame.topic_label else None)
            or (concepts[-1].name if concepts else None)
            or (session.title if session else "Active Learning Session")
        )

        return {
            "session_id": session_id,
            "session_title": session.title if session else "Session",
            "current_topic": current_topic,
            "active_frame": active_frame,
            "latest_transcript": latest_seg,
            "concept_count": len(concepts),
            "frame_count": len(frames),
            "segment_count": len(segments),
            "active_regions": [r for r in regions if r.is_active and not r.is_paused],
            "current_timestamp_sec": current_timestamp_sec if current_timestamp_sec is not None else (
                active_frame.timestamp_sec if active_frame else (latest_seg.timestamp_end if latest_seg else 0.0)
            ),
        }


class LectureIntelligenceAgent:
    """Analyzes transcript stream for definitions, formulas, topic shifts, and timeline structure."""

    @staticmethod
    def analyze_recent_lecture(session_id: str, time_window_minutes: Optional[int] = None) -> Dict[str, Any]:
        segments = DatabaseManager.get_transcript_segments(session_id)
        if not segments:
            return {"summary": "No spoken lecture transcript captured yet.", "segments": [], "key_sentences": []}

        if time_window_minutes:
            max_ts = max((s.timestamp_end or 0.0) for s in segments)
            cutoff = max(0.0, max_ts - time_window_minutes * 60.0)
            scoped = [s for s in segments if (s.timestamp_end or 0.0) >= cutoff]
        else:
            scoped = segments[-6:]

        key_sentences: List[str] = []
        for seg in scoped:
            sents = [x.strip() for x in re.split(r"(?<=[.!?])\s+", seg.text) if len(x.strip()) > 18]
            key_sentences.extend(sents[:3])

        timeline = knowledge_service.build_multimodal_timeline(session_id)
        return {
            "segment_count": len(scoped),
            "segments": scoped,
            "key_sentences": key_sentences[:8],
            "timeline_tail": timeline[-6:],
        }


class VisualIntelligenceAgent:
    """Inspects captured screens / regions and connects visual slides to spoken context."""

    @staticmethod
    def inspect_active_visual(session_id: str, active_frame_id: Optional[str] = None) -> Dict[str, Any]:
        frames = DatabaseManager.get_frames(session_id)
        if not frames:
            return {"has_frame": False, "frame": None, "summary": "No slide screenshot has been captured yet."}

        target = next((f for f in frames if f.id == active_frame_id), None) if active_frame_id else None
        if not target:
            # Prefer non-LOW_VALUE most recent slide
            edu_frames = [f for f in frames if f.category.value != "LOW_VALUE"]
            target = edu_frames[-1] if edu_frames else frames[-1]

        return {
            "has_frame": True,
            "frame": target,
            "category": target.category.value,
            "timestamp": target.timestamp_formatted,
            "ocr_text": target.ocr_text,
            "visual_description": target.visual_description,
            "region_id": target.region_id,
        }


class LearningStrategyAgent:
    """Detects knowledge gaps from quiz outcomes and interactions (never time-spent guesses)."""

    @staticmethod
    def evaluate_gaps(session_id: str) -> Dict[str, Any]:
        profile = DatabaseManager.get_learner_profile(session_id)
        concepts = DatabaseManager.get_concepts(session_id)
        quizzes = DatabaseManager.get_quiz_questions(session_id)

        missed_concepts = []
        answered = 0
        correct = 0
        for q in quizzes:
            if q.user_answer_index is not None:
                answered += 1
                if q.user_answer_index == q.correct_option_index:
                    correct += 1
                elif q.concept_tested and q.concept_tested not in missed_concepts:
                    missed_concepts.append(q.concept_tested)

        untested = [
            c.name for c in concepts
            if c.name not in profile.concepts_grasped and c.name not in missed_concepts
        ][:5]

        weak_areas = list(dict.fromkeys(list(profile.weak_areas) + missed_concepts))
        recommendations: List[str] = []
        if weak_areas:
            recommendations.append(f"Review missed quiz concepts: {', '.join(weak_areas[:3])}")
        if untested:
            recommendations.append(f"Run Active Recall or Quiz on untested concepts: {', '.join(untested[:3])}")
        if not recommendations and concepts:
            recommendations.append(f"Practice teaching back '{concepts[0].name}' in your own words.")

        return {
            "questions_answered": answered,
            "accuracy_pct": round((correct / answered) * 100, 1) if answered else round(profile.practice_accuracy * 100, 1),
            "weak_areas": weak_areas,
            "untested_concepts": untested,
            "grasped_concepts": profile.concepts_grasped,
            "recommendations": recommendations,
        }


class PersonalTutorAgent:
    """Delivers grounded explanations with explicit source provenance."""

    @staticmethod
    async def answer(
        session_id: str,
        query: str,
        mode: TeacherMode = TeacherMode.SIMPLE,
        current_timestamp_sec: Optional[float] = None,
        active_frame_id: Optional[str] = None,
        time_window_minutes: Optional[int] = None,
    ):
        from backend.app.services.teacher_service import teacher_service
        return await teacher_service.teach(
            session_id=session_id,
            user_message=query,
            mode=mode,
            current_timestamp_sec=current_timestamp_sec,
            active_frame_id=active_frame_id,
            time_window_minutes=time_window_minutes,
        )


class ArtifactGenerationAgent:
    """Creates structured presentations, diagrams, revision sheets, flashcards, and quizzes."""

    @staticmethod
    async def generate_ppt(session_id: str, style: str = "teaching", slide_count: int = 8, custom_focus: Optional[str] = None) -> Dict[str, Any]:
        from backend.app.services.ppt_service import ppt_service
        from backend.app.models.schemas import PPTStyle
        import os

        try:
            ppt_style = PPTStyle(style)
        except Exception:
            ppt_style = PPTStyle.TEACHING

        out = await ppt_service.generate_presentation(
            session_id=session_id,
            style=ppt_style,
            slide_count=slide_count,
            custom_focus=custom_focus,
        )
        fname = os.path.basename(out)
        url = f"/api/exports/{session_id}/{fname}"
        return {"filename": fname, "download_url": url, "file_path": out}

    @staticmethod
    async def generate_revision_notes(session_id: str, time_window_minutes: Optional[int] = None) -> Dict[str, Any]:
        from backend.app.services.pdf_service import pdf_service
        import os

        out = await pdf_service.generate_pdf(session_id=session_id, pdf_type="teaching_report")
        fname = os.path.basename(out)
        return {"filename": fname, "download_url": f"/api/exports/{session_id}/{fname}", "file_path": out}


class OrchestratorAgent:
    """
    Coordinates all specialized LearnLens 2.0 agents:
    - Deduplicates overlapping tasks
    - Executes deterministic Python logic first and reserves LLM calls for reasoning
    - Resolves natural voice/text intents ("Explain the current slide", "Quiz me", "Mark important", etc.)
    - Persists audit logs to agent_tasks table
    """

    def __init__(self):
        self._in_flight: Dict[str, float] = {}

    @staticmethod
    def _clean_for_speech(markdown_text: str) -> str:
        clean = re.sub(r"```[\s\S]*?```", " Code example provided on screen. ", markdown_text)
        clean = re.sub(r"[#*_`>|~]", "", clean)
        clean = re.sub(r"\s+", " ", clean).strip()
        # Keep spoken summary crisp (~2-3 sentences) so TTS doesn't drone on endlessly
        sentences = re.split(r"(?<=[.!?])\s+", clean)
        return " ".join(sentences[:4])[:480]

    @staticmethod
    def classify_intent(query: str) -> str:
        q = query.strip().lower()
        if any(p in q for p in ["mark this topic", "mark important", "pin this", "bookmark this"]):
            return "mark_important"
        if any(p in q for p in ["create a presentation", "generate ppt", "create ppt", "make a presentation", "build slides"]):
            return "create_ppt"
        if any(p in q for p in ["revision notes", "study notes", "generate notes", "summary pdf"]):
            return "revision_notes"
        if any(p in q for p in ["quiz me", "test me", "create a quiz", "practice quiz"]):
            return "quiz_me"
        if any(p in q for p in ["create a diagram", "draw a diagram", "visualize this", "concept map"]):
            return "create_diagram"
        if any(p in q for p in ["weak area", "knowledge gap", "what should i study", "recommend"]):
            return "analyze_gaps"
        if any(p in q for p in ["simpler example", "simple example", "give me an example", "analogy"]):
            return "simpler_example"
        if any(p in q for p in ["current slide", "this slide", "that diagram", "this diagram", "this formula", "why does this formula"]):
            return "explain_slide"
        return "tutor_chat"

    async def execute(
        self,
        session_id: str,
        query: str,
        mode: TeacherMode = TeacherMode.SIMPLE,
        source: str = "text",
        confirm_action: bool = False,
        current_timestamp_sec: Optional[float] = None,
        active_frame_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        # Duplicate concurrent task guard (same session + normalized query within 1.2s)
        dedup_key = f"{session_id}::{query.strip().lower()[:80]}"
        now = time.monotonic()
        if dedup_key in self._in_flight and (now - self._in_flight[dedup_key]) < 1.2:
            return {
                "status": "DEDUPLICATED",
                "intent": self.classify_intent(query),
                "agent_used": "OrchestratorAgent",
                "response": "Your previous identical request is already being processed.",
                "speech_summary": "Still working on that request.",
                "evidence": [],
                "pipeline_trace": [],
            }
        self._in_flight[dedup_key] = now
        t_start = time.monotonic()
        trace: List[Dict[str, str]] = []

        try:
            intent = self.classify_intent(query)
            ctx_state = LearningContextAgent.build_context_state(
                session_id=session_id,
                current_timestamp_sec=current_timestamp_sec,
                active_frame_id=active_frame_id,
            )
            trace.append({"agent": "LearningContextAgent", "detail": f"Topic='{ctx_state['current_topic']}'"})

            # 1. Mark current topic / slide as important (deterministic action)
            if intent == "mark_important":
                active_frame = ctx_state.get("active_frame")
                pinned_target = ctx_state["current_topic"]
                if active_frame:
                    DatabaseManager.toggle_pin("frame", active_frame.id, True)
                    pinned_target = active_frame.topic_label or f"Slide at {active_frame.timestamp_formatted}"
                concepts = DatabaseManager.get_concepts(session_id)
                if concepts:
                    DatabaseManager.toggle_pin("concept", concepts[-1].id, True)
                trace.append({"agent": "LearningStrategyAgent", "detail": f"Pinned '{pinned_target}'"})
                msg_text = f"Marked **{pinned_target}** as high-priority / important for your exam revision and artifact exports."
                dur = int((time.monotonic() - t_start) * 1000)
                DatabaseManager.log_agent_task(session_id, "LearningStrategyAgent", "mark_important", query, msg_text, "COMPLETED", dur)
                return {
                    "status": "ACTION_COMPLETE",
                    "intent": intent,
                    "agent_used": "LearningStrategyAgent",
                    "action_taken": "pinned_topic",
                    "response": msg_text,
                    "speech_summary": f"Done. Marked {pinned_target} as important.",
                    "evidence": [],
                    "pipeline_trace": trace,
                    "duration_ms": dur,
                }

            # 2. Knowledge gap analysis & next-step recommendations
            if intent == "analyze_gaps":
                gaps = LearningStrategyAgent.evaluate_gaps(session_id)
                trace.append({"agent": "LearningStrategyAgent", "detail": f"Evaluated {gaps['questions_answered']} quiz checks"})
                weak_list = "\n".join([f"- **{w}**" for w in gaps["weak_areas"]]) or "- No weak areas detected yet."
                rec_list = "\n".join([f"{i+1}. {r}" for i, r in enumerate(gaps["recommendations"])])
                resp_text = (
                    f"### Learning Strategy & Gap Analysis\n\n"
                    f"**Assessment Accuracy:** {gaps['accuracy_pct']}% across {gaps['questions_answered']} answered check(s)\n\n"
                    f"**Areas Needing Reinforcement:**\n{weak_list}\n\n"
                    f"**Recommended Next Steps:**\n{rec_list}"
                )
                dur = int((time.monotonic() - t_start) * 1000)
                DatabaseManager.log_agent_task(session_id, "LearningStrategyAgent", "analyze_gaps", query, resp_text, "COMPLETED", dur)
                return {
                    "status": "COMPLETED",
                    "intent": intent,
                    "agent_used": "LearningStrategyAgent",
                    "response": resp_text,
                    "speech_summary": self._clean_for_speech(resp_text),
                    "gap_analysis": gaps,
                    "evidence": [],
                    "pipeline_trace": trace,
                    "duration_ms": dur,
                }

            # 3. Presentation PPT generation (requests confirmation if triggered autonomously without confirm flag)
            if intent == "create_ppt":
                if source == "voice" and not confirm_action:
                    return {
                        "status": "CONFIRMATION_REQUIRED",
                        "intent": intent,
                        "agent_used": "OrchestratorAgent",
                        "requires_confirmation": True,
                        "confirm_action_type": "create_ppt",
                        "response": f"Ready to generate a full NotebookLM-style PowerPoint presentation for **{ctx_state['session_title']}**. Would you like me to create it now?",
                        "speech_summary": f"Ready to generate the PowerPoint deck for {ctx_state['session_title']}. Say confirm or click Confirm to build it.",
                        "evidence": [],
                        "pipeline_trace": trace,
                    }
                art = await ArtifactGenerationAgent.generate_ppt(session_id=session_id, slide_count=8)
                trace.append({"agent": "ArtifactGenerationAgent", "detail": f"Generated {art['filename']}"})
                resp_text = f"### Presentation Ready\n\nGenerated your structured 16:9 PowerPoint deck: **{art['filename']}**."
                dur = int((time.monotonic() - t_start) * 1000)
                DatabaseManager.log_agent_task(session_id, "ArtifactGenerationAgent", "create_ppt", query, art["download_url"], "COMPLETED", dur)
                return {
                    "status": "ACTION_COMPLETE",
                    "intent": intent,
                    "agent_used": "ArtifactGenerationAgent",
                    "action_taken": "ppt_generated",
                    "download_url": art["download_url"],
                    "filename": art["filename"],
                    "response": resp_text,
                    "speech_summary": f"Your PowerPoint presentation {art['filename']} is ready to download.",
                    "evidence": [],
                    "pipeline_trace": trace,
                    "duration_ms": dur,
                }

            # 4. Revision notes PDF (supports temporal window e.g. "last 20 minutes")
            if intent == "revision_notes":
                win_match = re.search(r"last\s+(\d+)\s+min", query.lower())
                win_mins = int(win_match.group(1)) if win_match else None
                lec = LectureIntelligenceAgent.analyze_recent_lecture(session_id, time_window_minutes=win_mins)
                trace.append({"agent": "LectureIntelligenceAgent", "detail": f"Analyzed {lec['segment_count']} segments"})
                art = await ArtifactGenerationAgent.generate_revision_notes(session_id, time_window_minutes=win_mins)
                trace.append({"agent": "ArtifactGenerationAgent", "detail": f"Generated {art['filename']}"})
                highlights = "\n".join([f"- {s}" for s in lec["key_sentences"][:4]]) or "- Session overview compiled."
                resp_text = (
                    f"### Revision Notes Generated\n\n"
                    f"**Key Points ({f'Last {win_mins} mins' if win_mins else 'Session'}):**\n{highlights}\n\n"
                    f"Download full PDF: **{art['filename']}**"
                )
                dur = int((time.monotonic() - t_start) * 1000)
                DatabaseManager.log_agent_task(session_id, "ArtifactGenerationAgent", "revision_notes", query, art["download_url"], "COMPLETED", dur)
                return {
                    "status": "ACTION_COMPLETE",
                    "intent": intent,
                    "agent_used": "ArtifactGenerationAgent",
                    "action_taken": "pdf_generated",
                    "download_url": art["download_url"],
                    "filename": art["filename"],
                    "response": resp_text,
                    "speech_summary": f"Revision notes generated. {self._clean_for_speech(' '.join(lec['key_sentences'][:2]))}",
                    "evidence": [],
                    "pipeline_trace": trace,
                    "duration_ms": dur,
                }

            # 5. Interactive Quiz Trigger
            if intent == "quiz_me":
                from backend.app.services.quiz_service import quiz_service
                questions = await quiz_service.generate_questions_for_session(session_id, force_refresh=True)
                trace.append({"agent": "LearningStrategyAgent", "detail": f"Built {len(questions)} quiz questions"})
                preview = "\n".join([f"{i+1}. **{q.question}**" for i, q in enumerate(questions[:3])])
                resp_text = f"### Practice Quiz Ready ({len(questions)} Questions)\n\n{preview}\n\nOpen the **Practice** tab to answer interactively!"
                dur = int((time.monotonic() - t_start) * 1000)
                DatabaseManager.log_agent_task(session_id, "LearningStrategyAgent", "quiz_me", query, f"{len(questions)} questions", "COMPLETED", dur)
                return {
                    "status": "ACTION_COMPLETE",
                    "intent": intent,
                    "agent_used": "LearningStrategyAgent",
                    "action_taken": "quiz_generated",
                    "questions": [q.dict() for q in questions],
                    "response": resp_text,
                    "speech_summary": f"I generated {len(questions)} practice questions grounded in this lecture. Question 1: {questions[0].question if questions else ''}",
                    "evidence": [],
                    "pipeline_trace": trace,
                    "duration_ms": dur,
                }

            # 6. Concept Diagram generation
            if intent == "create_diagram":
                from backend.app.services.diagram_service import diagram_service
                topic = ctx_state["current_topic"]
                concepts = DatabaseManager.get_concepts(session_id)
                rel_labels = [c.name for c in concepts[:4]] or ["Input Stage", "Core Mechanism", "Output State"]
                diag_info = diagram_service.render_concept_diagram_asset(
                    session_id=session_id,
                    title=topic,
                    nodes=rel_labels,
                    subtitle=f"Visual Concept Explainer for {ctx_state['session_title']}",
                )
                trace.append({"agent": "ArtifactGenerationAgent", "detail": f"Rendered diagram {diag_info['filename']}"})
                resp_text = f"### Visual Diagram Created: {topic}\n\nGenerated custom architectural diagram **{diag_info['filename']}** illustrating: {' -> '.join(rel_labels)}."
                dur = int((time.monotonic() - t_start) * 1000)
                DatabaseManager.log_agent_task(session_id, "ArtifactGenerationAgent", "create_diagram", query, diag_info["download_url"], "COMPLETED", dur)
                return {
                    "status": "ACTION_COMPLETE",
                    "intent": intent,
                    "agent_used": "ArtifactGenerationAgent",
                    "action_taken": "diagram_generated",
                    "diagram_url": diag_info["download_url"],
                    "response": resp_text,
                    "speech_summary": f"I created an educational diagram for {topic}.",
                    "evidence": [],
                    "pipeline_trace": trace,
                    "duration_ms": dur,
                }

            # 7. Multimodal Slide/Tutor Explanation (collaborates across Visual, Lecture, and Tutor agents)
            visual_ctx = VisualIntelligenceAgent.inspect_active_visual(session_id, active_frame_id=active_frame_id)
            lecture_ctx = LectureIntelligenceAgent.analyze_recent_lecture(session_id)
            trace.append({
                "agent": "LectureIntelligenceAgent",
                "detail": f"Correlated {lecture_ctx.get('segment_count', 0)} transcript segments",
            })

            resolved_query = query
            if visual_ctx["has_frame"]:
                trace.append({
                    "agent": "VisualIntelligenceAgent",
                    "detail": f"Attached frame [{visual_ctx['timestamp']}] ({visual_ctx['category']})",
                })
                resolved_frame_id = visual_ctx["frame"].id
                q_low = query.lower()
                if any(tok in q_low for tok in ("this slide", "current slide", "that diagram", "this diagram", "this formula", "screen")):
                    ocr_hint = (visual_ctx.get("ocr_text") or "").strip()[:180]
                    vis_desc = (visual_ctx.get("visual_description") or "").strip()[:140]
                    resolved_query = f"{query} [Active Visual at {visual_ctx['timestamp']}: {vis_desc}; OCR: {ocr_hint}]"
            else:
                resolved_frame_id = active_frame_id

            effective_mode = TeacherMode.EXAMPLE if intent == "simpler_example" else mode
            win_match = re.search(r"last\s+(\d+)\s+min", query.lower())
            win_mins = int(win_match.group(1)) if win_match else None

            reply_msg = await PersonalTutorAgent.answer(
                session_id=session_id,
                query=resolved_query,
                mode=effective_mode,
                current_timestamp_sec=ctx_state["current_timestamp_sec"],
                active_frame_id=resolved_frame_id,
                time_window_minutes=win_mins,
            )
            trace.append({"agent": "PersonalTutorAgent", "detail": f"Synthesized answer in {effective_mode.value} mode"})
            dur = int((time.monotonic() - t_start) * 1000)
            DatabaseManager.log_agent_task(session_id, "PersonalTutorAgent", intent, query, reply_msg.text[:250], "COMPLETED", dur)
            return {
                "status": "COMPLETED",
                "intent": intent,
                "agent_used": "PersonalTutorAgent",
                "message": reply_msg.dict(),
                "response": reply_msg.text,
                "speech_summary": self._clean_for_speech(reply_msg.text),
                "evidence": [e.dict() for e in reply_msg.evidence],
                "pipeline_trace": trace,
                "duration_ms": dur,
            }
        finally:
            self._in_flight.pop(dedup_key, None)


orchestrator_agent = OrchestratorAgent()
