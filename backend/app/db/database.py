import sqlite3
import json
import os
import time
from pathlib import Path
from typing import List, Optional, Dict, Any
from backend.app.core.config import settings, SESSIONS_DIR, DATA_DIR, BASE_DIR
from backend.app.models.schemas import (
    LearningSession, TranscriptSegment, FrameCapture, Concept,
    ChatMessage, QuizQuestion, LearnerProfile, TaskState, VisualCategory, TeacherMode,
    CaptureRegion, TranscriptQualityEvent, ConceptRelationship
)

def get_db_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(settings.DB_PATH), timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=5000;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
    except Exception:
        pass
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Sessions table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        source_platform TEXT DEFAULT 'Chrome Tab',
        source_url_or_title TEXT,
        created_at REAL,
        updated_at REAL,
        duration_sec REAL DEFAULT 0.0,
        progress_pct INTEGER DEFAULT 0,
        status TEXT DEFAULT 'IDLE',
        is_pinned INTEGER DEFAULT 0,
        tags TEXT DEFAULT '[]',
        topic_count INTEGER DEFAULT 0,
        concept_count INTEGER DEFAULT 0,
        screenshot_count INTEGER DEFAULT 0,
        question_count INTEGER DEFAULT 0
    )
    """)
    
    # Transcript segments table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS transcript_segments (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        timestamp_start REAL,
        timestamp_end REAL,
        timestamp_formatted TEXT,
        speaker TEXT,
        text TEXT NOT NULL,
        confidence REAL DEFAULT 0.95,
        topic TEXT,
        associated_frame_id TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)
    
    # Frames table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS frames (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        timestamp_sec REAL,
        timestamp_formatted TEXT,
        image_path TEXT NOT NULL,
        thumbnail_path TEXT,
        p_hash TEXT,
        ocr_text TEXT DEFAULT '',
        visual_description TEXT DEFAULT '',
        category TEXT DEFAULT 'SLIDE',
        importance_score REAL DEFAULT 0.5,
        concepts TEXT DEFAULT '[]',
        is_pinned INTEGER DEFAULT 0,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)
    
    # Concepts table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS concepts (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        name TEXT NOT NULL,
        definition TEXT NOT NULL,
        simple_explanation TEXT,
        deep_explanation TEXT,
        evidence_timestamp TEXT,
        evidence_frame_id TEXT,
        related_concepts TEXT DEFAULT '[]',
        exam_importance TEXT DEFAULT 'High',
        difficulty TEXT DEFAULT 'Medium',
        confidence REAL DEFAULT 0.9,
        is_pinned INTEGER DEFAULT 0,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)
    
    # Chat Messages table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        sender TEXT NOT NULL,
        text TEXT NOT NULL,
        mode TEXT DEFAULT 'simple',
        timestamp REAL,
        evidence TEXT DEFAULT '[]',
        is_pinned INTEGER DEFAULT 0,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)
    
    # Quiz Questions table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS quiz_questions (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        question TEXT NOT NULL,
        options TEXT NOT NULL,
        correct_option_index INTEGER,
        concept_tested TEXT,
        relevant_timestamp TEXT,
        explanation TEXT,
        user_answer_index INTEGER,
        is_bookmarked INTEGER DEFAULT 0,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)
    
    # Learner Profiles table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS learner_profiles (
        session_id TEXT PRIMARY KEY,
        concepts_viewed TEXT DEFAULT '[]',
        concepts_grasped TEXT DEFAULT '[]',
        concepts_struggling TEXT DEFAULT '[]',
        questions_asked_count INTEGER DEFAULT 0,
        pinned_count INTEGER DEFAULT 0,
        practice_accuracy REAL DEFAULT 0.0,
        weak_areas TEXT DEFAULT '[]',
        notes_summary TEXT DEFAULT '',
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)

    # Performance Indexes for sub-millisecond lookups
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_sessions_updated ON sessions (updated_at DESC, created_at DESC);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_transcript_session ON transcript_segments (session_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_transcript_time ON transcript_segments (session_id, timestamp_start);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_transcript_range ON transcript_segments (session_id, timestamp_start ASC);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_frames_session ON frames (session_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_frames_time ON frames (session_id, timestamp_sec);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_frames_importance ON frames (session_id, importance_score DESC);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_concepts_session ON concepts (session_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_messages (session_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_quiz_session ON quiz_questions (session_id);")

    # LearnLens 2.0 Safe Additive Column Migrations
    def _ensure_column(table: str, column: str, definition: str):
        cursor.execute(f"PRAGMA table_info({table})")
        existing_cols = {row[1] for row in cursor.fetchall()}
        if column not in existing_cols:
            cursor.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")

    _ensure_column("frames", "region_id", "TEXT")
    _ensure_column("frames", "confidence", "REAL DEFAULT 0.85")
    _ensure_column("frames", "topic_label", "TEXT")
    _ensure_column("transcript_segments", "raw_text", "TEXT")
    _ensure_column("transcript_segments", "quality_status", "TEXT DEFAULT 'CLEAN'")
    _ensure_column("transcript_segments", "source_type", "TEXT DEFAULT 'whisper'")

    # LearnLens 2.0 New Tables
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS capture_regions (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        label TEXT DEFAULT 'Primary Slide Region',
        x REAL DEFAULT 0.0,
        y REAL DEFAULT 0.0,
        width REAL DEFAULT 1.0,
        height REAL DEFAULT 1.0,
        capture_mode TEXT DEFAULT 'region',
        is_active INTEGER DEFAULT 1,
        is_paused INTEGER DEFAULT 0,
        created_at REAL,
        updated_at REAL,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS transcript_quality_events (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        raw_text TEXT NOT NULL,
        cleaned_text TEXT DEFAULT '',
        issue_type TEXT NOT NULL,
        severity TEXT DEFAULT 'medium',
        repetition_ratio REAL DEFAULT 0.0,
        timestamp_sec REAL DEFAULT 0.0,
        action_taken TEXT DEFAULT 'cleaned',
        recoverable INTEGER DEFAULT 1,
        created_at REAL,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS concept_relationships (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        source_concept TEXT NOT NULL,
        target_concept TEXT NOT NULL,
        relation_type TEXT DEFAULT 'related_to',
        evidence_timestamp TEXT,
        evidence_frame_id TEXT,
        confidence REAL DEFAULT 0.85,
        created_at REAL,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS provider_configurations (
        provider_name TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        model_name TEXT NOT NULL,
        is_active INTEGER DEFAULT 0,
        is_enabled INTEGER DEFAULT 1,
        encrypted_api_key TEXT DEFAULT '',
        api_key_hint TEXT DEFAULT '',
        base_url TEXT DEFAULT '',
        auth_mode TEXT DEFAULT 'api_key',
        capabilities TEXT DEFAULT '[]',
        allow_ollama_fallback INTEGER DEFAULT 0,
        updated_at REAL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS agent_tasks (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        agent_name TEXT NOT NULL,
        task_type TEXT NOT NULL,
        input_summary TEXT DEFAULT '',
        output_summary TEXT DEFAULT '',
        status TEXT DEFAULT 'COMPLETED',
        duration_ms INTEGER DEFAULT 0,
        created_at REAL,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS artifact_jobs (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        artifact_type TEXT NOT NULL,
        title TEXT NOT NULL,
        file_path TEXT DEFAULT '',
        download_url TEXT DEFAULT '',
        preview_meta TEXT DEFAULT '{}',
        validation_report TEXT DEFAULT '{}',
        status TEXT DEFAULT 'COMPLETED',
        created_at REAL,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_regions_session ON capture_regions (session_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_tq_session ON transcript_quality_events (session_id, created_at DESC);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_crel_session ON concept_relationships (session_id);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_agent_tasks_session ON agent_tasks (session_id, created_at DESC);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_artifact_jobs_session ON artifact_jobs (session_id, created_at DESC);")

    # Seed default Ollama provider row if provider_configurations is empty
    cursor.execute("SELECT COUNT(*) FROM provider_configurations")
    if cursor.fetchone()[0] == 0:
        defaults = [
            ("ollama", "Local Ollama", settings.DEFAULT_LLM_MODEL, 1, 1, "", "", settings.OLLAMA_BASE_URL, "local", '["text","structured"]', 1, time.time()),
            ("openai", "OpenAI GPT", "gpt-4o-mini", 0, 1, "", "", "https://api.openai.com/v1", "api_key", '["text","vision","structured","tools"]', 0, time.time()),
            ("gemini", "Google Gemini", "gemini-2.5-flash", 0, 1, "", "", "https://generativelanguage.googleapis.com/v1beta", "api_key", '["text","vision","structured","tools"]', 0, time.time()),
            ("claude", "Anthropic Claude", "claude-3-5-sonnet-latest", 0, 1, "", "", "https://api.anthropic.com/v1", "api_key", '["text","vision","structured","tools"]', 0, time.time()),
        ]
        cursor.executemany("""
            INSERT INTO provider_configurations
            (provider_name, display_name, model_name, is_active, is_enabled, encrypted_api_key, api_key_hint, base_url, auth_mode, capabilities, allow_ollama_fallback, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, defaults)


    # Path Portability Migration:
    # If frames have Windows-specific paths like 'C:\Users\...' or backslashes,
    # normalize them to clean portable paths relative to sessions directory.
    try:
        cursor.execute("SELECT id, session_id, image_path, thumbnail_path FROM frames WHERE image_path LIKE 'C:%' OR image_path LIKE 'c:%' OR image_path LIKE '%\\%'")
        rows = cursor.fetchall()
        for r in rows:
            fid = r["id"]
            sid = r["session_id"]
            raw_img = r["image_path"] or ""
            raw_thumb = r["thumbnail_path"] or ""
            img_name = Path(raw_img.replace("\\", "/")).name if raw_img else ""
            thumb_name = Path(raw_thumb.replace("\\", "/")).name if raw_thumb else ""
            new_img = f"sessions/{sid}/screenshots/{img_name}" if img_name else ""
            new_thumb = f"sessions/{sid}/screenshots/{thumb_name}" if thumb_name else ""
            cursor.execute("UPDATE frames SET image_path = ?, thumbnail_path = ? WHERE id = ?", (new_img, new_thumb, fid))
        if rows:
            conn.commit()
    except Exception:
        pass
    
    conn.commit()
    conn.close()

# Session directory management
def get_session_dir(session_id: str) -> Path:
    s_dir = SESSIONS_DIR / session_id
    (s_dir / "screenshots").mkdir(parents=True, exist_ok=True)
    (s_dir / "exports").mkdir(parents=True, exist_ok=True)
    return s_dir

def _is_safe_data_path(target: Path) -> bool:
    """Ensures target path strictly resides within the application data boundary."""
    try:
        resolved = target.resolve()
        data_res = DATA_DIR.resolve()
        base_res = (BASE_DIR / "data").resolve()
        return resolved.is_relative_to(data_res) or resolved.is_relative_to(base_res)
    except Exception:
        return False

def resolve_frame_path(image_path: Optional[str], session_id: Optional[str] = None) -> Optional[Path]:
    """
    Robustly resolves a frame image or thumbnail path across environments
    (Windows, Linux, Docker, Render) while strictly enforcing boundary containment
    to prevent path traversal attacks.
    """
    if not image_path:
        return None

    raw_path = str(image_path).strip()
    if not raw_path:
        return None

    p = Path(raw_path)
    # 1. Exact path as stored if on current machine AND inside data directory
    if p.is_file() and _is_safe_data_path(p):
        return p

    # 2. Extract sanitized filename only (prevents ../ traversal)
    fname = Path(p.name).name
    if not fname or fname in (".", ".."):
        return None

    # 3. Detect session_id if not explicitly provided
    if not session_id:
        normalized_str = raw_path.replace("\\", "/")
        if "sessions/" in normalized_str:
            after_sessions = normalized_str.split("sessions/")[1]
            parts = after_sessions.split("/")
            if len(parts) > 1:
                session_id = parts[0]

    # Sanitize session_id to alphanumeric/dash/underscore
    if session_id:
        session_id = "".join(c for c in session_id if c.isalnum() or c in ("-", "_"))

    # 4. Search in SESSIONS_DIR
    if session_id:
        c1 = SESSIONS_DIR / session_id / "screenshots" / fname
        if c1.is_file() and _is_safe_data_path(c1):
            return c1
        c2 = SESSIONS_DIR / session_id / fname
        if c2.is_file() and _is_safe_data_path(c2):
            return c2

    # 5. Search in DATA_DIR / BASE_DIR
    if session_id:
        c3 = DATA_DIR / "sessions" / session_id / "screenshots" / fname
        if c3.is_file() and _is_safe_data_path(c3):
            return c3
        c4 = BASE_DIR / "data" / "sessions" / session_id / "screenshots" / fname
        if c4.is_file() and _is_safe_data_path(c4):
            return c4

    # 6. Global search in any session's screenshots directory for this filename
    for s_dir in SESSIONS_DIR.glob("*"):
        candidate = s_dir / "screenshots" / fname
        if candidate.is_file() and _is_safe_data_path(candidate):
            return candidate

    return None

def _deduplicate_overlap(last_tail: str, new_text: str) -> str:
    """Strip overlapping words at chunk boundary from sliding-window audio capture without losing continuation words."""
    if not last_tail or not new_text:
        return new_text.strip()
    last_words = [w.lower().strip(".,?!;:") for w in last_tail.split()]
    new_words = new_text.strip().split()
    clean_new = [w.lower().strip(".,?!;:") for w in new_words]

    # Exact suffix-to-prefix match across up to 12 overlapping words (~0.85s window)
    max_k = min(len(last_words), len(clean_new), 12)
    for k in range(max_k, 0, -1):
        if last_words[-k:] == clean_new[:k]:
            return " ".join(new_words[k:]).strip()

    # Shifted offset=1 check in case 1 clipped syllable preceded the genuine overlap (>=3 words)
    if len(clean_new) >= 4:
        max_k_shift = min(len(last_words), len(clean_new) - 1, 10)
        for k in range(max_k_shift, 2, -1):
            if last_words[-k:] == clean_new[1:1 + k]:
                return " ".join(new_words[1 + k:]).strip()

    return new_text.strip()


class DatabaseManager:
    @staticmethod
    def create_session(session: LearningSession) -> LearningSession:
        get_session_dir(session.id)
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO sessions (id, title, source_platform, source_url_or_title, created_at, updated_at, duration_sec, progress_pct, status, is_pinned, tags, topic_count, concept_count, screenshot_count, question_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            session.id, session.title, session.source_platform, session.source_url_or_title,
            session.created_at, session.updated_at, session.duration_sec, session.progress_pct,
            session.status.value, 1 if session.is_pinned else 0, json.dumps(session.tags),
            session.topic_count, session.concept_count, session.screenshot_count, session.question_count
        ))
        # initialize learner profile
        cursor.execute("""
        INSERT INTO learner_profiles (session_id) VALUES (?)
        """, (session.id,))
        
        conn.commit()
        conn.close()
        return session

    @staticmethod
    def get_session(session_id: str) -> Optional[LearningSession]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        return LearningSession(
            id=row["id"],
            title=row["title"],
            source_platform=row["source_platform"],
            source_url_or_title=row["source_url_or_title"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            duration_sec=row["duration_sec"],
            progress_pct=row["progress_pct"],
            status=TaskState(row["status"]),
            is_pinned=bool(row["is_pinned"]),
            tags=json.loads(row["tags"] or "[]"),
            topic_count=row["topic_count"],
            concept_count=row["concept_count"],
            screenshot_count=row["screenshot_count"],
            question_count=row["question_count"]
        )

    @staticmethod
    def list_sessions(limit: int = 50) -> List[LearningSession]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM sessions ORDER BY COALESCE(updated_at, created_at) DESC LIMIT ?", (limit,))
        rows = cursor.fetchall()
        conn.close()
        results = []
        for row in rows:
            results.append(LearningSession(
                id=row["id"],
                title=row["title"],
                source_platform=row["source_platform"],
                source_url_or_title=row["source_url_or_title"],
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                duration_sec=row["duration_sec"],
                progress_pct=row["progress_pct"],
                status=TaskState(row["status"]),
                is_pinned=bool(row["is_pinned"]),
                tags=json.loads(row["tags"] or "[]"),
                topic_count=row["topic_count"],
                concept_count=row["concept_count"],
                screenshot_count=row["screenshot_count"],
                question_count=row["question_count"]
            ))
        return results

    @staticmethod
    def update_session(session_id: str, updates: Dict[str, Any]):
        conn = get_db_connection()
        cursor = conn.cursor()
        set_clauses = []
        values = []
        for k, v in updates.items():
            set_clauses.append(f"{k} = ?")
            if isinstance(v, (dict, list)):
                values.append(json.dumps(v))
            elif isinstance(v, bool):
                values.append(1 if v else 0)
            elif isinstance(v, TaskState):
                values.append(v.value)
            else:
                values.append(v)
        values.append(session_id)
        query = f"UPDATE sessions SET {', '.join(set_clauses)} WHERE id = ?"
        cursor.execute(query, tuple(values))
        conn.commit()
        conn.close()

    @staticmethod
    def delete_session(session_id: str):
        conn = get_db_connection()
        cursor = conn.cursor()
        for table in (
            "sessions",
            "transcript_segments",
            "frames",
            "concepts",
            "chat_messages",
            "quiz_questions",
            "learner_profiles",
            "capture_regions",
            "transcript_quality_events",
            "concept_relationships",
            "agent_tasks",
            "artifact_jobs",
        ):
            col = "id" if table == "sessions" else "session_id"
            cursor.execute(f"DELETE FROM {table} WHERE {col} = ?", (session_id,))
        conn.commit()
        conn.close()
        
        # remove disk files
        s_dir = SESSIONS_DIR / session_id
        if s_dir.exists():
            import shutil
            shutil.rmtree(s_dir, ignore_errors=True)

    @staticmethod
    def add_transcript_segment(segment: TranscriptSegment):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO transcript_segments (id, session_id, timestamp_start, timestamp_end, timestamp_formatted, speaker, text, confidence, topic, associated_frame_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            segment.id, segment.session_id, segment.timestamp_start, segment.timestamp_end,
            segment.timestamp_formatted, segment.speaker, segment.text, segment.confidence,
            segment.topic, segment.associated_frame_id
        ))
        conn.commit()
        conn.close()

    @staticmethod
    def group_segments_by_minute(segments: List[TranscriptSegment]) -> List[TranscriptSegment]:
        """Consolidates any scattered micro-segments into clean 1-minute blocks."""
        if not segments:
            return []
        grouped: Dict[int, TranscriptSegment] = {}
        order: List[int] = []
        for s in segments:
            min_idx = int((s.timestamp_start or 0.0) // 60)
            if min_idx not in grouped:
                min_start_sec = min_idx * 60.0
                formatted_ts = f"{int(min_start_sec // 60):02d}:00"
                grouped[min_idx] = TranscriptSegment(
                    id=f"{s.session_id}_min_{min_idx}",
                    session_id=s.session_id,
                    timestamp_start=min_start_sec,
                    timestamp_end=s.timestamp_end,
                    timestamp_formatted=formatted_ts,
                    speaker=s.speaker or "Instructor",
                    text=s.text.strip(),
                    confidence=s.confidence or 0.95,
                    topic=s.topic,
                    associated_frame_id=s.associated_frame_id
                )
                order.append(min_idx)
            else:
                existing = grouped[min_idx]
                clean = s.text.strip()
                if clean:
                    deduped = _deduplicate_overlap(existing.text, clean)
                    if deduped:
                        existing.text = f"{existing.text} {deduped}".strip()
                if s.timestamp_end and s.timestamp_end > (existing.timestamp_end or 0):
                    existing.timestamp_end = s.timestamp_end
        return [grouped[k] for k in order]

    @staticmethod
    def upsert_minute_transcript_segment(
        session_id: str,
        minute_start_sec: float,
        timestamp_end: float,
        timestamp_formatted: str,
        speaker: str,
        new_text: str,
        confidence: float = 0.95,
        topic: Optional[str] = None,
        associated_frame_id: Optional[str] = None,
        raw_text: Optional[str] = None,
        quality_status: str = "CLEAN",
        source_type: str = "whisper"
    ) -> TranscriptSegment:
        clean_new = new_text.strip()
        raw_val = (raw_text if raw_text is not None else new_text).strip()
        min_idx = int(minute_start_sec // 60)
        seg_id = f"{session_id}_min_{min_idx}"

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT * FROM transcript_segments WHERE id = ? OR (session_id = ? AND timestamp_formatted = ?)",
            (seg_id, session_id, timestamp_formatted)
        )
        row = cursor.fetchone()

        if row:
            target_id = row["id"]
            existing_text = row["text"] or ""
            existing_raw = (row["raw_text"] if "raw_text" in row.keys() else None) or existing_text
            if clean_new:
                deduped = _deduplicate_overlap(existing_text, clean_new)
                if deduped:
                    updated_text = f"{existing_text} {deduped}".strip()
                else:
                    updated_text = existing_text
            else:
                updated_text = existing_text

            updated_raw = f"{existing_raw} {raw_val}".strip() if raw_val else existing_raw
            new_end = max(row["timestamp_end"] or 0.0, timestamp_end)
            final_speaker = row["speaker"] if (row["speaker"] and row["speaker"] != "Speaker") else (speaker or "Instructor")

            cursor.execute("""
                UPDATE transcript_segments 
                SET text = ?, raw_text = ?, quality_status = ?, source_type = ?, timestamp_end = ?, speaker = ?, confidence = ?
                WHERE id = ?
            """, (updated_text, updated_raw, quality_status, source_type, new_end, final_speaker, confidence, target_id))
            cursor.execute("UPDATE sessions SET updated_at = ?, duration_sec = max(COALESCE(duration_sec, 0.0), ?) WHERE id = ?", (time.time(), new_end, session_id))
            conn.commit()
            conn.close()

            return TranscriptSegment(
                id=target_id,
                session_id=session_id,
                timestamp_start=row["timestamp_start"],
                timestamp_end=new_end,
                timestamp_formatted=row["timestamp_formatted"],
                speaker=final_speaker,
                text=updated_text,
                raw_text=updated_raw,
                quality_status=quality_status,
                source_type=source_type,
                confidence=confidence,
                topic=row["topic"],
                associated_frame_id=row["associated_frame_id"]
            )
        else:
            cursor.execute("""
            INSERT INTO transcript_segments (id, session_id, timestamp_start, timestamp_end, timestamp_formatted, speaker, text, raw_text, quality_status, source_type, confidence, topic, associated_frame_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                seg_id, session_id, minute_start_sec, timestamp_end,
                timestamp_formatted, speaker or "Instructor", clean_new,
                raw_val, quality_status, source_type,
                confidence, topic, associated_frame_id
            ))
            cursor.execute("UPDATE sessions SET updated_at = ?, duration_sec = max(COALESCE(duration_sec, 0.0), ?) WHERE id = ?", (time.time(), timestamp_end, session_id))
            conn.commit()
            conn.close()

            return TranscriptSegment(
                id=seg_id,
                session_id=session_id,
                timestamp_start=minute_start_sec,
                timestamp_end=timestamp_end,
                timestamp_formatted=timestamp_formatted,
                speaker=speaker or "Instructor",
                text=clean_new,
                raw_text=raw_val,
                quality_status=quality_status,
                source_type=source_type,
                confidence=confidence,
                topic=topic,
                associated_frame_id=associated_frame_id
            )

    @staticmethod
    def get_transcript_segments(session_id: str) -> List[TranscriptSegment]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM transcript_segments WHERE session_id = ? ORDER BY timestamp_start ASC", (session_id,))
        rows = cursor.fetchall()
        conn.close()
        raw_segments = [
            TranscriptSegment(
                id=r["id"], session_id=r["session_id"], timestamp_start=r["timestamp_start"],
                timestamp_end=r["timestamp_end"], timestamp_formatted=r["timestamp_formatted"],
                speaker=r["speaker"], text=r["text"],
                raw_text=(r["raw_text"] if "raw_text" in r.keys() else None),
                quality_status=(r["quality_status"] if "quality_status" in r.keys() and r["quality_status"] else "CLEAN"),
                source_type=(r["source_type"] if "source_type" in r.keys() and r["source_type"] else "whisper"),
                confidence=r["confidence"],
                topic=r["topic"], associated_frame_id=r["associated_frame_id"]
            ) for r in rows
        ]
        return DatabaseManager.group_segments_by_minute(raw_segments)

    @staticmethod
    def add_frame(frame: FrameCapture):
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Ensure portable storage path: sessions/<session_id>/screenshots/<filename>
        img_name = Path(str(frame.image_path).replace("\\", "/")).name if frame.image_path else ""
        thumb_name = Path(str(frame.thumbnail_path).replace("\\", "/")).name if frame.thumbnail_path else ""
        portable_img = f"sessions/{frame.session_id}/screenshots/{img_name}" if img_name else (frame.image_path or "")
        portable_thumb = f"sessions/{frame.session_id}/screenshots/{thumb_name}" if thumb_name else (frame.thumbnail_path or "")

        cursor.execute("""
        INSERT INTO frames (id, session_id, timestamp_sec, timestamp_formatted, image_path, thumbnail_path, p_hash, ocr_text, visual_description, category, importance_score, concepts, is_pinned, region_id, confidence, topic_label)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            frame.id, frame.session_id, frame.timestamp_sec, frame.timestamp_formatted,
            portable_img, portable_thumb, frame.p_hash, frame.ocr_text,
            frame.visual_description, frame.category.value, frame.importance_score,
            json.dumps(frame.concepts), 1 if frame.is_pinned else 0,
            frame.region_id, frame.confidence, frame.topic_label
        ))
        # update screenshot count, updated_at, and duration_sec
        cursor.execute("UPDATE sessions SET screenshot_count = screenshot_count + 1, updated_at = ?, duration_sec = max(COALESCE(duration_sec, 0.0), ?) WHERE id = ?", (time.time(), frame.timestamp_sec, frame.session_id))
        conn.commit()
        conn.close()

    @staticmethod
    def get_frames(session_id: str) -> List[FrameCapture]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM frames WHERE session_id = ? ORDER BY timestamp_sec ASC", (session_id,))
        rows = cursor.fetchall()
        conn.close()
        results = []
        for r in rows:
            keys = set(r.keys())
            try:
                cat = VisualCategory(r["category"])
            except Exception:
                cat = VisualCategory.SLIDE
            results.append(FrameCapture(
                id=r["id"], session_id=r["session_id"], timestamp_sec=r["timestamp_sec"],
                timestamp_formatted=r["timestamp_formatted"], image_path=r["image_path"],
                thumbnail_path=r["thumbnail_path"], p_hash=r["p_hash"], ocr_text=r["ocr_text"],
                visual_description=r["visual_description"], category=cat,
                importance_score=r["importance_score"], concepts=json.loads(r["concepts"] or "[]"),
                is_pinned=bool(r["is_pinned"]),
                region_id=r["region_id"] if "region_id" in keys else None,
                confidence=float(r["confidence"]) if "confidence" in keys and r["confidence"] is not None else 0.85,
                topic_label=r["topic_label"] if "topic_label" in keys else None
            ))
        return results

    @staticmethod
    def get_latest_frame(session_id: str, region_id: Optional[str] = None) -> Optional[FrameCapture]:
        conn = get_db_connection()
        cursor = conn.cursor()
        if region_id:
            cursor.execute("SELECT * FROM frames WHERE session_id = ? AND region_id = ? ORDER BY rowid DESC LIMIT 1", (session_id, region_id))
        else:
            cursor.execute("SELECT * FROM frames WHERE session_id = ? ORDER BY rowid DESC LIMIT 1", (session_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        keys = set(row.keys())
        try:
            cat = VisualCategory(row["category"])
        except Exception:
            cat = VisualCategory.SLIDE
        return FrameCapture(
            id=row["id"], session_id=row["session_id"], timestamp_sec=row["timestamp_sec"],
            timestamp_formatted=row["timestamp_formatted"], image_path=row["image_path"],
            thumbnail_path=row["thumbnail_path"], p_hash=row["p_hash"], ocr_text=row["ocr_text"],
            visual_description=row["visual_description"], category=cat,
            importance_score=row["importance_score"], concepts=json.loads(row["concepts"] or "[]"),
            is_pinned=bool(row["is_pinned"]),
            region_id=row["region_id"] if "region_id" in keys else None,
            confidence=float(row["confidence"]) if "confidence" in keys and row["confidence"] is not None else 0.85,
            topic_label=row["topic_label"] if "topic_label" in keys else None
        )

    @staticmethod
    def update_frame_metadata(frame_id: str, updates: Dict[str, Any]):
        conn = get_db_connection()
        cursor = conn.cursor()
        set_clauses = []
        values = []
        for k, v in updates.items():
            set_clauses.append(f"{k} = ?")
            if isinstance(v, (dict, list)):
                values.append(json.dumps(v))
            elif isinstance(v, bool):
                values.append(1 if v else 0)
            elif hasattr(v, "value"):
                values.append(v.value)
            else:
                values.append(v)
        values.append(frame_id)
        query = f"UPDATE frames SET {', '.join(set_clauses)} WHERE id = ?"
        cursor.execute(query, tuple(values))
        conn.commit()
        conn.close()

    @staticmethod
    def add_concept(concept: Concept):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO concepts (id, session_id, name, definition, simple_explanation, deep_explanation, evidence_timestamp, evidence_frame_id, related_concepts, exam_importance, difficulty, confidence, is_pinned)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            concept.id, concept.session_id, concept.name, concept.definition,
            concept.simple_explanation, concept.deep_explanation, concept.evidence_timestamp,
            concept.evidence_frame_id, json.dumps(concept.related_concepts),
            concept.exam_importance, concept.difficulty, concept.confidence,
            1 if concept.is_pinned else 0
        ))
        cursor.execute("UPDATE sessions SET concept_count = concept_count + 1 WHERE id = ?", (concept.session_id,))
        conn.commit()
        conn.close()

    @staticmethod
    def get_concepts(session_id: str) -> List[Concept]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM concepts WHERE session_id = ? ORDER BY is_pinned DESC, name ASC", (session_id,))
        rows = cursor.fetchall()
        conn.close()
        return [
            Concept(
                id=r["id"], session_id=r["session_id"], name=r["name"], definition=r["definition"],
                simple_explanation=r["simple_explanation"], deep_explanation=r["deep_explanation"],
                evidence_timestamp=r["evidence_timestamp"], evidence_frame_id=r["evidence_frame_id"],
                related_concepts=json.loads(r["related_concepts"] or "[]"),
                exam_importance=r["exam_importance"], difficulty=r["difficulty"],
                confidence=r["confidence"], is_pinned=bool(r["is_pinned"])
            ) for r in rows
        ]

    @staticmethod
    def add_chat_message(msg: ChatMessage):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO chat_messages (id, session_id, sender, text, mode, timestamp, evidence, is_pinned)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            msg.id, msg.session_id, msg.sender, msg.text,
            msg.mode.value if msg.mode else "simple", msg.timestamp,
            json.dumps([e.dict() for e in msg.evidence]), 1 if msg.is_pinned else 0
        ))
        conn.commit()
        conn.close()

    @staticmethod
    def get_chat_messages(session_id: str) -> List[ChatMessage]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM chat_messages WHERE session_id = ? ORDER BY timestamp ASC", (session_id,))
        rows = cursor.fetchall()
        conn.close()
        messages = []
        for r in rows:
            evidence_data = json.loads(r["evidence"] or "[]")
            messages.append(ChatMessage(
                id=r["id"], session_id=r["session_id"], sender=r["sender"],
                text=r["text"], mode=TeacherMode(r["mode"]) if r["mode"] else TeacherMode.SIMPLE,
                timestamp=r["timestamp"], evidence=evidence_data, is_pinned=bool(r["is_pinned"])
            ))
        return messages

    @staticmethod
    def add_quiz_question(q: QuizQuestion):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
        INSERT INTO quiz_questions (id, session_id, question, options, correct_option_index, concept_tested, relevant_timestamp, explanation, user_answer_index, is_bookmarked)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            q.id, q.session_id, q.question, json.dumps(q.options), q.correct_option_index,
            q.concept_tested, q.relevant_timestamp, q.explanation, q.user_answer_index,
            1 if q.is_bookmarked else 0
        ))
        cursor.execute("UPDATE sessions SET question_count = question_count + 1 WHERE id = ?", (q.session_id,))
        conn.commit()
        conn.close()

    @staticmethod
    def get_quiz_questions(session_id: str) -> List[QuizQuestion]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM quiz_questions WHERE session_id = ?", (session_id,))
        rows = cursor.fetchall()
        conn.close()
        return [
            QuizQuestion(
                id=r["id"], session_id=r["session_id"], question=r["question"],
                options=json.loads(r["options"] or "[]"), correct_option_index=r["correct_option_index"],
                concept_tested=r["concept_tested"], relevant_timestamp=r["relevant_timestamp"],
                explanation=r["explanation"], user_answer_index=r["user_answer_index"],
                is_bookmarked=bool(r["is_bookmarked"])
            ) for r in rows
        ]

    @staticmethod
    def clear_quiz_questions(session_id: str):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM quiz_questions WHERE session_id = ?", (session_id,))
        cursor.execute("UPDATE sessions SET question_count = 0 WHERE id = ?", (session_id,))
        conn.commit()
        conn.close()

    @staticmethod
    def get_learner_profile(session_id: str) -> LearnerProfile:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM learner_profiles WHERE session_id = ?", (session_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return LearnerProfile(session_id=session_id)
        return LearnerProfile(
            session_id=row["session_id"],
            concepts_viewed=json.loads(row["concepts_viewed"] or "[]"),
            concepts_grasped=json.loads(row["concepts_grasped"] or "[]"),
            concepts_struggling=json.loads(row["concepts_struggling"] or "[]"),
            questions_asked_count=row["questions_asked_count"],
            pinned_count=row["pinned_count"],
            practice_accuracy=row["practice_accuracy"],
            weak_areas=json.loads(row["weak_areas"] or "[]"),
            notes_summary=row["notes_summary"] or ""
        )

    @staticmethod
    def update_learner_profile(profile: LearnerProfile):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
        UPDATE learner_profiles SET
            concepts_viewed = ?,
            concepts_grasped = ?,
            concepts_struggling = ?,
            questions_asked_count = ?,
            pinned_count = ?,
            practice_accuracy = ?,
            weak_areas = ?,
            notes_summary = ?
        WHERE session_id = ?
        """, (
            json.dumps(profile.concepts_viewed), json.dumps(profile.concepts_grasped),
            json.dumps(profile.concepts_struggling), profile.questions_asked_count,
            profile.pinned_count, profile.practice_accuracy, json.dumps(profile.weak_areas),
            profile.notes_summary, profile.session_id
        ))
        conn.commit()
        conn.close()

    @staticmethod
    def toggle_pin(item_type: str, item_id: str, is_pinned: bool) -> bool:
        table_map = {
            "session": "sessions",
            "frame": "frames",
            "concept": "concepts",
            "message": "chat_messages",
            "quiz": "quiz_questions"
        }
        table = table_map.get(item_type)
        if not table:
            return False
        col = "is_bookmarked" if item_type == "quiz" else "is_pinned"
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(f"UPDATE {table} SET {col} = ? WHERE id = ?", (1 if is_pinned else 0, item_id))
        conn.commit()
        conn.close()
        return True

    @staticmethod
    def search_all(query: str, session_id: Optional[str] = None) -> Dict[str, Any]:
        conn = get_db_connection()
        cursor = conn.cursor()
        q_term = f"%{query}%"
        
        # Concepts search
        if session_id:
            cursor.execute("SELECT * FROM concepts WHERE session_id = ? AND (name LIKE ? OR definition LIKE ? OR simple_explanation LIKE ?)", (session_id, q_term, q_term, q_term))
        else:
            cursor.execute("SELECT * FROM concepts WHERE name LIKE ? OR definition LIKE ? OR simple_explanation LIKE ?", (q_term, q_term, q_term))
        c_rows = cursor.fetchall()
        
        # Transcript search
        if session_id:
            cursor.execute("SELECT * FROM transcript_segments WHERE session_id = ? AND text LIKE ?", (session_id, q_term))
        else:
            cursor.execute("SELECT * FROM transcript_segments WHERE text LIKE ?", (q_term,))
        t_rows = cursor.fetchall()
        
        # Frames search
        if session_id:
            cursor.execute("SELECT * FROM frames WHERE session_id = ? AND (ocr_text LIKE ? OR visual_description LIKE ?)", (session_id, q_term, q_term))
        else:
            cursor.execute("SELECT * FROM frames WHERE ocr_text LIKE ? OR visual_description LIKE ?", (q_term, q_term))
        f_rows = cursor.fetchall()
        
        conn.close()
        return {
            "concepts": [dict(r) for r in c_rows],
            "transcripts": [dict(r) for r in t_rows],
            "frames": [dict(r) for r in f_rows]
        }

    # ----------------- CAPTURE REGIONS -----------------
    @staticmethod
    def save_capture_region(region: CaptureRegion) -> CaptureRegion:
        conn = get_db_connection()
        cursor = conn.cursor()
        now = time.time()
        cursor.execute("""
            INSERT INTO capture_regions (id, session_id, label, x, y, width, height, capture_mode, is_active, is_paused, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                label=excluded.label, x=excluded.x, y=excluded.y, width=excluded.width,
                height=excluded.height, capture_mode=excluded.capture_mode,
                is_active=excluded.is_active, is_paused=excluded.is_paused, updated_at=excluded.updated_at
        """, (
            region.id, region.session_id, region.label, region.x, region.y,
            region.width, region.height, region.capture_mode,
            1 if region.is_active else 0, 1 if region.is_paused else 0,
            region.created_at or now, now
        ))
        conn.commit()
        conn.close()
        return region

    @staticmethod
    def get_capture_regions(session_id: str) -> List[CaptureRegion]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM capture_regions WHERE session_id = ? ORDER BY created_at ASC", (session_id,))
        rows = cursor.fetchall()
        conn.close()
        return [
            CaptureRegion(
                id=r["id"], session_id=r["session_id"], label=r["label"],
                x=r["x"], y=r["y"], width=r["width"], height=r["height"],
                capture_mode=r["capture_mode"] or "region",
                is_active=bool(r["is_active"]), is_paused=bool(r["is_paused"]),
                created_at=r["created_at"] or 0.0, updated_at=r["updated_at"] or 0.0
            ) for r in rows
        ]

    @staticmethod
    def delete_capture_region(region_id: str, session_id: Optional[str] = None) -> bool:
        conn = get_db_connection()
        cursor = conn.cursor()
        if session_id:
            cursor.execute("DELETE FROM capture_regions WHERE id = ? AND session_id = ?", (region_id, session_id))
        else:
            cursor.execute("DELETE FROM capture_regions WHERE id = ?", (region_id,))
        changed = cursor.rowcount > 0
        conn.commit()
        conn.close()
        return changed

    # ----------------- TRANSCRIPT QUALITY EVENTS -----------------
    @staticmethod
    def add_transcript_quality_event(evt: TranscriptQualityEvent):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO transcript_quality_events (id, session_id, raw_text, cleaned_text, issue_type, severity, repetition_ratio, timestamp_sec, action_taken, recoverable, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            evt.id, evt.session_id, evt.raw_text, evt.cleaned_text,
            evt.issue_type, evt.severity, evt.repetition_ratio, evt.timestamp_sec,
            evt.action_taken, 1 if evt.recoverable else 0, evt.created_at or time.time()
        ))
        conn.commit()
        conn.close()

    @staticmethod
    def get_transcript_quality_events(session_id: str, limit: int = 50) -> List[TranscriptQualityEvent]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM transcript_quality_events WHERE session_id = ? ORDER BY created_at DESC LIMIT ?", (session_id, limit))
        rows = cursor.fetchall()
        conn.close()
        return [
            TranscriptQualityEvent(
                id=r["id"], session_id=r["session_id"], raw_text=r["raw_text"],
                cleaned_text=r["cleaned_text"], issue_type=r["issue_type"],
                severity=r["severity"], repetition_ratio=r["repetition_ratio"],
                timestamp_sec=r["timestamp_sec"], action_taken=r["action_taken"],
                recoverable=bool(r["recoverable"]), created_at=r["created_at"] or 0.0
            ) for r in rows
        ]

    # ----------------- CONCEPT RELATIONSHIPS / GRAPH -----------------
    @staticmethod
    def add_concept_relationship(rel: ConceptRelationship):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT id FROM concept_relationships
            WHERE session_id = ? AND lower(source_concept) = lower(?) AND lower(target_concept) = lower(?) AND relation_type = ?
        """, (rel.session_id, rel.source_concept, rel.target_concept, rel.relation_type))
        if cursor.fetchone():
            conn.close()
            return
        cursor.execute("""
            INSERT INTO concept_relationships (id, session_id, source_concept, target_concept, relation_type, evidence_timestamp, evidence_frame_id, confidence, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            rel.id, rel.session_id, rel.source_concept, rel.target_concept,
            rel.relation_type, rel.evidence_timestamp, rel.evidence_frame_id,
            rel.confidence, time.time()
        ))
        conn.commit()
        conn.close()

    @staticmethod
    def get_concept_relationships(session_id: str) -> List[ConceptRelationship]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM concept_relationships WHERE session_id = ? ORDER BY created_at ASC", (session_id,))
        rows = cursor.fetchall()
        conn.close()
        return [
            ConceptRelationship(
                id=r["id"], session_id=r["session_id"], source_concept=r["source_concept"],
                target_concept=r["target_concept"], relation_type=r["relation_type"],
                evidence_timestamp=r["evidence_timestamp"], evidence_frame_id=r["evidence_frame_id"],
                confidence=r["confidence"]
            ) for r in rows
        ]

    # ----------------- PROVIDER CONFIGURATIONS -----------------
    @staticmethod
    def list_provider_configs() -> List[Dict[str, Any]]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM provider_configurations ORDER BY CASE provider_name WHEN 'ollama' THEN 1 WHEN 'openai' THEN 2 WHEN 'gemini' THEN 3 WHEN 'claude' THEN 4 ELSE 5 END")
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]

    @staticmethod
    def get_active_provider_config() -> Optional[Dict[str, Any]]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM provider_configurations WHERE is_active = 1 LIMIT 1")
        row = cursor.fetchone()
        if not row:
            cursor.execute("SELECT * FROM provider_configurations WHERE provider_name = 'ollama' LIMIT 1")
            row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None

    @staticmethod
    def get_provider_config(provider_name: str) -> Optional[Dict[str, Any]]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM provider_configurations WHERE provider_name = ?", (provider_name,))
        row = cursor.fetchone()
        conn.close()
        return dict(row) if row else None

    @staticmethod
    def update_provider_config(provider_name: str, updates: Dict[str, Any], set_active: bool = False):
        conn = get_db_connection()
        cursor = conn.cursor()
        if set_active:
            cursor.execute("UPDATE provider_configurations SET is_active = 0")
            updates["is_active"] = 1
        updates["updated_at"] = time.time()
        set_clauses = [f"{k} = ?" for k in updates.keys()]
        values = list(updates.values()) + [provider_name]
        cursor.execute(f"UPDATE provider_configurations SET {', '.join(set_clauses)} WHERE provider_name = ?", tuple(values))
        conn.commit()
        conn.close()

    # ----------------- AGENT TASKS & ARTIFACT JOBS -----------------
    @staticmethod
    def log_agent_task(session_id: str, agent_name: str, task_type: str, input_summary: str, output_summary: str, status: str = "COMPLETED", duration_ms: int = 0) -> str:
        import uuid
        task_id = str(uuid.uuid4())
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO agent_tasks (id, session_id, agent_name, task_type, input_summary, output_summary, status, duration_ms, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (task_id, session_id, agent_name, task_type, input_summary[:300], output_summary[:500], status, duration_ms, time.time()))
        conn.commit()
        conn.close()
        return task_id

    @staticmethod
    def get_agent_tasks(session_id: str, limit: int = 40) -> List[Dict[str, Any]]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agent_tasks WHERE session_id = ? ORDER BY created_at DESC LIMIT ?", (session_id, limit))
        rows = cursor.fetchall()
        conn.close()
        return [dict(r) for r in rows]

    @staticmethod
    def add_artifact_job(session_id: str, artifact_type: str, title: str, file_path: str, download_url: str, preview_meta: dict, validation_report: dict) -> str:
        import uuid
        job_id = str(uuid.uuid4())
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO artifact_jobs (id, session_id, artifact_type, title, file_path, download_url, preview_meta, validation_report, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?)
        """, (job_id, session_id, artifact_type, title, file_path, download_url, json.dumps(preview_meta), json.dumps(validation_report), time.time()))
        conn.commit()
        conn.close()
        return job_id

    @staticmethod
    def get_artifact_jobs(session_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM artifact_jobs WHERE session_id = ? ORDER BY created_at DESC LIMIT ?", (session_id, limit))
        rows = cursor.fetchall()
        conn.close()
        res = []
        for r in rows:
            d = dict(r)
            d["preview_meta"] = json.loads(d.get("preview_meta") or "{}")
            d["validation_report"] = json.loads(d.get("validation_report") or "{}")
            res.append(d)
        return res
