from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
import time
import uuid

class TaskState(str, Enum):
    IDLE = "IDLE"
    OBSERVING = "OBSERVING"
    PROCESSING = "PROCESSING"
    WAITING_FOR_USER = "WAITING_FOR_USER"
    PAUSED = "PAUSED"
    INTERRUPTED = "INTERRUPTED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"

class VisualCategory(str, Enum):
    TITLE = "TITLE"
    SLIDE = "SLIDE"
    DIAGRAM = "DIAGRAM"
    CODE = "CODE"
    TABLE = "TABLE"
    FORMULA = "FORMULA"
    WHITEBOARD = "WHITEBOARD"
    DEFINITION = "DEFINITION"
    EXAMPLE = "EXAMPLE"
    DEMO = "DEMO"
    CONFIGURATION = "CONFIGURATION"
    IMPORTANT = "IMPORTANT"
    LOW_VALUE = "LOW_VALUE"

class TeacherMode(str, Enum):
    SIMPLE = "simple"
    DETAILED = "detailed"
    EXAM = "exam"
    QUICK_REVISION = "quick_revision"
    EXAMPLE = "example"
    TEACH_FROM_SCRATCH = "teach_from_scratch"
    ACTIVE_RECALL = "active_recall"
    FLASHCARDS = "flashcards"
    PRACTICE_QUIZ = "practice_quiz"
    WEAK_AREAS = "weak_areas"
    COMPARE = "compare"
    ASK_ANYTHING = "ask_anything"

class PPTStyle(str, Enum):
    QUICK = "quick"
    DETAILED = "detailed"
    TEACHING = "teaching"
    EXAM = "exam"
    VISUAL = "visual"

# Transcript Segment
class TranscriptSegment(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    timestamp_start: float
    timestamp_end: float
    timestamp_formatted: str
    speaker: Optional[str] = "Instructor"
    text: str
    raw_text: Optional[str] = None
    quality_status: str = "CLEAN"
    source_type: str = "whisper"
    confidence: float = 0.95
    topic: Optional[str] = "General"
    associated_frame_id: Optional[str] = None

# Frame Capture
class FrameCapture(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    timestamp_sec: float
    timestamp_formatted: str
    image_path: str
    thumbnail_path: Optional[str] = None
    p_hash: Optional[str] = None
    ocr_text: str = ""
    visual_description: str = ""
    category: VisualCategory = VisualCategory.SLIDE
    importance_score: float = 0.5
    concepts: List[str] = []
    is_pinned: bool = False
    region_id: Optional[str] = None
    confidence: float = 0.85
    topic_label: Optional[str] = None

# Concept
class Concept(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    name: str
    definition: str
    simple_explanation: Optional[str] = None
    deep_explanation: Optional[str] = None
    evidence_timestamp: Optional[str] = None
    evidence_frame_id: Optional[str] = None
    related_concepts: List[str] = []
    exam_importance: str = "High"  # High, Medium, Low
    difficulty: str = "Medium"     # Beginner, Intermediate, Advanced
    confidence: float = 0.9
    is_pinned: bool = False

# Evidence Citation
class EvidenceItem(BaseModel):
    timestamp: str
    timestamp_sec: Optional[float] = None
    frame_id: Optional[str] = None
    thumbnail_url: Optional[str] = None
    quote: Optional[str] = None
    concept_name: Optional[str] = None

# Chat Message
class ChatMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    sender: str  # "user" | "assistant" | "system"
    text: str
    mode: Optional[TeacherMode] = TeacherMode.SIMPLE
    timestamp: float = Field(default_factory=time.time)
    evidence: List[EvidenceItem] = []
    is_pinned: bool = False

# Quiz Question
class QuizQuestion(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    question: str
    options: List[str]
    correct_option_index: int
    concept_tested: str
    relevant_timestamp: Optional[str] = None
    explanation: str
    user_answer_index: Optional[int] = None
    is_bookmarked: bool = False

# Learner Memory
class LearnerProfile(BaseModel):
    session_id: str
    concepts_viewed: List[str] = []
    concepts_grasped: List[str] = []
    concepts_struggling: List[str] = []
    questions_asked_count: int = 0
    pinned_count: int = 0
    practice_accuracy: float = 0.0
    weak_areas: List[str] = []
    notes_summary: str = ""

# Learning Session
class LearningSession(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    source_platform: str = "Chrome Tab"
    source_url_or_title: str = "Educational Source"
    created_at: float = Field(default_factory=time.time)
    updated_at: float = Field(default_factory=time.time)
    duration_sec: float = 0.0
    progress_pct: int = 0
    status: TaskState = TaskState.IDLE
    is_pinned: bool = False
    tags: List[str] = []
    topic_count: int = 0
    concept_count: int = 0
    screenshot_count: int = 0
    question_count: int = 0

# API Request/Response models
class GoogleAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=20, max_length=4096)

class AuthUserResponse(BaseModel):
    id: str
    email: str
    name: str
    picture: str = ""
    token: str

class CreateSessionRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    source_platform: Optional[str] = Field("Chrome Tab", max_length=60)
    source_url_or_title: Optional[str] = Field("Authorized Educational Tab", max_length=255)

class UpdateSessionRequest(BaseModel):
    title: Optional[str] = Field(None, max_length=120)
    is_pinned: Optional[bool] = None
    tags: Optional[List[str]] = None

class ChatRequest(BaseModel):
    session_id: str
    message: str = Field(..., min_length=1, max_length=4000)
    mode: TeacherMode = TeacherMode.SIMPLE
    cross_session: bool = False

class CommandRequest(BaseModel):
    session_id: str
    command: str = Field(..., min_length=1, max_length=500)

class PPTGenerateRequest(BaseModel):
    session_id: str
    style: PPTStyle = PPTStyle.TEACHING
    slide_count: int = Field(default=8, ge=1, le=30)
    custom_focus: Optional[str] = Field(None, max_length=255)

class PDFGenerateRequest(BaseModel):
    session_id: str
    pdf_type: str = Field("teaching_report", max_length=50)  # "visual_pack" or "teaching_report"

class PinItemRequest(BaseModel):
    item_type: str = Field(..., max_length=30)  # "concept" | "frame" | "message" | "segment"
    item_id: str = Field(..., max_length=100)
    is_pinned: bool = True

class CustomQuizRequest(BaseModel):
    concept_name: str = Field(..., min_length=1, max_length=120)
    num_questions: int = Field(default=5, ge=1, le=20)
    difficulty: Optional[str] = Field("MEDIUM", max_length=20)

class SystemStatusResponse(BaseModel):
    ollama_connected: bool
    ollama_models: List[str] = []
    whisper_available: bool
    ocr_available: bool
    active_session_id: Optional[str] = None
    current_task_state: TaskState = TaskState.IDLE
    system_load: Dict[str, Any] = {}
    active_provider: str = "ollama"
    active_model: str = "qwen2.5:latest"


# ----------------- LEARNLENS 2.0 SCHEMAS -----------------
class CaptureRegion(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    label: str = "Primary Slide Region"
    x: float = Field(0.0, ge=0.0, le=1.0)
    y: float = Field(0.0, ge=0.0, le=1.0)
    width: float = Field(1.0, gt=0.0, le=1.0)
    height: float = Field(1.0, gt=0.0, le=1.0)
    capture_mode: str = "region"  # "display" | "window" | "tab" | "region"
    is_active: bool = True
    is_paused: bool = False
    created_at: float = Field(default_factory=time.time)
    updated_at: float = Field(default_factory=time.time)

class CaptureRegionRequest(BaseModel):
    label: str = Field("Slide Region", max_length=80)
    x: float = Field(0.0, ge=0.0, le=1.0)
    y: float = Field(0.0, ge=0.0, le=1.0)
    width: float = Field(1.0, gt=0.01, le=1.0)
    height: float = Field(1.0, gt=0.01, le=1.0)
    capture_mode: str = Field("region", max_length=30)
    is_active: bool = True
    is_paused: bool = False

class ProviderSwitchRequest(BaseModel):
    provider: str = Field(..., pattern="^(ollama|openai|gemini|claude)$")
    model_name: Optional[str] = Field(None, max_length=120)
    api_key: Optional[str] = Field(None, max_length=512)
    base_url: Optional[str] = Field(None, max_length=255)
    allow_ollama_fallback: Optional[bool] = None
    auth_mode: Optional[str] = Field("api_key", max_length=30)

class AgentExecuteRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4000)
    mode: Optional[TeacherMode] = TeacherMode.SIMPLE
    source: str = Field("text", max_length=20)  # "voice" | "text"
    confirm_action: bool = False
    current_timestamp_sec: Optional[float] = None
    active_frame_id: Optional[str] = None

class VoiceInteractionRequest(BaseModel):
    transcript: str = Field(..., min_length=1, max_length=2000)
    confirm_action: bool = False
    current_timestamp_sec: Optional[float] = None
    active_frame_id: Optional[str] = None
    voice_mode: str = Field("push_to_talk", max_length=30)

class TranscriptQualityEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    raw_text: str
    cleaned_text: str
    issue_type: str
    severity: str = "medium"
    repetition_ratio: float = 0.0
    timestamp_sec: float = 0.0
    action_taken: str = "cleaned"
    recoverable: bool = True
    created_at: float = Field(default_factory=time.time)

class ConceptRelationship(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    session_id: str
    source_concept: str
    target_concept: str
    relation_type: str = "related_to"
    evidence_timestamp: Optional[str] = None
    evidence_frame_id: Optional[str] = None
    confidence: float = 0.85

class ArtifactGenerateStudioRequest(BaseModel):
    artifact_type: str = Field("ppt", max_length=40)  # "ppt" | "slide_pdf" | "teaching_report" | "visual_pack" | "flashcards" | "concept_map" | "revision_sheet" | "formula_sheet"
    style: PPTStyle = PPTStyle.TEACHING
    slide_count: int = Field(default=10, ge=3, le=25)
    custom_focus: Optional[str] = Field(None, max_length=255)
    time_window_minutes: Optional[int] = Field(None, ge=1, le=240)
    use_active_provider: bool = True

