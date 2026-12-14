<div align="center">

# LearnLens AI 2.0 — Agentic Multimodal Learning Companion

> **"Watch. Listen. Understand. Interact. Master."**

[![Python 3.10+](https://img.shields.io/badge/Python-3.10.11-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Faster-Whisper](https://img.shields.io/badge/ASR-Faster--Whisper-blueviolet?style=for-the-badge)](https://github.com/SYSTRAN/faster-whisper)
[![SQLite WAL](https://img.shields.io/badge/Database-SQLite%20WAL-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://sqlite.org/wal.html)

**LearnLens AI 2.0** transforms passive video lectures, live Google Meet classes, YouTube tutorials, and PDF slides into an intelligent, voice-first **AI Learning Command Center**. It observes user-authorized screen regions, transcribes continuous audio with anti-hallucination safeguards, aligns visual diagrams with spoken explanations, teaches across 12 pedagogical modes via a 7-agent orchestrator, and generates NotebookLM-grade study artifacts alongside classic ordered screenshot-only PPT/PDF decks.

</div>

---

## Live Deployments & Resources

| Resource | Endpoint / URL |
| :--- | :--- |
| **Live Web Application (Frontend)** | https://transcript-agent-frontend.onrender.com |
| **Live Backend API (FastAPI)** | https://transcript-agent-backend.onrender.com |
| **Interactive Swagger API Docs** | https://transcript-agent-backend.onrender.com/docs |
| **System Health & Diagnostics** | https://transcript-agent-backend.onrender.com/api/system/status |
| **GitHub Repository** | https://github.com/soham-092510/Transcript-Agent |
| **Prototype Video Walkthrough** | [`Prototype.mp4`](Prototype.mp4) |
| **Project Cover Visual** | [`LearnLens_AI_Cover_Image.jpg`](LearnLens_AI_Cover_Image.jpg) |
| **Architecture & Engineering Docs (`docs/`)** | [Full 20-Document Specification Index](docs/) |

---

## Table of Contents

1. [What's New in LearnLens AI 2.0](#whats-new-in-learnlens-ai-20)
2. [Core Capabilities](#core-capabilities)
3. [System Architecture & Multimodal Pipeline](#system-architecture--multimodal-pipeline)
4. [7-Agent Collaborative Orchestration](#7-agent-collaborative-orchestration)
5. [Intelligent Screen Region Capture & PPT Filtering](#intelligent-screen-region-capture--ppt-filtering)
6. [High-Accuracy Live Transcription Pipeline](#high-accuracy-live-transcription-pipeline)
7. [Single-Active Encrypted LLM Provider Engine](#single-active-encrypted-llm-provider-engine)
8. [Artifact Studio & Classic Selectable Screenshot PPT/PDF](#artifact-studio--classic-selectable-screenshot-pptpdf)
9. [AI Learning Command Center UI/UX](#ai-learning-command-center-uiux)
10. [Database Architecture (12 Tables in SQLite WAL)](#database-architecture-12-tables-in-sqlite-wal)
11. [REST API & WebSocket Reference](#rest-api--websocket-reference)
12. [Quickstart — Local & Cloud Setup](#quickstart--local--cloud-setup)
13. [Environment Variables & Configuration](#environment-variables--configuration)
14. [Chrome Manifest V3 Extension Setup](#chrome-manifest-v3-extension-setup)
15. [Repository Structure](#repository-structure)
16. [Security, Privacy & Verification](#security-privacy--verification)

---

## What's New in LearnLens AI 2.0

Recent releases upgraded every tier of the platform from a prototype transcription recorder to an integrated agentic learning companion:

- **AI Learning Command Center UI** across all 8 views (**Overview**, **Live**, **AI Teacher**, **Transcript**, **Slides**, **Knowledge**, **Practice**, **Artifacts**) featuring the cosmic cyan/slate glass theme, live glowing capture-region boundary, real-time Audio/Vision/OCR/Knowledge telemetry cards, interactive SVG **Knowledge Graph**, animated **AI Teacher Orb** (`idle`, `listening`, `thinking`, `speaking`, `error`), sidebar mastery gauge, floating bottom **Command Dock** (`Capture`, `Select Region`, `Focus Mode`, `Settings`), and full `@media (prefers-reduced-motion: reduce)` support.
- **Highlighted Screen Region Capture & `object-contain` Scaling** (`RegionSelectorOverlay.tsx`, `mediaCapture.ts`) allowing learners to draw, resize, move, pause, and delete rectangular capture regions so **only** clean educational content (slides, code, equations, whiteboards) is cropped locally before upload—excluding instructor webcams, sidebar chats, notifications, and ads.
- **Strict Transcription Accuracy Overhaul**:
  - Removed destructive WebSocket audio queue dropping (`_session_audio_worker` now processes all sequential audio chunks with queue capacity `24`).
  - Removed `!webSpeechIsActive` blocking so mixed Tab + Mic Web Audio streams always feed Whisper reliably while Web Speech drives real-time interim captions.
  - Upgraded browser WAV encoder to **3.0s chunks with 0.85s sliding overlap**, lower noise floor (`rms > 0.0007`), and up to **6x adaptive peak normalization** toward `0.70`.
  - Tuned `faster-whisper` decoding (`beam_size=2`, `best_of=2`, `vad_threshold=0.35`, `speech_pad_ms=250`, `repetition_penalty=1.08`, `no_repeat_ngram_size=5`) + 12-word suffix/offset-1 overlap stitching (`_deduplicate_overlap`) + recoverable loop/glitch quarantine (`TranscriptQualityService`).
- **Dual Presentation Engines (AI Studio + Classic Selectable Screenshot-Only)**:
  - **NotebookLM-Style AI Presentation Studio (`.pptx`)**: 9 layout templates, automated typography scaling, original Pillow educational diagrams (`diagram_service.py`), strict region-capture filtering when cropped regions exist, zero duplicate images, and programmatic slide layout QA.
  - **Classic Ordered Screenshot-Only PPT & PDF**: Restored 16:9 widescreen decks made directly from captured screenshots in exact chronological order, now enhanced with interactive **checkbox selection**, **`Region Crops Only` quick filter**, and **`<` / `>` slide reordering** in Artifact Studio.
- **Unified Single-Active LLM Provider Switcher & Credential Vault**: Switch cleanly between **Ollama**, **OpenAI GPT**, **Google Gemini**, and **Anthropic Claude** (one active engine at a time) protected by PBKDF2-SHA256 + SHA256-CTR + HMAC-SHA256 encrypted storage (`enc:v1:...`), live health validation, and masked key hints.

---

## Core Capabilities

| Pillar | Highlights |
| :--- | :--- |
| **Multimodal Perception** | Simultaneous capture of authorized Chrome tabs, windows, full displays, or custom cropped screen regions (`getDisplayMedia` + Web Audio 16kHz PCM mixer + `faster-whisper` + `dHash` scene change detection + OpenCV category classifier + Tesseract OCR). |
| **Voice-First AI Teacher** | Push-to-talk or opt-in hands-free conversation (`SpeechRecognition`), interruptible Web Speech TTS playback, animated `AITeacherOrb`, quick pedagogical commands (*"Explain this slide"*, *"Give a simpler example"*, *"Quiz me"*), and 12 tutoring modes. |
| **Hybrid Session-Scoped RAG** | Combines BM25 lexical scoring with 128-dimensional 3-gram cosine similarity, strict `session_id` isolation, deictic visual resolution (`active_frame_id`), and temporal window filtering (`time_window_minutes`). |
| **7-Agent Orchestration** | `OrchestratorAgent` coordinates `LearningContextAgent`, `LectureIntelligenceAgent`, `VisualIntelligenceAgent`, `PersonalTutorAgent`, `LearningStrategyAgent`, and `ArtifactGenerationAgent` with task deduplication, confirmation gates, and SQLite audit logs. |
| **Knowledge Graph & Mastery** | Tracks `concepts_grasped`, `weak_areas`, `practice_accuracy`, and `concept_relationships`, updating mastery dynamically on quiz answers and blocking off-topic/meta-prompt LLM leaks. |
| **HyperIngest & Video Import** | Accelerated keyframe & audio ingestion for pre-recorded videos (`.mp4`, `.mkv`, `.webm`, URLs via `yt-dlp`). |

---

## System Architecture & Multimodal Pipeline

```mermaid
flowchart TB
    subgraph Client["1. Browser Capture & Command Center UI (React 19 + TypeScript + Vite)"]
        UI["Command Center Views (Overview / Live / Teacher / Transcript / Slides / Knowledge / Practice / Artifacts)"]
        REGION["RegionSelectorOverlay (object-contain scaled boxes)"]
        VID["Region Cropper Canvas + Per-Region 16x9 Diff"]
        AUD["16kHz PCM Mixer (Tab Audio + Mic) + Peak Normalization + 0.85s Overlap"]
        WS_C["WebSocket Stream Client + Voice Companion"]
        UI --> REGION --> VID --> WS_C
        AUD --> WS_C
    end

    subgraph Perception["2. FastAPI Perception & Quality Pipeline"]
        WS_S["WebSocket Router (/ws/session/{id})"]
        WHISP["faster-whisper ASR (VAD + Beam Search=2)"]
        QUAL["TranscriptQualityService (Glitch/Loop Quarantine + Overlap Dedup)"]
        FRAME["ScreenshotService (Per-Region dHash + Low-Value Webcam/Blank Filter + OCR)"]
        WS_S -->|Sequential Queue maxsize=24| WHISP --> QUAL
        WS_S --> FRAME
    end

    subgraph Intelligence["3. Multi-Agent & Single-Provider Engine"]
        ORCH["OrchestratorAgent (6 Sub-Agents)"]
        PROV["ProviderManager (1 Active: Ollama / OpenAI / Gemini / Claude)"]
        VAULT["Encrypted Credential Vault (enc:v1 + HMAC)"]
        RAG["Hybrid BM25 + Subword Cosine Session RAG + Concept Graph"]
        PROV --- VAULT
        ORCH --> PROV
        ORCH --> RAG
    end

    subgraph Persistence["4. Persistence & Artifact Engines"]
        DB[("SQLite WAL DB (12 Session-Scoped Tables)")]
        PPT["PPT Studio (9 Layouts + Auto-Scaling + Classic Selectable Screenshot-Only)"]
        PDF["ReportLab Dual PDFs (Teaching Report / Visual Pack / 16:9 Slide-Only)"]
        DIAG["Pillow Concept Diagram Synthesizer"]
        QUAL --> DB
        FRAME --> DB
        RAG --> DB
        DB --> PPT
        DB --> PDF
        PPT --> DIAG
    end
```

### Tutoring & Multimodal Evidence Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant UI as Command Center / Voice Orb
    participant API as POST /api/sessions/{id}/agent/execute
    participant Orch as OrchestratorAgent
    participant Vis as VisualIntelligenceAgent
    participant Lec as LectureIntelligenceAgent
    participant RAG as Hybrid Session RAG
    participant LLM as Active Provider (Ollama / GPT / Gemini / Claude)

    Student->>UI: Says or asks "Explain this slide"
    UI->>API: Sends query + active_frame_id + timestamp
    API->>Orch: Classify intent & check deduplication
    Orch->>Vis: Extract OCR, category & visual context for active_frame_id
    Orch->>Lec: Fetch recent chronological lecture transcript context
    Orch->>RAG: Retrieve timestamped & visually aligned evidence (session-isolated)
    Orch->>LLM: Synthesize answer with strict source-provenance rules
    LLM-->>Orch: Grounded explanation + takeaways
    Orch->>API: Log agent_tasks & store ChatMessage with evidence cards
    API-->>UI: Return answer + speech_summary + pipeline_trace + citations
    UI-->>Student: Speak summary via AI Teacher Orb & show clickable frame evidence
```

---

## 7-Agent Collaborative Orchestration

Implemented in [`backend/app/services/agents_service.py`](backend/app/services/agents_service.py):

| Agent | Role & Deterministic Responsibilities |
| :--- | :--- |
| **`LearningContextAgent`** | Resolves active topic, active capture regions, active slide frame, and current session timestamp. |
| **`LectureIntelligenceAgent`** | Analyzes recent transcript windows, extracts key sentences, and correlates chronological lecture timeline entries. |
| **`VisualIntelligenceAgent`** | Inspects the active frame (`active_frame_id` or latest educational capture), surfacing OCR text and visual classification. |
| **`PersonalTutorAgent`** | Generates level-adapted responses across 12 pedagogical modes grounded in multimodal transcript + visual evidence. |
| **`LearningStrategyAgent`** | Evaluates `weak_areas`, quiz `practice_accuracy`, and recommends concrete next study actions. |
| **`ArtifactGenerationAgent`** | Builds AI Study Decks (`.pptx`), Revision Reports (`.pdf`), Concept Diagrams (`.png`), Flashcards, Concept Maps, and Formula Sheets. |
| **`OrchestratorAgent`** | Coordinates intent routing, in-flight task deduplication, consequential-action confirmation gates, agent collaboration traces (`pipeline_trace`), and execution logging into `agent_tasks`. |

---

## Intelligent Screen Region Capture & PPT Filtering

- **Multi-Mode Capture**: Supports **Browser Tab**, **App Window**, **Full Display**, and **Highlighted Rectangular Region(s)**.
- **Exact Coordinate Alignment**: [`RegionSelectorOverlay.tsx`](frontend/src/components/RegionSelectorOverlay.tsx) computes rendered video letterbox bounds so normalized `[x, y, width, height]` boxes align pixel-for-pixel across 16:9, 16:10, 21:9, and narrow windows, and syncs region deletions cleanly via `DELETE /api/sessions/{session_id}/regions/{region_id}`.
- **Local Cropping Privacy**: [`mediaCapture.ts`](frontend/src/services/mediaCapture.ts) evaluates visual diffs and crops frames locally to only active highlighted regions before transmitting JPEG frames over WebSocket.
- **Educational Frame Gate**: [`screenshot_service.py`](backend/app/services/screenshot_service.py) and [`vlm_provider.py`](backend/app/providers/vlm_provider.py) compute per-region 64-bit `dHash`, reject duplicate scenes and uniform/low-value camera frames (without overwriting `_last_seen` debounce timestamps on dropped blank frames), and classify frames as `SLIDE`, `DIAGRAM`, `CODE`, `TABLE`, `FORMULA`, `WHITEBOARD`, or `DEFINITION`.
- **Region-Locked AI Decks**: `_filter_clean_region_frames` in [`ppt_service.py`](backend/app/services/ppt_service.py) prioritizes captures taken inside highlighted regions (`region_id != None`) for AI Presentation Studio decks, excluding background chats or full-screen noise.

---

## High-Accuracy Live Transcription Pipeline

Engineered across [`mediaCapture.ts`](frontend/src/services/mediaCapture.ts), [`websocket.py`](backend/app/api/websocket.py), [`transcription_provider.py`](backend/app/providers/transcription_provider.py), [`transcript_quality_service.py`](backend/app/services/transcript_quality_service.py), and [`database.py`](backend/app/db/database.py):

```mermaid
flowchart LR
    A["Tab Audio + Mic Audio (Web Audio GainNode Mixer)"] --> B["3.0s Chunks + 0.85s Overlap + Peak Gain Normalization"]
    B --> C["Client Soft Noise Gate (rms > 0.0007)"]
    C --> D["WebSocket Sequential Audio Queue (maxsize=24, Zero Chunk Dropping)"]
    D --> E["PCM Acoustic Energy Pre-Gate (<1ms silence reject)"]
    E --> F["faster-whisper (Silero VAD 0.35, 250ms pad, beam_size=2)"]
    F --> G["TranscriptQualityService (Glitch/Loop Quarantine + Recoverable Events)"]
    G --> H["12-Word Suffix & Shifted Offset-1 Boundary Overlap Stitcher"]
    H --> I["Minute-Grouped SQLite Storage + Live Broadcast + Concept Extraction"]
```

**Key Safeguards Built & Verified**:
1. **No Dropped Continuous Speech**: `_session_audio_worker` processes every queued audio chunk in strict chronological order rather than discarding queued chunks during heavy CPU bursts.
2. **Tab + Mic Audio Mixing Without Blocking**: Browser Web Speech runs solely for zero-latency interim caption previews when PCM streaming is active, eliminating conflicts where mic-only Web Speech suppressed mixed tab-audio Whisper capture.
3. **Glitch & Hallucination Quarantine With Recovery**: Repeating Whisper loops (`"Thank you"` × N, `"rrrrr..."`, silence hallucinations) are intercepted, quarantined, and logged to `transcript_quality_events`. Legitimate 2x instructor emphasis (*"Learning rate controls step size. Learning rate controls step size."*) is preserved when acoustically supported, and any quarantined event can be restored with 1 click in **Transcript → Quality Filter**.

---

## Single-Active Encrypted LLM Provider Engine

Implemented in [`provider_manager.py`](backend/app/providers/provider_manager.py), [`llm_provider.py`](backend/app/providers/llm_provider.py), and [`security.py`](backend/app/core/security.py):

- **Strict Single-Active Model Rule**: Exactly one engine (`ollama`, `openai`, `gemini`, or `claude`) is active for inference at a time unless the user explicitly enables `allow_ollama_fallback`.
- **Live Health Check Before Switching**: Validates connectivity (`/api/tags` for Ollama; `/models` for OpenAI, Gemini, Anthropic) before changing the active provider. Missing or invalid API keys are rejected cleanly without mutating the active provider.
- **At-Rest Encrypted Credential Vault**: API keys are encrypted using PBKDF2-SHA256 derived keys + SHA256-CTR stream cipher + HMAC-SHA256 verification (`enc:v1:...`), never logged or returned in plaintext by `GET /api/providers`.
- **Proxy-Resilient Localhost Routing**: `Ollama` local requests automatically set `trust_env=False` in `httpx` so host HTTP/HTTPS proxies do not block `127.0.0.1:11434`.

---

## Artifact Studio & Classic Selectable Screenshot PPT/PDF

Inside **Artifacts** ([`StudyArtifacts.tsx`](frontend/src/components/StudyArtifacts.tsx)), learners have **two complementary export workflows**:

1. **AI Presentation Studio (.PPTX — NotebookLM Style)** ([`ppt_service.py`](backend/app/services/ppt_service.py)):
   - Plans structured educational outlines across **9 layouts** (`title_hero`, `visual_left_explanation_right`, `concept_hub`, `formula_breakdown`, `code_annotated`, `comparison_matrix`, `step_process`, `timeline_flow`, `revision_takeaways`).
   - Synthesizes original Pillow architecture/concept diagrams ([`diagram_service.py`](backend/app/services/diagram_service.py)) when visual slides are sparse, reframes spoken lecture points, auto-scales long titles/cards, enforces region-cropped image uniqueness, and outputs a programmatic `validation_report` + interactive slide preview.
2. **Classic Ordered Screenshot-Only PPT & PDF (Custom Select & Reorder)**:
   - Interactive thumbnail strip displays all captured frames in exact capture order (`timestamp_sec ASC`).
   - Learners can **select / unselect** individual screenshots, filter **`Select All`** or **`Region Crops Only`**, reorder slides via **`<` / `>`** arrows, and export a 16:9 widescreen **Normal Screenshot PPT (`.pptx`)** or **Screenshot PDF (`.pdf`)** preserving exact aspect ratios without stretching.
3. **Interactive Studio Extras** ([`artifact_studio_service.py`](backend/app/services/artifact_studio_service.py)):
   - One-click **Active Recall Flashcards** (flippable cards), **Concept Map** (interactive edges + high-res diagram asset), **Formula Sheet**, **Teaching Report PDF**, and **Visual Study Pack PDF**.

---

## AI Learning Command Center UI/UX

All 8 workspace views share a cohesive dark cosmic glass interface ([`index.css`](frontend/src/index.css)):

| Tab / Component | File | Experience & Controls |
| :--- | :--- | :--- |
| **Header & Telemetry** | [`HumanControlBar.tsx`](frontend/src/components/HumanControlBar.tsx) | Session title, source platform, live elapsed timer, Audio/Vision toggles, active LLM provider pill, Pause/Stop, Google Auth profile. |
| **Sidebar Navigation** | [`Sidebar.tsx`](frontend/src/components/Sidebar.tsx) | New Workspace launcher, 8-view nav, searchable session switcher, **Overall Mastery %** circular gauge, settings access. |
| **Overview** | [`SessionDashboard.tsx`](frontend/src/components/SessionDashboard.tsx) | Session hero telemetry, progress bar, shortcut tiles, pin-able grounded concept cards. |
| **Live** | [`ModernStudioLayout.tsx`](frontend/src/components/ModernStudioLayout.tsx) | Hero video viewport with cyan active-region boundary, **Highlight Slide Region** cropper, real Audio/Vision/OCR/Knowledge cards, **Captured Moments** carousel, **AI Teacher Orb** (`AITeacherOrb.tsx`), **Live Transcript**, interactive **Knowledge Graph** (`LiveKnowledgeGraph.tsx`), quick Artifact grid, and floating bottom **Command Dock** (`Capture`, `Select Region`, `Focus Mode`, `Settings`). |
| **Teacher** | [`ChatInterface.tsx`](frontend/src/components/ChatInterface.tsx) | Animated `AITeacherOrb`, 12 teaching-mode chips, grounded evidence cards with clickable timestamps & thumbnails, read-aloud TTS, speech input. |
| **Transcript** | [`TranscriptViewer.tsx`](frontend/src/components/TranscriptViewer.tsx) | Searchable timestamped transcript segments, TXT export, `Teach This` shortcut, recoverable **Quality Filter** diagnostics. |
| **Slides** | [`SlideCollection.tsx`](frontend/src/components/SlideCollection.tsx) | Visual category filters (`DIAGRAM`, `TABLE`, `CODE`, `SLIDE`, `FORMULA`, `DEFINITION`), `REGION CROP` badges, OCR previews, high-res modal. |
| **Knowledge** | [`LearnerProfileView.tsx`](frontend/src/components/LearnerProfileView.tsx) | Mastery metrics, Learning Strategy gap remediation (`Teach Again`), concept relationship edges, unified multimodal lecture timeline. |
| **Practice** | [`QuizPracticeModal.tsx`](frontend/src/components/QuizPracticeModal.tsx) | Ongoing grounded quizzes, custom topic/difficulty quiz creator, PDF quiz import, instant rationale feedback updating `LearnerProfile`. |
| **Artifacts** | [`StudyArtifacts.tsx`](frontend/src/components/StudyArtifacts.tsx) | NotebookLM Presentation planner & previewer, Classic Selectable/Reorderable Screenshot-Only PPT/PDF builder, Flashcards, Concept Map, Formula Sheet, PDF exports. |

---

## Database Architecture (12 Tables in SQLite WAL)

Initialized and migrated non-destructively in [`backend/app/db/database.py`](backend/app/db/database.py):

```mermaid
erDiagram
    SESSIONS ||--o{ TRANSCRIPT_SEGMENTS : contains
    SESSIONS ||--o{ FRAMES : captures
    SESSIONS ||--o{ CONCEPTS : defines
    SESSIONS ||--o{ CHAT_MESSAGES : records
    SESSIONS ||--o{ QUIZ_QUESTIONS : evaluates
    SESSIONS ||--|| LEARNER_PROFILES : tracks
    SESSIONS ||--o{ CAPTURE_REGIONS : defines
    SESSIONS ||--o{ TRANSCRIPT_QUALITY_EVENTS : audits
    SESSIONS ||--o{ CONCEPT_RELATIONSHIPS : connects
    SESSIONS ||--o{ AGENT_TASKS : logs
    SESSIONS ||--o{ ARTIFACT_JOBS : produces

    SESSIONS { string id PK string title string source_platform real duration_sec string status integer screenshot_count }
    TRANSCRIPT_SEGMENTS { string id PK string session_id FK real timestamp_start real timestamp_end text text text raw_text string quality_status string source_type }
    FRAMES { string id PK string session_id FK real timestamp_sec string p_hash text ocr_text string category string region_id real confidence string topic_label }
    CONCEPTS { string id PK string session_id FK string name text definition string exam_importance string evidence_timestamp }
    CHAT_MESSAGES { string id PK string session_id FK string sender text text string mode text evidence_json }
    QUIZ_QUESTIONS { string id PK string session_id FK text question text options_json integer correct_option_index integer user_answer_index string concept_tested }
    LEARNER_PROFILES { string session_id PK text concepts_grasped text weak_areas real practice_accuracy }
    CAPTURE_REGIONS { string id PK string session_id FK string label real x real y real width real height string capture_mode integer is_paused }
    TRANSCRIPT_QUALITY_EVENTS { string id PK string session_id FK text raw_text text cleaned_text string issue_type string action_taken }
    CONCEPT_RELATIONSHIPS { string id PK string session_id FK string source_concept string relation_type string target_concept string evidence_timestamp }
    AGENT_TASKS { string id PK string session_id FK string agent_name string intent string status integer duration_ms }
    ARTIFACT_JOBS { string id PK string session_id FK string artifact_type string file_path string download_url text validation_report_json }
    PROVIDER_CONFIGURATIONS { string provider_name PK string model_name text encrypted_api_key string api_key_hint string base_url integer is_active integer allow_ollama_fallback }
```

*(Session deletion explicitly purges all 12 session-scoped tables alongside on-disk screenshots and exports.)*

---

## REST API & WebSocket Reference

Base Prefix: `/api` (REST) | `/ws/session/{session_id}` (WebSocket)

### Key REST Endpoints ([`backend/app/api/endpoints.py`](backend/app/api/endpoints.py))

| Group | Method & Path | Description |
| :--- | :--- | :--- |
| **System & Auth** | `GET /api/system/status` | Ollama connectivity, Whisper readiness, OCR status, active provider & model. |
| | `POST /api/auth/google`, `GET /api/auth/me` | Google OAuth ID-token verification and HMAC session token retrieval. |
| | `GET/POST /api/system/settings`, `POST /api/system/whisper/configure` | Runtime tuning (`fast_mode`, `enable_live_whisper`, Whisper model/language). |
| **Sessions & Streams** | `POST/GET /api/sessions`, `GET/PATCH/DELETE /api/sessions/{id}` | Full lifecycle CRUD & cascading cleanup. |
| | `GET/POST /api/sessions/{id}/transcript` | Retrieve or ingest minute-grouped transcript segments. |
| | `GET/POST /api/sessions/{id}/frames`, `GET /api/frames/{fid}/image` | Visual frame storage, safe path-containment serving & thumbnails. |
| **Capture Regions** | `GET/POST /api/sessions/{id}/regions` | List or create user-drawn capture regions. |
| | `PUT/DELETE /api/sessions/{id}/regions/{rid}` | Resize/pause or delete a session-scoped capture region. |
| **Transcription QA** | `GET /api/sessions/{id}/transcript-quality` | Inspect quarantined/cleaned hallucination events & Whisper metadata. |
| | `POST /api/sessions/{id}/transcript-quality/{eid}/recover` | Restore a quarantined utterance back into the session transcript. |
| **Providers Vault** | `GET /api/providers`, `POST /api/providers/health`, `POST /api/providers/switch` | List masked statuses, test live connectivity, enforce single active engine. |
| **Agents, Voice & RAG** | `POST /api/sessions/{id}/agent/execute`, `GET /api/sessions/{id}/agent/tasks` | Run the 7-agent orchestrator and view collaboration logs. |
| | `POST /api/sessions/{id}/voice` | Voice turn ingestion returning `response`, `speech_summary`, `evidence`, & actions. |
| | `GET/POST /api/sessions/{id}/chat`, `GET /api/sessions/{id}/knowledge-graph`, `GET /api/sessions/{id}/learning-strategy` | Grounded tutoring chat, concept graph edges/timeline, & gap recommendations. |
| **Artifacts & Quizzes** | `POST /api/sessions/{id}/generate-ppt`, `POST /api/sessions/{id}/artifacts/generate` | NotebookLM AI Presentation Studio, Flashcards, Concept Maps, & Formula Sheets. |
| | `POST /api/sessions/{id}/export/slide-pptx`, `POST /api/sessions/{id}/export/slide-pdf` | Classic ordered 16:9 Screenshot-Only PPT & PDF (supports optional `frame_ids` selection/order). |
| | `POST /api/sessions/{id}/generate-pdf`, `GET /api/exports/{id}/{filename}` | Teaching Report PDF, Visual Pack PDF, and traversal-safe artifact downloads. |
| | `GET/POST /api/sessions/{id}/quiz/generate`, `POST /api/quiz/{qid}/submit` | Grounded quiz generation & mastery profile accuracy updates. |

### WebSocket Events (`/ws/session/{session_id}` — [`backend/app/api/websocket.py`](backend/app/api/websocket.py))

- **Client → Server**: `transcript_chunk`, `audio_chunk` (16kHz PCM WAV queued sequentially without drops), `frame_capture` (cropped JPEG + `region_id` + `force`), `session_stop`, `ping`.
- **Server → Client**: `transcript_received`, `transcript_quality_warning`, `frame_analyzed`, `frame_filtered`, `visual_context_updated`, `concepts_updated`, `pong`.

---

## Quickstart — Local & Cloud Setup

### 1. Local Installation (Windows / macOS / Linux)

**Prerequisites**: Python `3.10+`, Node.js `18+`, optional local [Ollama](https://ollama.com/) (e.g., `ollama pull qwen2.5:latest`) and optional Tesseract binary for native OCR.

```bash
# 1. Clone the repository
git clone https://github.com/soham-092510/Transcript-Agent.git
cd Transcript-Agent

# 2. Create & activate Python virtual environment (recommended)
python -m venv venv
# Windows:
.\venv\Scripts\activate
# macOS / Linux:
source venv/bin/activate

# 3. Install backend dependencies
pip install -r requirements.txt

# 4. Install frontend dependencies & build production assets
cd frontend
npm install
npm run build
cd ..

# 5. One-command launcher (seeds demo session, starts FastAPI :8000 & Vite :5173)
python run.py
```

Or launch directly using OS scripts:
- **Windows**: Double-click [`start_learnlens.bat`](start_learnlens.bat)
- **macOS / Linux**: `./start_learnlens.sh`

Or run backend & frontend in separate terminals:
```bash
# Terminal 1 — FastAPI Backend
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000

# Terminal 2 — Vite Frontend Dev Server
npm --prefix frontend run dev
```

### 2. Cloud Deployment ([`render.yaml`](render.yaml))

Push to `main` on GitHub to trigger Render Blueprint deployment:
- **Backend Web Service**: `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT` (Python `3.10.11`, health check `/api/system/status`, `WHISPER_MODEL=tiny.en` for Free/512MB tier).
- **Frontend Static Site**: `cd frontend && npm install && npm run build` publishing `frontend/dist` with SPA rewrite `/* -> /index.html`.

---

## Environment Variables & Configuration

Configured in [`backend/app/core/config.py`](backend/app/core/config.py):

| Variable | Default (Local) | Purpose |
| :--- | :--- | :--- |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Local Ollama endpoint (bypassed cleanly past host proxies via `trust_env=False`). |
| `DEFAULT_LLM_MODEL` | `qwen2.5:latest` | Default Ollama model used when Ollama is the active provider. |
| `WHISPER_MODEL` | `tiny.en` | Default faster-whisper model (`tiny.en`, `base.en`, `small.en`, `tiny`, `base`, `small`). |
| `WHISPER_LANGUAGE` | `en` | Transcription language code or `auto`. |
| `ENABLE_LIVE_WHISPER` | `true` | Enables live WebSocket Whisper transcription. |
| `ENABLE_LIVE_VLM` | `false` | Optional async Vision-Language model enrichment beyond fast OpenCV heuristics. |
| `FAST_MODE` | `true` | Low-latency fast deterministic synthesis safeguards on resource-constrained devices. |
| `ACTIVE_LLM_PROVIDER` | `ollama` | Initial active intelligence engine (`ollama`, `openai`, `gemini`, `claude`). |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | `""` | Optional server-side defaults; runtime keys configured in Settings are encrypted into SQLite using `SESSION_SECRET` / `data/.vault_key`. |
| `SESSION_SECRET` | `""` | Secret key for HMAC session tokens and encrypted credential vault. |
| `GOOGLE_CLIENT_ID` | `""` | Optional Google OAuth Client ID for user sign-in. |
| `ALLOWED_ORIGINS` | `""` | Comma-separated additional CORS origins beyond localhost and `*.onrender.com`. |
| `RATE_LIMIT_ENABLED` | `true` | Enables sliding-window rate limiter middleware (30/min heavy endpoints, 180/min general). |
| `VITE_API_URL` | `http://127.0.0.1:8000/api` | Frontend build-time backend API URL (`render.yaml` points to Render backend). |

---

## Chrome Manifest V3 Extension Setup

Located in [`extension/`](extension/):
1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select the [`extension/`](extension/) folder.
4. Click the **LearnLens AI Companion** icon to open Chrome's Side Panel (`sidepanel.html`), query the active session's agent orchestrator directly alongside YouTube/Coursera/Meet, or trigger slide/PDF actions.

---

## Repository Structure

```
Transcript Agent/
├── .gitignore
├── README.md
├── render.yaml                             # Render Blueprint (FastAPI Web + Vite Static)
├── requirements.txt                        # Pinned Python dependencies
├── run.py                                  # Master launcher & demo DB seeder
├── start_learnlens.bat                     # Windows quick launcher
├── start_learnlens.sh                      # Unix/macOS quick launcher
│
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                         # FastAPI entry point, CORS, security middleware
│   │   ├── api/
│   │   │   ├── endpoints.py                # All REST endpoints (sessions, regions, providers, agents, exports)
│   │   │   └── websocket.py                # Streaming WS handler + zero-drop sequential audio worker
│   │   ├── core/
│   │   │   ├── config.py                   # Runtime settings & directory paths
│   │   │   ├── security.py                 # Encrypted credential vault, HMAC tokens, Google token check
│   │   │   └── security_middleware.py      # Security headers & sliding-window rate limiter
│   │   ├── db/
│   │   │   └── database.py                 # SQLite WAL initialization, 12-table CRUD, overlap stitcher
│   │   ├── models/
│   │   │   └── schemas.py                  # Pydantic v2 models & enums
│   │   ├── providers/
│   │   │   ├── base.py                     # Provider base interfaces
│   │   │   ├── provider_manager.py         # Single-active LLM engine switcher & live health validator
│   │   │   ├── llm_provider.py             # Unified LLM routing + Ollama local proxy-bypass
│   │   │   ├── transcription_provider.py   # faster-whisper VAD/beam ASR & runtime model config
│   │   │   ├── vlm_provider.py             # OpenCV educational heuristics + VLM hooks
│   │   │   ├── ocr_provider.py             # Local OCR extraction
│   │   │   └── embedding_provider.py       # 128-dim subword semantic vector generator
│   │   └── services/
│   │       ├── agents_service.py           # 7 specialized agents & OrchestratorAgent
│   │       ├── transcript_quality_service.py # PCM energy gate, glitch/loop quarantine & recovery
│   │       ├── screenshot_service.py       # Region-scoped dHash deduplication & blank-frame guard
│   │       ├── knowledge_service.py        # Concept graph & unified multimodal timeline builder
│   │       ├── rag_service.py              # Hybrid BM25 + cosine session-isolated RAG
│   │       ├── teacher_service.py          # 12-mode grounded tutoring engine
│   │       ├── ppt_service.py              # 9-layout AI PPT Studio + Classic Ordered Screenshot PPT
│   │       ├── pdf_service.py              # Teaching Report, Visual Pack, & 16:9 Slide-Only PDFs
│   │       ├── diagram_service.py          # Original Pillow 1280x800 concept diagram generator
│   │       ├── artifact_studio_service.py  # Flashcards, concept maps, formula sheets & studio jobs
│   │       ├── quiz_service.py             # Grounded quiz generator, meta-leak filter, mastery tracker
│   │       ├── task_agent_service.py       # Pause/Resume/Stop state machine + fast deterministic commands
│   │       ├── hyper_ingest_service.py     # Accelerated video/course ingest pipeline
│   │       ├── video_import_service.py     # Local & yt-dlp video ingestion
│   │       └── demo_service.py             # Built-in cybersecurity demo module seeder
│   └── tests/
│       ├── test_api.py                     # REST API, exports, & session lifecycle tests
│       ├── test_hyper_ingest.py            # HyperIngest status & 16:9 slide export tests
│       ├── test_rag.py                     # Hybrid RAG retrieval & cross-session isolation tests
│       └── test_security_hardening.py      # Headers, HMAC tokens, path traversal, & rate-limit tests
│
├── frontend/
│   ├── package.json                        # React 19, Vite 8, Tailwind CSS, Lucide icons
│   ├── tsconfig.json / tsconfig.app.json
│   └── src/
│       ├── App.tsx                         # Main Command Center app state, WS, capture, & modals
│       ├── index.css                       # Cosmic glass tokens, animations, reduced-motion styles
│       ├── types/index.ts                  # Shared TypeScript interfaces
│       ├── services/
│       │   ├── api.ts                      # Typed REST API client
│       │   ├── mediaCapture.ts             # Display/region cropper, Web Audio mixer, normalized WAV stream
│       │   └── websocket.ts                # Reconnecting WebSocket client
│       └── components/
│           ├── AITeacherOrb.tsx            # Animated SVG/CSS AI companion orb
│           ├── LiveKnowledgeGraph.tsx      # Interactive orbital concept graph SVG panel
│           ├── ModernStudioLayout.tsx      # 3-column Live Command Center + floating Command Dock
│           ├── RegionSelectorOverlay.tsx   # object-contain aligned region drawer/resizer + live crop preview
│           ├── VoiceCompanionPanel.tsx     # Voice-first push-to-talk / hands-free companion
│           ├── SessionDashboard.tsx        # Overview metrics, shortcuts & concept cards
│           ├── ChatInterface.tsx           # 12-mode AI Teacher chat + evidence citations + TTS
│           ├── TranscriptViewer.tsx        # Searchable transcript + TXT export + quarantine recovery
│           ├── SlideCollection.tsx         # Filterable frame gallery + high-res OCR modal
│           ├── LearnerProfileView.tsx      # Mastery analytics, strategy gaps & multimodal timeline
│           ├── QuizPracticeModal.tsx       # Grounded quiz taker, custom quiz builder & PDF importer
│           ├── StudyArtifacts.tsx          # AI PPT Studio + Selectable/Reorderable Classic Screenshot PPT/PDF
│           ├── SettingsModal.tsx           # Single-active LLM engine switcher & Whisper settings
│           ├── HumanControlBar.tsx         # Header telemetry bar + Pause/Stop + Auth profile
│           ├── Sidebar.tsx                 # Workspace nav, session search & Overall Mastery ring
│           ├── AuthModal.tsx               # Google authentication modal
│           ├── AutoPilotModal.tsx          # HyperIngest & hands-free course control modal
│           ├── LiveCaptureStudio.tsx       # Classic capture helper view
│           ├── StartLearningModal.tsx      # New workspace creator
│           └── FormattedAnswer.tsx         # Structured markdown answer renderer
│
├── extension/
│   ├── manifest.json                       # Chrome Manifest V3 descriptor
│   ├── background.js / content.js
│   ├── popup.html / popup.js
│   └── sidepanel.html / sidepanel.js       # Side panel companion wired to agent orchestrator
│
├── tests/
│   ├── test_e2e_acceptance.py              # Real synthesized WAV -> Whisper E2E, region PPT, ZIP/image QA
│   ├── test_learnlens_20_systems.py        # Transcription QA, encrypted vault, agents & Studio tests
│   ├── test_live_transcription_fast.py     # Overlap dedup, in-memory WAV & minute upsert unit tests
│   ├── test_quiz_custom_generation.py      # Custom quiz size & concept grounding tests
│   ├── test_quiz_ongoing_concept.py        # Ongoing topic grounding & firewall cleanup tests
│   ├── test_teacher_any_topic.py           # General & exam mode tutor verification
│   └── test_teacher_gpt_queries.py         # Domain knowledge & PPT deck generation checks
│
├── docs/                                   # 20 Technical Architecture, SRS, UML, ERD & API docs + PDFs
└── scripts/
    └── generate_docs_pdf.py                # Compiles docs/*.md into publication PDFs
```

---

## Security, Privacy & Verification

### Privacy & Security Controls
- **Explicit Screen Capture Consent**: Browser `navigator.mediaDevices.getDisplayMedia` requires explicit user authorization; cropped regions never store or upload un-cropped screen pixels when regions are active.
- **Traversal-Safe Downloads**: `/api/exports/{session_id}/{filename}` and frame resolvers enforce `Path.resolve().is_relative_to(...)` containment.
- **No Secret Leakage**: Provider API keys are encrypted at rest and masked cleanly; `RateLimiterMiddleware` protects heavy AI endpoints; `SecurityHeadersMiddleware` attaches CSP, `X-Content-Type-Options`, `X-Frame-Options`, and referrer headers.

### Verification Commands

Run the core LearnLens 2.0, real-audio E2E acceptance, RAG, API, HyperIngest, and security hardening suites:

```bash
# 1. Backend & End-to-End Verification
python -u -m pytest tests/test_e2e_acceptance.py tests/test_learnlens_20_systems.py tests/test_live_transcription_fast.py tests/test_quiz_ongoing_concept.py backend/tests/ -v

# 2. Frontend TypeScript Check & Vite Production Build
npm --prefix frontend run build

# 3. Chrome Manifest V3 Extension Syntax & JSON Check
python -m json.tool extension/manifest.json
node --check extension/background.js
node --check extension/content.js
node --check extension/sidepanel.js
```

> **Documentation Index**: Full UML, Data Flow, SRS, Security, Testing, and Deployment guides are maintained in [`docs/`](docs/) and can be compiled into PDFs via `python scripts/generate_docs_pdf.py`.
