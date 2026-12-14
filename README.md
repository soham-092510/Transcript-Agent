<div align="center">

# LearnLens AI 2.0 — Agentic Multimodal Learning Companion

> **"Watch. Listen. Understand. Interact. Master."**

> **Walkthrough Video Demo**: Watch [`Prototype.mp4`](Prototype.mp4) in this repository to see LearnLens AI's screen observation, live speech recognition, AI tutoring, and study deck synthesis in action.

[![Python 3.10.11](https://img.shields.io/badge/Python-3.10.11-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 8](https://img.shields.io/badge/Vite-8.3-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Faster-Whisper](https://img.shields.io/badge/ASR-Faster--Whisper-blueviolet?style=for-the-badge)](https://github.com/SYSTRAN/faster-whisper)
[![SQLite WAL](https://img.shields.io/badge/Database-SQLite%20WAL-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://sqlite.org/wal.html)

**LearnLens AI 2.0** is an agentic, multimodal, privacy-first personal AI learning platform. Rather than passively recording screens and dumping raw transcripts, LearnLens AI explicitly requests browser screen/audio sharing (`getDisplayMedia`), crops to user-highlighted lecture regions (`RegionSelectorOverlay`), captures mixed tab + microphone audio into a lossless-order WebSocket Whisper pipeline with anti-hallucination quarantine, fuses OCR slides with spoken explanations into a session-scoped hybrid knowledge graph, teaches naturally through voice and 12 pedagogical tutoring modes, and synthesizes both **NotebookLM-style multi-layout presentations** and **classic ordered screenshot-only PPT/PDF decks** with custom slide selection and reordering.

</div>

---

## Live Deployments & Quick Links

| Resource | URL / Path | Description |
| :--- | :--- | :--- |
| **Live Web App (Frontend)** | https://transcript-agent-frontend.onrender.com | Deployed Vite + React 19 Command Center SPA |
| **Live Backend API (FastAPI)** | https://transcript-agent-backend.onrender.com | Deployed FastAPI REST + WebSocket multimodal engine |
| **Interactive Swagger API Docs** | https://transcript-agent-backend.onrender.com/docs | OpenAPI 3 interactive API explorer |
| **System Health & Diagnostics** | https://transcript-agent-backend.onrender.com/api/system/status | Live Ollama, Whisper, OCR, and active provider status |
| **GitHub Repository** | https://github.com/soham-092510/Transcript-Agent | Full source repository with Render Blueprint (`render.yaml`) |
| **Demo Video Walkthrough** | [`Prototype.mp4`](Prototype.mp4) | End-to-end screen observation and study generation demo |
| **Cover Visual** | [`LearnLens_AI_Cover_Image.jpg`](LearnLens_AI_Cover_Image.jpg) | Architectural cover illustration |
| **Engineering Docs & PDFs** | [`docs/`](docs/) & [`docs/pdf/`](docs/pdf/) | 20 full technical specifications (SRS, SAD, UML, DFD, ERD, ADR) |

---

## Table of Contents

1. [What's New in LearnLens AI 2.0 (Changelog)](#1-whats-new-in-learnlens-ai-20)
2. [Core Product Capabilities](#2-core-product-capabilities)
3. [One-Paste Quickstart (Run Locally After `git clone`)](#3-one-paste-quickstart-run-locally-after-git-clone)
4. [High-Level Multimodal System Architecture](#4-high-level-multimodal-system-architecture)
5. [Complete System Diagrams (DFD 0/1/2, Class, Component, ERD, Sequences)](#5-complete-system-diagrams)
   - [5.1 Data Flow Diagram — Level 0 (Context Diagram)](#51-data-flow-diagram--level-0-context-diagram)
   - [5.2 Data Flow Diagram — Level 1 (Subsystem Deconstruction)](#52-data-flow-diagram--level-1-subsystem-deconstruction)
   - [5.3 Data Flow Diagram — Level 2 (Region Capture & Visual Perception Pipeline)](#53-data-flow-diagram--level-2-region-capture--visual-perception-pipeline)
   - [5.4 Data Flow Diagram — Level 2 (Audio Mixing, Whisper & Anti-Hallucination Pipeline)](#54-data-flow-diagram--level-2-audio-mixing-whisper--anti-hallucination-pipeline)
   - [5.5 Domain Model & Complete UML Class Diagram](#55-domain-model--complete-uml-class-diagram)
   - [5.6 System Component Architecture Diagram](#56-system-component-architecture-diagram)
   - [5.7 Complete 13-Table SQLite WAL Database ERD](#57-complete-13-table-sqlite-wal-database-erd)
   - [5.8 Sequence Flow A: Multi-Agent Voice/Text Tutoring & Citation Trace](#58-sequence-flow-a-multi-agent-voicetext-tutoring--citation-trace)
   - [5.9 Sequence Flow B: Highlighted Region Filtering & Dual PPT Generation](#59-sequence-flow-b-highlighted-region-filtering--dual-ppt-generation)
   - [5.10 Sequence Flow C: Encrypted Single-Active LLM Provider Switch](#510-sequence-flow-c-encrypted-single-active-llm-provider-switch)
6. [7-Agent Collaborative Orchestrator](#6-7-agent-collaborative-orchestrator)
7. [Intelligent Screen Region Capture & Educational Filtering](#7-intelligent-screen-region-capture--educational-filtering)
8. [High-Accuracy Live Transcription & Hallucination Quarantine](#8-high-accuracy-live-transcription--hallucination-quarantine)
9. [The 12 Pedagogical AI Teacher Modes](#9-the-12-pedagogical-ai-teacher-modes)
10. [Single-Active Encrypted LLM Provider Engine](#10-single-active-encrypted-llm-provider-engine)
11. [Dual Presentation & Study Artifact Studio](#11-dual-presentation--study-artifact-studio)
12. [AI Learning Command Center UI/UX](#12-ai-learning-command-center-uiux)
13. [Complete REST API & WebSocket Protocol Reference](#13-complete-rest-api--websocket-protocol-reference)
14. [Comprehensive Codebase Structure & Purpose of Every File](#14-comprehensive-codebase-structure--purpose-of-every-file)
15. [Environment Variables & Cloud Deployment (`render.yaml`)](#15-environment-variables--cloud-deployment-renderyaml)
16. [Chrome Manifest V3 Extension Guide](#16-chrome-manifest-v3-extension-guide)
17. [Privacy, Security & Academic Integrity Safeguards](#17-privacy-security--academic-integrity-safeguards)
18. [Complete Technical Documentation Library (`docs/`)](#18-complete-technical-documentation-library-docs)
19. [Automated Verification & Test Suites](#19-automated-verification--test-suites)

---

## 1. What's New in LearnLens AI 2.0

Recent releases delivered a full architectural, algorithmic, and UI transformation across the entire repository:

### Intelligence, Agents & Retrieval
- **7-Agent Orchestrator (`agents_service.py`)**: Replaced single-shot prompting with cooperating specialized agents (`LearningContextAgent`, `LectureIntelligenceAgent`, `VisualIntelligenceAgent`, `PersonalTutorAgent`, `LearningStrategyAgent`, `ArtifactGenerationAgent`, coordinated by `OrchestratorAgent`), full pipeline trace logging (`agent_tasks`), deictic slide resolution (*"explain this slide"*, *"that diagram"*), and confirmation gates for autonomous actions.
- **Knowledge Graph & Hybrid RAG (`knowledge_service.py`, `rag_service.py`)**: Added directed `concept_relationships` storage, unified multimodal timeline synthesis, and hybrid BM25 + 128-dimensional 3-gram cosine retrieval with strict per-session isolation and temporal window scoping (`time_window_minutes`).
- **Quiz Meta-Prompt Firewall (`quiz_service.py`)**: Fixed `submit_practice_answer` DB connection handling and filtered meta-prompt leak questions (e.g., *"What does the lecture progress say?"*) so quizzes strictly test subject-matter concepts.

### Capture, Vision & Dual Presentation Engines
- **Highlighted Screen Region Capture (`RegionSelectorOverlay.tsx`, `mediaCapture.ts`)**: Interactive rectangular draw/move/resize/pause/delete region overlay with exact `object-contain` video coordinate alignment across any screen aspect ratio (`16:9`, `16:10`, `21:9`), local pre-upload cropping, per-region 64-bit `dHash`, and session-scoped `DELETE /regions/{rid}`.
- **Dropped Blank-Frame Debounce Fix (`screenshot_service.py`)**: Prevented discarded `LOW_VALUE` blank/webcam frames from updating `_last_seen` debounce timestamps and inadvertently blocking immediately following educational slides.
- **NotebookLM AI Presentation Studio (`ppt_service.py`, `diagram_service.py`, `artifact_studio_service.py`)**:
  - 9 structured visual layouts (`title_hero`, `visual_left_explanation_right`, `concept_hub`, `formula_breakdown`, `code_annotated`, `comparison_matrix`, `step_process`, `timeline_flow`, `revision_takeaways`), programmatic typography scaling, original Pillow `1280x800` educational concept diagrams, strict region-cropped image isolation (`_filter_clean_region_frames`), zero duplicate binary images, and automated layout overflow QA (`validation_report`).
  - One-click Interactive **Flashcards**, **Concept Maps**, and **Formula Sheets**.
- **Classic Ordered Screenshot-Only PPT & PDF Restored (`StudyArtifacts.tsx`, `ppt_service.py`, `pdf_service.py`)**:
  - Restored full 16:9 widescreen decks made directly from captured screenshots in exact chronological order, preserving aspect ratios without stretching cropped regions.
  - Added interactive **thumbnail selection (`Select All`, `Region Crops Only`, `Clear`)** and **`<` / `>` custom slide reordering** backed by optional `frame_ids` on `POST /export/slide-pptx` and `POST /export/slide-pdf`.

### Transcription Accuracy & Hallucination Quarantine
- **Zero-Drop Audio Pipeline (`websocket.py`, `mediaCapture.ts`, `transcription_provider.py`, `transcript_quality_service.py`, `database.py`)**:
  - Removed destructive `while not queue.empty()` audio chunk discarding and raised session queue capacity to `24` so continuous speech never drops middle sentences.
  - Removed `!webSpeechIsActive` blocking of mixed Tab + Mic Whisper audio; kept Web Speech exclusively for instant interim captions when Web Audio PCM is active.
  - Increased audio capture to **3.0s** chunks with **0.85s sliding overlap**, softened noise gate (`rms > 0.0007 && peak > 0.0035`), and added up to **6x adaptive peak normalization** toward `0.70`.
  - Tuned `faster-whisper` decoding (`beam_size=2`, `best_of=2`, Silero VAD `threshold=0.35`, `speech_pad_ms=250`, `repetition_penalty=1.08`, `no_repeat_ngram_size=5`) and expanded `_deduplicate_overlap` to 12 trailing/leading words + offset-1 shift matching.
  - Added recoverable `transcript_quality_events` quarantine for Whisper filler/repetition loops (`"Thank you"` × N, `"rrrrr..."`) while preserving legitimate 2x teaching emphasis.

### AI Learning Command Center UI, Security & Provider Vault
- **AI Learning Command Center (`index.css`, `ModernStudioLayout.tsx`, `AITeacherOrb.tsx`, `LiveKnowledgeGraph.tsx`, `VoiceCompanionPanel.tsx`, and all 8 workspace views)**: Unified cosmic cyan/navy glass aesthetic across Overview, Live, Teacher, Transcript, Slides, Knowledge, Practice, and Artifacts with `prefers-reduced-motion` support and zero paid external animation dependencies.
- **Single-Active Encrypted LLM Provider Switcher (`provider_manager.py`, `SettingsModal.tsx`, `security.py`)**: One active engine at a time (`Ollama`, `OpenAI GPT`, `Google Gemini`, `Anthropic Claude`) with live health validation, PBKDF2-SHA256 + SHA256-CTR + HMAC-SHA256 encrypted credential vault (`enc:v1:...`), and localhost `trust_env=False` proxy-bypass for Ollama.
- **Security Hardening (`security_middleware.py`)**: Sliding-window rate limiting (`30/min` heavy endpoints, `180/min` general), traversal-safe export path containment (`is_relative_to`), strict Pydantic input bounds, and session-scoped resource authorization.

---

## 2. Core Product Capabilities

- **Auto Feature (Accelerated HyperIngest & Course AutoPilot)**: Non-linear keyframe extraction and ingestion for local videos or online course streams (`mp4`, `mkv`, `webm`, `yt-dlp` URLs) with real-time progress telemetry.
- **Universal Authorized Chrome Observation**: Captures YouTube, Coursera, Google Meet, Zoom Web, Udemy, Fortinet Training Institute, DeepLearning.AI, PDFs, or code editors strictly after explicit Chrome `getDisplayMedia` consent.
- **Smart Highlighted Region Cropping**: Restricts capture, OCR, visual analysis, and AI Presentation slides exclusively to the lecture slide box you draw—ignoring webcam feeds, chats, and notifications.
- **Mixed Tab + Microphone Speech Recognition**: Combines browser tab audio with user microphone in a 16kHz Web Audio `GainNode` mixer processed by local `faster-whisper`.
- **Voice-First Agentic Companion**: Push-to-talk or opt-in hands-free conversation driven by the animated `AITeacherOrb`, interruptible TTS, confirmation gates for heavy tasks, and 12 tutoring modes.
- **Dual Presentation & PDF Export Suite**: Generate AI-structured 9-template NotebookLM PPT decks, classic ordered & selectable Screenshot-Only 16:9 PPT/PDF decks, Teaching Report PDFs, Visual Study Pack PDFs, Flashcards, Concept Maps, and Formula Sheets.
- **Adaptive Quiz & Mastery Tracking**: Grounds practice questions in active session concepts/transcripts, flags meta-prompt/off-topic leaks, updates `concepts_grasped` & `weak_areas`, and adjusts `practice_accuracy`.
- **Instant Demo Evaluation**: Automatically seeds a complete cybersecurity lecture (`demo_cybersecurity_module_2`) on first run so all views, slides, quizzes, and exports can be explored immediately.

---

## 3. One-Paste Quickstart (Run Locally After `git clone`)

### Windows (PowerShell / Command Prompt)

```powershell
# 1. Clone and enter repository
git clone https://github.com/soham-092510/Transcript-Agent.git
cd Transcript-Agent

# 2. Create and activate Python virtual environment
python -m venv venv
.\venv\Scripts\activate

# 3. Install Python backend dependencies
pip install -r requirements.txt

# 4. Install frontend dependencies and build
cd frontend
npm install
npm run build
cd ..

# 5. Launch LearnLens AI (seeds DB, starts Backend :8000, Vite :5173 & opens browser)
python run.py
```

*Or simply double-click [`start_learnlens.bat`](start_learnlens.bat) in Windows Explorer.*

### macOS & Linux (Bash / Zsh)

```bash
# 1. Clone and enter repository
git clone https://github.com/soham-092510/Transcript-Agent.git
cd Transcript-Agent

# 2. Create and activate Python virtual environment
python3 -m venv venv
source venv/bin/activate

# 3. Install Python backend dependencies
pip install -r requirements.txt

# 4. Install frontend dependencies and build
cd frontend
npm install
npm run build
cd ..

# 5. Launch LearnLens AI (starts Backend :8000 & Frontend :5173)
python3 run.py
```

*Or execute `./start_learnlens.sh`.*

### Manual Two-Terminal Development Mode

```bash
# Terminal 1 — FastAPI Multimodal Backend (:8000)
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000

# Terminal 2 — Vite React Command Center Frontend (:5173 / :5174)
npm --prefix frontend run dev
```

### Local Service Endpoints

- **Command Center UI**: `http://localhost:5173` *(or next free Vite port such as `5174`)*
- **Built Static App via FastAPI**: `http://127.0.0.1:8000/app`
- **FastAPI Backend & Interactive Swagger Docs**: `http://127.0.0.1:8000/docs`
- **Health & Provider Status JSON**: `http://127.0.0.1:8000/api/system/status`

> **How to Observe Live Classes / Videos**:
> 1. Click **New Workspace** in the sidebar, enter a title & platform, and start observation.
> 2. In Chrome's picker, choose your **Chrome Tab**, **Window**, or **Screen**, enable **"Also share tab audio"**, and click **Share**.
> 3. Click **Highlight Slide Region (PPT Crop)** above the video player to draw a box tightly around the lecture slides or whiteboard so clutter, webcams, and sidebars stay excluded.

---

## 4. High-Level Multimodal System Architecture

```mermaid
flowchart TB
    subgraph L1["1. Browser Capture & Command Center Layer (React 19 + TypeScript + Vite)"]
        UI["Command Center Workspace (8 Views + Sidebar + Control Bar)"]
        REG["RegionSelectorOverlay (object-contain scaled selection boxes)"]
        CROP["Local Canvas Region Cropper + 16x9 Per-Region Visual Diff"]
        AUD["16kHz PCM Mixer (Tab Audio + Mic) + 3.0s / 0.85s Overlap + Peak Norm"]
        VOICE["VoiceCompanionPanel + AITeacherOrb (STT + Interruptible TTS)"]
        UI --> REG --> CROP
        AUD & VOICE --> WS_CLIENT["WebSocket & REST Client"]
        CROP --> WS_CLIENT
    end

    subgraph L2["2. FastAPI Perception & Quality Pipeline (/ws/session/{id})"]
        WS_SRV["WebSocket Stream Router (Sequential Audio Queue maxsize=24)"]
        PCM_G["PCM Acoustic Energy Pre-Gate (<1ms silence reject)"]
        WHISP["faster-whisper ASR (Silero VAD=0.35, beam_size=2, penalty=1.08)"]
        TQUAL["TranscriptQualityService (Glitch/Loop Quarantine + Recoverable Audit)"]
        FRAME_S["ScreenshotService (Per-Region 64-bit dHash + Blank Frame Guard)"]
        VLM_H["OpenCV Educational Heuristics + Optional VLM + Tesseract OCR"]
        WS_SRV --> PCM_G --> WHISP --> TQUAL
        WS_SRV --> FRAME_S --> VLM_H
    end

    subgraph L3["3. Agentic Reasoning, Hybrid RAG & Provider Vault"]
        ORCH["OrchestratorAgent (7 Cooperating Sub-Agents)"]
        PROV["ProviderManager (1 Active: Ollama / OpenAI / Gemini / Claude)"]
        VAULT["Encrypted Vault (PBKDF2-SHA256 + SHA256-CTR + HMAC)"]
        RAG["Hybrid Session RAG (BM25 + 128-dim 3-gram Cosine) + Concept Graph"]
        ORCH --> PROV --- VAULT
        ORCH --> RAG
    end

    subgraph L4["4. Persistence & Dual Artifact Synthesis Engines"]
        DB[("SQLite WAL Database (13 Tables + Session-Scoped Storage)")]
        PPT_AI["NotebookLM PPT Studio (9 Layouts + Pillow Diagrams + QA Validator)"]
        PPT_RAW["Classic Ordered Screenshot PPTX & 16:9 PDF (Custom Selection + Order)"]
        PDF_GEN["ReportLab PDFs (Teaching Report & Visual Study Pack)"]
        QUIZ_G["Quiz Service + Meta-Prompt Leak Filter + Mastery Profiler"]
        TQUAL & VLM_H --> DB
        RAG --> DB
        DB --> PPT_AI & PPT_RAW & PDF_GEN & QUIZ_G
    end
```

---

## 5. Complete System Diagrams

### 5.1 Data Flow Diagram — Level 0 (Context Diagram)

```mermaid
flowchart TD
    Human["Human Learner (Student / Researcher)"]
    BrowserSrc["Authorized Browser Source (Chrome Tab / Window / Screen / Mic)"]
    Ext["Chrome Manifest V3 Side Panel Extension"]
    LLAI["0. LearnLens AI 2.0 Core System"]

    BrowserSrc -->|"Cropped Video Regions & Mixed 16kHz Tab/Mic Audio"| LLAI
    Human -->|"Workspace Controls, Region Coordinates, Voice/Text Queries & API Keys"| LLAI
    Human -->|"Controls: Pause / Resume / Stop / Confirm / Quiz Answers"| LLAI
    Ext -->|"Side Panel Tutor Queries & Quick Artifact Commands"| LLAI

    LLAI -->|"Grounded AI Explanations, Evidence Citations & Voice TTS"| Human
    LLAI -->|"AI Presentation Studio Decks (9-Layout .pptx) + QA Report"| Human
    LLAI -->|"Classic Ordered Selectable Screenshot-Only .pptx & 16:9 .pdf"| Human
    LLAI -->|"Teaching Report PDF, Visual Pack PDF, Flashcards, Concept Maps & Formula Sheets"| Human
    LLAI -->|"Interactive Knowledge Graph & Weak-Area Remediation"| Human
    LLAI -->|"Side Panel Answers & Artifact Links"| Ext
```

### 5.2 Data Flow Diagram — Level 1 (Subsystem Deconstruction)

```mermaid
flowchart TD
    Human["Human Learner"]
    Source["Authorized Screen Region & Mixed Audio"]

    subgraph Stores["Session-Scoped Data Stores (SQLite WAL + Disk)"]
        D1[("D1: sessions & capture_regions")]
        D2[("D2: transcript_segments & quality_events")]
        D3[("D3: frames & on-disk JPEGs")]
        D4[("D4: concepts, concept_relationships & RAG vectors")]
        D5[("D5: learner_profiles, quiz_questions & agent_tasks")]
        D6[("D6: provider_configurations & artifact_jobs")]
    end

    Source -->|16kHz PCM Audio Chunks| P1["1.0 Sequential Audio & Whisper Pipeline"]
    Source -->|Region-Cropped JPEG Frames| P2["2.0 Region Visual Hash, Blank Filter & OCR"]
    P1 -->|Cleaned + Stitched Segments & Quarantine Audits| D2
    P2 -->|Educational Slides + OCR + Region Metadata| D3

    D2 & D3 --> P3["3.0 Knowledge Extractor & Graph Builder"]
    P3 -->|Concepts, Edges & Timelines| D4

    Human -->|Voice/Text Doubt + Mode| P4["4.0 7-Agent Orchestrator & Hybrid RAG"]
    D1 & D2 & D3 & D4 & D6 --> P4
    P4 -->|Grounded Response, Evidence & Speech Summary| Human
    P4 -->|Log Tasks & Doubts| D5

    Human -->|Artifact Config or Selected frame_ids| P5["5.0 Dual Artifact Studio (AI Studio + Classic Ordered PPT/PDF)"]
    D1 & D2 & D3 & D4 --> P5
    P5 -->|Save Metadata| D6
    P5 -->|"Downloadable .pptx / .pdf / .png / Flashcards"| Human

    Human -->|Answers / Quiz Request| P6["6.0 Assessment Coach & Mastery Profiler"]
    D4 --> P6
    P6 -->|Updated Mastery & Weak Areas| D5
    P6 -->|Rationales & Next Recommendations| Human

    Human -->|Switch Engine / Enter API Key| P7["7.0 Encrypted Single-Active Provider Vault"]
    P7 -->|Health Validated Config| D6
```

### 5.3 Data Flow Diagram — Level 2 (Region Capture & Visual Perception Pipeline)

```mermaid
flowchart LR
    V["Display Media Track"] --> BOX["Apply Normalized Region Box [x, y, w, h]"]
    BOX --> DIFF16["Downscale Crop to 16x9 Diff Canvas"]
    DIFF16 --> THUMB{"RGB Delta >= 2.2 or Forced?"}
    THUMB -->|No| SKIP_C["Skip Transmission (Zero Bandwidth Waste)"]
    THUMB -->|Yes| CROP["Crop & Encode JPEG Strictly Inside Region"]
    CROP --> DHASH["Compute 64-bit Perceptual dHash per (session, region)"]
    DHASH --> HAM{"Forced or (dt >= 0.9s & Hamming >= 4)?"}
    HAM -->|No| DROP_D["Drop Redundant Frame"]
    HAM -->|Yes| CV["OpenCV Edge/Color Heuristic Classifier"]
    CV --> LOW{"Educational Value? (Non-Blank / Non-LOW_VALUE)"}
    LOW -->|"No (Blank/Webcam) & !Forced"| DROP_LOW["Unlink Temp JPEGs (Preserve _last_seen!)"]
    LOW -->|Yes| SAVE_F["Save JPEG + Thumbnail -> Persist to frames + Async OCR & Concept Link"]
```

### 5.4 Data Flow Diagram — Level 2 (Audio Mixing, Whisper & Anti-Hallucination Pipeline)

```mermaid
flowchart LR
    TAB["Tab Audio Track"] & MIC["Microphone Track"] --> MIX["Web Audio GainNode Mixer (16kHz)"]
    MIX --> WIN["3.0s Sliding Window + 0.85s Trailing Overlap"]
    WIN --> GATE1{"rms > 0.0007 & peak > 0.0035?"}
    GATE1 -->|Silence| IDLE["Skip Client Encode"]
    GATE1 -->|Speech| NORM["Adaptive Peak Gain Normalization (up to 6x -> 0.70)"]
    NORM --> Q["WebSocket Audio Queue (maxsize=24, Sequential Order)"]
    Q --> GATE2{"Server 16-bit PCM rms >= 0.0005?"}
    GATE2 -->|Silence| IDLE2["Skip Whisper"]
    GATE2 -->|Speech| ASR["faster-whisper (Silero VAD=0.35, 250ms pad, beam=2, rep=1.08)"]
    ASR --> QUAL{"TranscriptQualityService Check"}
    QUAL -->|"Glitch (rrrrr) / Ack Loop (Thank you x N)"| QUAR["Quarantine -> Log to transcript_quality_events (Recoverable)"]
    QUAL -->|"Genuine 2x Emphasis / Clean"| STITCH["_deduplicate_overlap (12-word suffix / offset-1 shift)"]
    STITCH --> DB_M["Upsert Minute Transcript Segment + Broadcast WS Event"]
```

### 5.5 Domain Model & Complete UML Class Diagram

```mermaid
classDiagram
    direction TB

    class LearningSession {
        +String id
        +String title
        +String source_platform
        +String source_url_or_title
        +Float created_at
        +Float updated_at
        +Float duration_sec
        +Int progress_pct
        +TaskState status
        +Boolean is_pinned
        +List~String~ tags
        +Int concept_count
        +Int screenshot_count
        +Int question_count
    }

    class CaptureRegion {
        +String id
        +String session_id
        +String label
        +Float x
        +Float y
        +Float width
        +Float height
        +String capture_mode
        +Boolean is_active
        +Boolean is_paused
        +Float updated_at
    }

    class TranscriptSegment {
        +String id
        +String session_id
        +Float timestamp_start
        +Float timestamp_end
        +String timestamp_formatted
        +String speaker
        +String text
        +String raw_text
        +String quality_status
        +String source_type
        +Float confidence
        +String topic
        +String associated_frame_id
    }

    class TranscriptQualityEvent {
        +String id
        +String session_id
        +String raw_text
        +String cleaned_text
        +String issue_type
        +String severity
        +Float repetition_ratio
        +Float timestamp_sec
        +String action_taken
        +Boolean recoverable
    }

    class FrameCapture {
        +String id
        +String session_id
        +Float timestamp_sec
        +String timestamp_formatted
        +String image_path
        +String thumbnail_path
        +String p_hash
        +String ocr_text
        +String visual_description
        +VisualCategory category
        +Float importance_score
        +List~String~ concepts
        +String region_id
        +Float confidence
        +String topic_label
        +Boolean is_pinned
    }

    class Concept {
        +String id
        +String session_id
        +String name
        +String definition
        +String simple_explanation
        +String example
        +String exam_importance
        +String evidence_timestamp
        +Boolean is_pinned
    }

    class ConceptRelationship {
        +String id
        +String session_id
        +String source_concept
        +String relation_type
        +String target_concept
        +String evidence_timestamp
        +Float weight
    }

    class AgentTask {
        +String id
        +String session_id
        +String agent_name
        +String intent
        +String input_summary
        +String output_summary
        +String status
        +Int duration_ms
    }

    class ArtifactJob {
        +String id
        +String session_id
        +String artifact_type
        +String title
        +String file_path
        +String download_url
        +Dict validation_report
    }

    class ProviderConfiguration {
        +String provider_name
        +String display_name
        +String model_name
        +String encrypted_api_key
        +String api_key_hint
        +String base_url
        +Boolean is_active
        +Boolean allow_ollama_fallback
    }

    class QuizQuestion {
        +String id
        +String session_id
        +String question
        +List~String~ options
        +Int correct_option_index
        +Int user_answer_index
        +String concept_tested
        +String explanation
    }

    class LearnerProfile {
        +String session_id
        +List~String~ concepts_grasped
        +List~String~ concepts_struggling
        +List~String~ weak_areas
        +Int questions_asked_count
        +Float practice_accuracy
    }

    LearningSession "1" *-- "many" CaptureRegion : scopes
    LearningSession "1" *-- "many" TranscriptSegment : records
    LearningSession "1" *-- "many" TranscriptQualityEvent : audits
    LearningSession "1" *-- "many" FrameCapture : captures
    LearningSession "1" *-- "many" Concept : extracts
    LearningSession "1" *-- "many" ConceptRelationship : links
    LearningSession "1" *-- "many" AgentTask : logs
    LearningSession "1" *-- "many" ArtifactJob : exports
    LearningSession "1" *-- "many" QuizQuestion : assesses
    LearningSession "1" *-- "1" LearnerProfile : profiles
```

### 5.6 System Component Architecture Diagram

```mermaid
graph TD
    subgraph UI["Frontend Command Center (React 19 + TypeScript + Vite 8 + Tailwind)"]
        Sidebar["Sidebar & Mastery Ring"]
        Bar["HumanControlBar + Provider Pill"]
        Live["ModernStudioLayout (Hero + Telemetry + Carousel + Dock)"]
        Reg["RegionSelectorOverlay"]
        Orb["AITeacherOrb + VoiceCompanionPanel"]
        KG["LiveKnowledgeGraph SVG"]
        Dash["SessionDashboard (Overview)"]
        Chat["ChatInterface (12 Modes)"]
        Trans["TranscriptViewer + Quality Filter"]
        Slides["SlideCollection + High-Res Modal"]
        Learn["LearnerProfileView + Strategy"]
        Quiz["QuizPracticeModal"]
        Art["StudyArtifacts (AI Studio + Classic Screenshot Picker)"]
        Set["SettingsModal (Ollama / GPT / Gemini / Claude)"]
    end

    subgraph Ext["Chrome Extension (MV3)"]
        SP["sidepanel.js + background.js + content.js"]
    end

    subgraph API["FastAPI Backend Layer"]
        REST["REST Router (/api)"]
        WS["WebSocket Router (/ws/session/{id})"]
        SecMW["SecurityHeaders & RateLimiter Middleware"]
    end

    subgraph Services["Backend Services & Providers"]
        Ag["7-Agent Orchestrator"]
        PM["ProviderManager + Encrypted Vault"]
        Wh["LocalWhisperTranscriptionProvider"]
        TQ["TranscriptQualityService"]
        SS["ScreenshotService + VLM + OCR"]
        RAG["Hybrid RAG + KnowledgeService"]
        PPT["PPT Studio + Classic Ordered PPT"]
        PDF["ReportLab PDFs + Pillow Diagrams"]
        QZ["QuizService + TaskAgentService"]
    end

    subgraph Storage["Persistence Layer"]
        SQL[("SQLite WAL (data/learnlens.db)")]
        FS[("Session Screenshots & Exports (data/sessions/)")]
    end

    UI -->|REST / Fetch| SecMW --> REST
    UI -->|Bi-Directional Stream| WS
    Ext -->|REST| SecMW
    REST --> Ag & PM & RAG & PPT & PDF & QZ
    WS --> Wh --> TQ --> SQL
    WS --> SS --> SQL & FS
    Ag --> PM & RAG & PPT & PDF & QZ
    PPT & PDF --> FS
```

### 5.7 Complete 13-Table SQLite WAL Database ERD

```mermaid
erDiagram
    SESSIONS ||--o{ TRANSCRIPT_SEGMENTS : contains
    SESSIONS ||--o{ FRAMES : captures
    SESSIONS ||--o{ CONCEPTS : defines
    SESSIONS ||--o{ CHAT_MESSAGES : records
    SESSIONS ||--o{ QUIZ_QUESTIONS : evaluates
    SESSIONS ||--|| LEARNER_PROFILES : tracks
    SESSIONS ||--o{ CAPTURE_REGIONS : crops
    SESSIONS ||--o{ TRANSCRIPT_QUALITY_EVENTS : quarantines
    SESSIONS ||--o{ CONCEPT_RELATIONSHIPS : connects
    SESSIONS ||--o{ AGENT_TASKS : executes
    SESSIONS ||--o{ ARTIFACT_JOBS : generates

    SESSIONS {
        text id PK
        text title
        text source_platform
        real created_at
        real updated_at
        real duration_sec
        integer progress_pct
        text status
        integer concept_count
        integer screenshot_count
    }

    CAPTURE_REGIONS {
        text id PK
        text session_id FK
        text label
        real x
        real y
        real width
        real height
        text capture_mode
        integer is_active
        integer is_paused
        real updated_at
    }

    TRANSCRIPT_SEGMENTS {
        text id PK
        text session_id FK
        real timestamp_start
        real timestamp_end
        text timestamp_formatted
        text speaker
        text text
        text raw_text
        text quality_status
        text source_type
        real confidence
    }

    TRANSCRIPT_QUALITY_EVENTS {
        text id PK
        text session_id FK
        text raw_text
        text cleaned_text
        text issue_type
        text severity
        real repetition_ratio
        real timestamp_sec
        text action_taken
        integer recoverable
        real created_at
    }

    FRAMES {
        text id PK
        text session_id FK
        real timestamp_sec
        text timestamp_formatted
        text image_path
        text thumbnail_path
        text p_hash
        text ocr_text
        text visual_description
        text category
        real importance_score
        text concepts
        text region_id
        real confidence
        text topic_label
        integer is_pinned
    }

    CONCEPTS {
        text id PK
        text session_id FK
        text name
        text definition
        text simple_explanation
        text deep_explanation
        text example
        text evidence_timestamp
        text exam_importance
        integer is_pinned
    }

    CONCEPT_RELATIONSHIPS {
        text id PK
        text session_id FK
        text source_concept
        text relation_type
        text target_concept
        text evidence_timestamp
        real weight
    }

    CHAT_MESSAGES {
        text id PK
        text session_id FK
        text sender
        text text
        text mode
        real timestamp
        text evidence_json
        integer is_pinned
    }

    QUIZ_QUESTIONS {
        text id PK
        text session_id FK
        text question
        text options_json
        integer correct_option_index
        integer user_answer_index
        text concept_tested
        text relevant_timestamp
        text explanation
    }

    LEARNER_PROFILES {
        text session_id PK
        text concepts_grasped_json
        text concepts_struggling_json
        text weak_areas_json
        integer questions_asked_count
        real practice_accuracy
        text concepts_viewed_json
    }

    AGENT_TASKS {
        text id PK
        text session_id FK
        text agent_name
        text intent
        text input_summary
        text output_summary
        text status
        integer duration_ms
        real created_at
    }

    ARTIFACT_JOBS {
        text id PK
        text session_id FK
        text artifact_type
        text title
        text file_path
        text download_url
        text preview_meta_json
        text validation_report_json
        real created_at
    }

    PROVIDER_CONFIGURATIONS {
        text provider_name PK
        text display_name
        text model_name
        text encrypted_api_key
        text api_key_hint
        text base_url
        text capabilities_json
        integer is_active
        integer allow_ollama_fallback
        real updated_at
    }
```

### 5.8 Sequence Flow A: Multi-Agent Voice/Text Tutoring & Citation Trace

```mermaid
sequenceDiagram
    autonumber
    actor Learner
    participant Orb as VoiceCompanionPanel / AITeacherOrb
    participant API as POST /sessions/{id}/voice or /agent/execute
    participant Orch as OrchestratorAgent
    participant Vis as VisualIntelligenceAgent
    participant Lec as LectureIntelligenceAgent
    participant RAG as HybridSessionRAG
    participant Prov as Active LLM Engine
    participant DB as SQLite WAL

    Learner->>Orb: Speaks or clicks "Explain the current slide"
    Orb->>API: transcript, active_frame_id, current_timestamp_sec
    API->>Orch: execute(session_id, query, active_frame_id)
    Orch->>Vis: inspect_active_visual(session_id, active_frame_id)
    Orch->>Lec: analyze_recent_lecture(session_id)
    Vis-->>Orch: Slide OCR + Visual Category + Description
    Lec-->>Orch: Recent chronological speech context
    Orch->>RAG: retrieve_context(session_id, resolved_query, active_frame_id)
    RAG->>DB: Query session_id-isolated transcript_segments & frames
    RAG-->>Orch: Ranked multimodal evidence items
    Orch->>Prov: Prompt grounded strictly in observed evidence + provenance tags
    Prov-->>Orch: Structured pedagogical explanation
    Orch->>DB: Log ChatMessage + AgentTask execution trace
    API-->>Orb: Response text + speech_summary + pipeline_trace + clickable evidence
    Orb-->>Learner: Speaks summary (interruptible) & updates Orb state
```

### 5.9 Sequence Flow B: Highlighted Region Filtering & Dual PPT Generation

```mermaid
sequenceDiagram
    autonumber
    actor Learner
    participant UI as StudyArtifacts.tsx
    participant EP as FastAPI Export Router
    participant PPT as ppt_service.py
    participant Diag as diagram_service.py
    participant DB as SQLite WAL & Session Disk

    alt NotebookLM-Style AI Presentation Studio
        Learner->>UI: Clicks "Build Presentation & Preview"
        UI->>EP: POST /sessions/{id}/artifacts/generate (artifact_type="ppt")
        EP->>PPT: generate_presentation_with_report(...)
        PPT->>DB: Fetch frames, segments, concepts & concept_relationships
        PPT->>PPT: _filter_clean_region_frames() -> keep ONLY region_id frames if present, drop LOW_VALUE
        opt Sparse Visuals
            PPT->>Diag: render_concept_diagram_asset() (1280x800 Pillow PNG)
        end
        PPT->>PPT: Build 9-layout slide deck + auto-scale typography + _validate_presentation() QA
        PPT->>DB: Save .pptx + log ArtifactJob
        EP-->>UI: Download URL + preview_slides + validation_report
    else Classic Ordered Selectable Screenshot-Only PPT/PDF
        Learner->>UI: Selects/unselects thumbnails, reorders with < / >, clicks "Normal Screenshot PPT"
        UI->>EP: POST /sessions/{id}/export/slide-pptx { frame_ids: [...] }
        EP->>PPT: generate_slide_only_presentation(session_id, frame_ids)
        PPT->>DB: Resolve chosen frames in exact user order
        PPT->>PPT: Render 16:9 widescreen slides preserving aspect ratio (no stretching)
        EP-->>UI: Download .pptx directly in chosen order
    end
```

### 5.10 Sequence Flow C: Encrypted Single-Active LLM Provider Switch

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Modal as SettingsModal.tsx
    participant API as POST /api/providers/switch
    participant PM as ProviderManager
    participant Sec as security.py Vault
    participant Ext as Ollama / OpenAI / Gemini / Claude
    participant DB as provider_configurations

    User->>Modal: Selects Gemini/GPT/Claude/Ollama + enters API key + clicks Switch
    Modal->>API: { provider, model_name, api_key, allow_ollama_fallback }
    API->>PM: switch_provider(..., verify_live=True)
    alt Cloud Provider Missing Key
        PM-->>Modal: { switched: false, requires_credentials: true }
    else Validate Live Health First
        PM->>Sec: encrypt_secret(api_key) [PBKDF2 + SHA256-CTR + HMAC]
        PM->>Ext: GET /models (or Ollama /api/tags with trust_env=False)
        alt Invalid Credentials or Unreachable
            Ext-->>PM: HTTP 401/403 or Network Error
            PM-->>Modal: { switched: false, error } (active provider remains unchanged!)
        else HTTP 200 Validated
            PM->>DB: Set is_active=1 exclusively on chosen provider (single-active invariant)
            PM-->>Modal: { switched: true, active_provider, status (masked api_key_hint) }
        end
    end
```

---

## 6. 7-Agent Collaborative Orchestrator

Implemented in [`backend/app/services/agents_service.py`](backend/app/services/agents_service.py), LearnLens AI uses deterministic Python coordination paired with targeted LLM synthesis:

1. **`LearningContextAgent`**: Aggregates session metadata, latest active frame, latest transcript chunk, active capture regions, and current playback timestamp.
2. **`LectureIntelligenceAgent`**: Scans chronological `transcript_segments` (optionally scoped by `time_window_minutes`), extracts key sentences, and reads the multimodal lecture timeline.
3. **`VisualIntelligenceAgent`**: Inspects `active_frame_id` (falling back to the latest non-`LOW_VALUE` educational capture), surfacing OCR text, category, and visual description.
4. **`PersonalTutorAgent`**: Collaborates with both visual and lecture agents to resolve deictic queries (*"this slide"*, *"that diagram"*, *"give a simpler example"*) and invokes `teacher_service.teach(...)`.
5. **`LearningStrategyAgent`**: Reads `learner_profiles` and `concepts` to flag `weak_areas`, calculate quiz `practice_accuracy`, and synthesize actionable next study recommendations.
6. **`ArtifactGenerationAgent`**: Executes Studio PPT generation, Revision Notes PDF generation, and Pillow Concept Diagram creation (`create_diagram`) on request.
7. **`OrchestratorAgent`**: Performs regex/semantic intent classification, prevents concurrent duplicate tasks (`_in_flight`), enforces `confirm_action` before generating large decks via voice, records execution latency (`duration_ms`), and persists `pipeline_trace` to `agent_tasks`.

---

## 7. Intelligent Screen Region Capture & Educational Filtering

- **Multi-Surface Selection**: Supports `tab` (Browser Tab), `window` (Application Window), `display` (Full Monitor), and `region` (Custom Cropped Highlighted Boxes).
- **Exact Coordinate Math (`RegionSelectorOverlay.tsx`)**: Computes the rendered `<video>` letterboxed area using natural `videoWidth / videoHeight` (`object-contain`) so user-drawn boxes align cleanly across `16:9`, `16:10`, ultrawide, and compact laptop screens.
- **Zero Non-Region Leakage**: When one or more active unpaused regions are set, [`mediaCapture.ts`](frontend/src/services/mediaCapture.ts) computes `16x9` visual diffs and crops frames locally to those regions **before** Base64 JPEG encoding. Uncropped background windows, chats, or instructor webcams are never persisted or transmitted.
- **Persistence & Security Sync**: Deleted or reset regions sync immediately (`DELETE /api/sessions/{session_id}/regions/{region_id}`) with cross-session ownership checks (`WHERE id = ? AND session_id = ?`).
- **OpenCV Content-Aware Gate (`vlm_provider.py`, `screenshot_service.py`)**: Distinguishes rich `SLIDE`, `DIAGRAM`, `CODE`, `TABLE`, `FORMULA`, `WHITEBOARD`, and `DEFINITION` captures from uniform blank screens or camera flicker (`LOW_VALUE`), ensuring rejected low-value frames never trigger false debounce throttling on the very next real slide.

---

## 8. High-Accuracy Live Transcription & Hallucination Quarantine

Built across client acquisition, streaming, ASR, quality quarantine, and database stitching:

| Pipeline Stage | Configuration & Safeguard |
| :--- | :--- |
| **Client Web Audio Mixer** (`mediaCapture.ts`) | 16kHz mono `AudioContext` + dual `GainNode` mixer blending Chrome Tab Audio and Microphone without feedback (`silentGain = 0.0`). |
| **Chunk Windowing & Normalization** | **3.0s** active chunks with **0.85s trailing overlap**; noise floor **`rms > 0.0007` & `peak > 0.0035`**; adaptive peak normalization up to **6.0x** toward `0.70` so soft speakers/tabs remain clear. |
| **Source Conflict Removal** | Web Speech drives live zero-latency interim preview tickers (`Speaking now...`), while authoritative mixed PCM Whisper writes persisted segments whenever PCM audio is active. |
| **Zero-Drop WebSocket Queue** (`websocket.py`) | Sequential background worker per session (`asyncio.Queue(maxsize=24)`); intermediate speech chunks are never skipped or popped under load. |
| **Pre-Whisper Silence Gate** (`transcript_quality_service.py`) | In-memory 16-bit WAV RMS/peak check (`rms_norm >= 0.0005`, `peak_norm >= 0.003`) skips silent buffers in `<1ms`. |
| **Whisper Decoder Settings** (`transcription_provider.py`) | Default `tiny.en` (`base.en` / `small.en` / multilingual switchable in Settings), **`beam_size=2`**, **`best_of=2`**, `temperature=[0.0, 0.2]`, **Silero VAD (`threshold=0.35`, `min_silence_duration_ms=400`, `speech_pad_ms=250`)**, `repetition_penalty=1.08`, `no_repeat_ngram_size=5`, `no_speech_threshold=0.68`. |
| **Hallucination Quarantine & Recovery** | Collapses char glitches (`"rrrrr..."`), quarantines Whisper acknowledgement loops (`"Thank you"` × N, `"Thanks for watching"`), logs events into `transcript_quality_events` for **1-click recovery**, and preserves intentional **2x instructor repetition**. |
| **Boundary Stitching** (`database.py`) | `_deduplicate_overlap` matches up to **12 trailing/leading words** plus shifted `offset=1` partial-syllable boundary alignments. |

---

## 9. The 12 Pedagogical AI Teacher Modes

| # | Teacher Mode | Pedagogical Objective | Behavioral Strategy & Scaffolding | Bloom's Level |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Simple Mode** (`simple`) | Layman Intuition | Plain language, everyday metaphors, zero unnecessary jargon. | *Remember / Understand* |
| **2** | **Detailed Mode** (`detailed`) | Deep Technical Mastery | Architectural mechanisms, edge cases, system interactions. | *Understand / Analyze* |
| **3** | **Exam Focus** (`exam`) | Assessment Readiness | Crisp definitions, rule contrasts, common traps, scoring triggers. | *Apply / Evaluate* |
| **4** | **Quick Revision** (`quick_revision`) | Rapid Recap | High-yield executive bullets for pre-class or pre-exam review. | *Remember / Understand* |
| **5** | **Explain With Example** (`example`) | Concrete Grounding | Step-by-step real-world walkthrough showing how the mechanism operates. | *Apply / Analyze* |
| **6** | **Teach From Scratch** (`teach_from_scratch`) | First Principles | Assumes zero prior background and builds from intuition upward. | *Understand / Create* |
| **7** | **Active Recall** (`active_recall`) | Retrieval Practice | Prompts learner memory with targeted diagnostic recall checks. | *Remember / Apply* |
| **8** | **Flashcards** (`flashcards`) | Spaced Memory | Concise Front (Prompt) / Back (Core Definition & Trigger) cards. | *Remember* |
| **9** | **Practice Quiz** (`practice_quiz`) | Self-Evaluation | Grounded MCQs with immediate answer verification and rationales. | *Evaluate* |
| **10** | **Weak Areas** (`weak_areas`) | Gap Remediation | Focuses specifically on concepts missed during practice assessments. | *Analyze / Evaluate* |
| **11** | **Compare Concepts** (`compare`) | Contrastive Learning | Structured side-by-side comparison of mechanisms and trade-offs. | *Analyze* |
| **12** | **Ask Anything** (`ask_anything`) | Open Inquiry | Freeform conversation grounded in retrieved lecture evidence (marked if external). | *All Levels* |

---

## 10. Single-Active Encrypted LLM Provider Engine

Managed centrally via [`provider_manager.py`](backend/app/providers/provider_manager.py) and **SettingsModal**:

| Provider | Auth Method | Live Validation Endpoint | Default Model | Privacy & Security Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Ollama (Local)** | Local daemon URL | `GET {base_url}/api/tags` (`trust_env=False`) | `qwen2.5:latest` | 100% offline/local; immune to host HTTP proxy traps. |
| **OpenAI GPT** | Official API Key (`enc:v1:...`) | `GET https://api.openai.com/v1/models` | `gpt-4o-mini` | Encrypted at rest via PBKDF2-SHA256 + CTR + HMAC. |
| **Google Gemini** | Official API Key (`enc:v1:...`) | `GET https://generativelanguage.googleapis.com/v1beta/models` | `gemini-2.5-flash` | Key verified live via `x-goog-api-key` header before switch. |
| **Anthropic Claude** | Official API Key (`enc:v1:...`) | `GET https://api.anthropic.com/v1/models` | `claude-3-5-sonnet-latest` | Key verified with `anthropic-version: 2023-06-01` header. |

*Strictly **one** provider is marked `is_active = 1` in `provider_configurations` at any instant; keys never appear in plaintext logs, exports, extension scripts, or frontend bundles.*

---

## 11. Dual Presentation & Study Artifact Studio

### A. NotebookLM-Style AI Presentation Studio (`.pptx`)
Engineered in [`ppt_service.py`](backend/app/services/ppt_service.py) with [`diagram_service.py`](backend/app/services/diagram_service.py):
- **9 Distinct Visual Templates**:
  1. `title_hero` (Adaptive cover title/subtitle scaling + 3 learning objective cards)
  2. `visual_left_explanation_right` (Canva/NotebookLM split: unique visual left + synthesized spoken bullets + evidence footnote right)
  3. `concept_hub` (3-column concept breakdown cards with dynamic font scaling)
  4. `formula_breakdown` (Dark equation highlight box + interpretation notes)
  5. `code_annotated` (Syntax card + architectural annotations)
  6. `comparison_matrix` (Dual-column side-by-side contrast)
  7. `step_process` / `timeline_flow` (Connected chronological flow nodes)
  8. `revision_takeaways` (Numbered high-yield bullets + active recall prompt card)
- **Strict Region Filtering & QA Validation**: When region captures exist, `_filter_clean_region_frames` excludes full-screen clutter, deduplicates every image binary (verified zero duplicate SHA-256 media inside `.pptx` ZIPs), and runs `_validate_presentation()` checking shape bounds and minimum font sizes (`>= 10pt`).

### B. Classic Ordered Screenshot-Only PPT & PDF (Custom Select & Reorder)
Available right inside **Artifacts**:
- Displays an ordered horizontal strip of all captured session screenshots (`timestamp_sec ASC`).
- Toggle individual slides on/off, click **`Select All`**, **`Region Crops Only`**, or **`Clear`**, and reorder slides using **`<` / `>`** arrows.
- Exports clean 16:9 **`LearnLens_SlideDeck_16x9_*.pptx`** and **`LearnLens_SlideOnly_16x9_*.pdf`** matching exact user selection and order while preserving cropped image aspect ratios cleanly.

### C. Dual ReportLab PDFs & Interactive Artifacts
- **AI Teaching Report PDF** (`LearnLens_TeachingReport_*.pdf`): Structured concepts, definitions, mechanisms, and study takeaways.
- **Visual Study Pack PDF** (`LearnLens_VisualPack_*.pdf`): High-res visual slides annotated with OCR text and timestamps.
- **Interactive Studio Extras** (`artifact_studio_service.py`): Active Recall Flashcards, Concept Map diagrams, and Captured Formula Sheets.

---

## 12. AI Learning Command Center UI/UX

Designed around a unified deep-navy cosmic glass design system ([`index.css`](frontend/src/index.css)) across all 8 views:
- **Live Command Center (`ModernStudioLayout.tsx`)**: Hero screen viewport with pulsing cyan `Learning Region Active` perimeter, inline **Highlight Slide Region** cropper, 4 real-telemetry cards (**Audio**, **Vision**, **OCR**, **Knowledge**), **Captured Moments** carousel, **AI Teacher Orb** voice companion, **Live Transcript**, interactive orbital **Knowledge Graph**, **Artifact Studio** quick tiles, and floating bottom **Command Dock** (`Capture`, `Select Region`, `Focus Mode`, `Settings`).
- **Accessible Motion Engineering**: All glow, orb breathing/listening/thinking/speaking, and waveform animations run via pure GPU-friendly CSS/SVG keyframes with full `@media (prefers-reduced-motion: reduce)` fallbacks and zero paid animation libraries.
- **Cohesive Cross-Tab Experience**: **Overview**, **Live**, **Teacher**, **Transcript**, **Slides**, **Knowledge**, **Practice**, and **Artifacts** all share consistent typography, color semantics, and responsive breakpoints.

---

## 13. Complete REST API & WebSocket Protocol Reference

Base Prefix: `/api` | WebSocket: `/ws/session/{session_id}`

### REST API Endpoints ([`backend/app/api/endpoints.py`](backend/app/api/endpoints.py))

| Category | Endpoint | Method | Purpose |
| :--- | :--- | :--- | :--- |
| **Health & Auth** | `/api/system/status` | `GET` | Ollama, Whisper, OCR & active LLM status |
| | `/api/auth/google` | `POST` | Verify Google ID token & issue HMAC token |
| | `/api/auth/me` | `GET` | Return current authenticated user |
| | `/api/demo/seed` | `POST` | Re-seed built-in cybersecurity demo session |
| | `/api/system/settings` | `GET`, `POST` | View/update `fast_mode`, `enable_live_vlm`, `enable_live_whisper` |
| | `/api/system/whisper/configure` | `POST` | Switch Whisper model size / language at runtime |
| **Sessions & Media** | `/api/sessions` | `GET`, `POST` | List or create learning workspace sessions |
| | `/api/sessions/{id}` | `GET`, `PATCH`, `DELETE` | Fetch, update, or cascade-delete session across all 12 tables |
| | `/api/sessions/{id}/transcript` | `GET`, `POST` | Fetch grouped segments or ingest raw text segment |
| | `/api/sessions/{id}/frames` | `GET`, `POST` | List captured slides or upload multipart frame |
| | `/api/sessions/{id}/audio-chunk` | `POST` | HTTP fallback audio chunk upload for Whisper |
| | `/api/frames/{frame_id}/image`, `/thumbnail` | `GET` | Containment-verified slide JPEG & thumbnail serving |
| **Capture Regions** | `/api/sessions/{id}/regions` | `GET`, `POST` | List or create rectangular capture regions |
| | `/api/sessions/{id}/regions/{rid}` | `PUT`, `DELETE` | Update coordinates/pause state or delete region (session-scoped) |
| **Transcript QA** | `/api/sessions/{id}/transcript-quality` | `GET` | Inspect quarantined hallucination/glitch logs & Whisper config |
| | `/api/sessions/{id}/transcript-quality/{eid}/recover` | `POST` | Restore a quarantined utterance into the transcript |
| **LLM Providers** | `/api/providers` | `GET` | List masked statuses for Ollama, OpenAI, Gemini, Claude |
| | `/api/providers/health` | `POST` | Live connectivity/key test for a candidate provider |
| | `/api/providers/switch` | `POST` | Validate and atomically activate one LLM provider |
| **Agents, Voice & RAG** | `/api/sessions/{id}/agent/execute` | `POST` | Invoke 7-agent `OrchestratorAgent` with optional confirmation |
| | `/api/sessions/{id}/voice` | `POST` | Persist voice utterance & execute multimodal voice turn |
| | `/api/sessions/{id}/agent/tasks` | `GET` | View chronological multi-agent execution logs |
| | `/api/sessions/{id}/chat` | `GET`, `POST` | History & 12-mode grounded tutoring answer generation |
| | `/api/sessions/{id}/concepts` | `GET` | List extracted grounded session concepts |
| | `/api/sessions/{id}/knowledge-graph` | `GET` | Return concept graph nodes, edges & unified timeline |
| | `/api/sessions/{id}/learning-strategy` | `GET` | Return gap diagnostics & study recommendations |
| | `/api/search`, `/api/pin` | `GET`, `POST` | Hybrid RAG search & concept/frame/chat pinning |
| **Control & Video** | `/api/sessions/{id}/command`, `/pause`, `/resume`, `/stop` | `POST` | Human task control & fast deterministic command execution |
| | `/api/video/import`, `/hyper-ingest`, `/hyper-ingest-url` | `POST` | Local file upload & URL (`yt-dlp`) accelerated ingestion |
| | `/api/video/hyper-ingest/status` | `GET` | HyperIngest background job telemetry |
| **Artifacts & Quizzes** | `/api/sessions/{id}/generate-ppt`, `/artifacts/generate` | `POST` | NotebookLM AI PPT Studio, Flashcards, Concept Maps, Formulas |
| | `/api/sessions/{id}/artifacts/jobs` | `GET` | List artifact generation history & validation reports |
| | `/api/sessions/{id}/export/slide-pptx`, `/slide-pdf` | `POST` | Classic ordered screenshot-only PPTX/PDF (supports custom `frame_ids`) |
| | `/api/sessions/{id}/generate-pdf` | `POST` | Teaching Report PDF & Visual Study Pack PDF |
| | `/api/exports/{id}/{filename}` | `GET` | Path-traversal-guarded `.pptx`/`.pdf`/`.png` downloads |
| | `/api/sessions/{id}/quiz`, `/quiz/generate`, `/quiz/custom`, `/quiz/import` | `GET`, `POST` | Ongoing quizzes, custom difficulty quizzes, PDF quiz import |
| | `/api/quiz/{qid}/submit` | `POST` | Record answer & recalculate `LearnerProfile` mastery |
| | `/api/sessions/{id}/learner-profile` | `GET` | Fetch current learner mastery & weak areas |

### WebSocket Protocol (`/ws/session/{session_id}` — [`backend/app/api/websocket.py`](backend/app/api/websocket.py))

| Direction | Event Type | Payload Highlights |
| :--- | :--- | :--- |
| **Client → Server** | `transcript_chunk` | Live Web Speech fallback text (`<=4000` chars), `timestamp_sec`, `speaker`, `source_type` |
| | `audio_chunk` | Base64 16kHz PCM WAV (`<=6MB`), `timestamp_sec`, `speaker` -> sequential worker (`maxsize=24`) |
| | `frame_capture` | Base64 cropped JPEG (`<=12MB`), `timestamp_sec`, `force`, `region_id` |
| | `session_stop` / `ping` | Graceful observation stop / latency heartbeat |
| **Server → Client** | `transcript_received` | Committed `TranscriptSegment` + quality metadata |
| | `transcript_quality_warning` | Quarantine/clean notification (`issue_type`, `action`, `raw_preview`) |
| | `frame_analyzed` / `frame_filtered` | Persisted `FrameCapture` or duplicate/low-value drop notification |
| | `visual_context_updated` / `concepts_updated` | Updated active slide context & newly synthesized `Concept` list |

---

## 14. Comprehensive Codebase Structure & Purpose of Every File

```
Transcript Agent/
├── .gitignore                                # Excludes node_modules, dist, DB WAL files, .vault_key & scratch outputs
├── README.md                                 # Master engineering guide, diagrams, API specs & file documentation
├── render.yaml                               # Render Blueprint deploying FastAPI backend + Vite static frontend
├── requirements.txt                          # Core pinned Python runtime & ML dependencies
├── run.py                                    # Master cross-platform launcher (DB seed + Backend :8000 + Vite :5173)
├── start_learnlens.bat                       # Windows one-click batch launcher
├── start_learnlens.sh                        # macOS/Linux one-click bash launcher
├── LearnLens_AI_Cover_Image.jpg              # Project presentation cover art
├── Prototype.mp4                             # End-to-end LearnLens AI walkthrough video
│
├── backend/
│   ├── requirements.txt                      # Backend-scoped dependency mirror
│   ├── app/
│   │   ├── main.py                           # FastAPI bootstrap, CORS policy, SecurityHeaders & RateLimiter, SPA mounts
│   │   ├── api/
│   │   │   ├── endpoints.py                  # Full REST API router (sessions, regions, providers, agents, exports, quiz)
│   │   │   └── websocket.py                  # WebSocket connection manager, sequential audio worker & frame ingestor
│   │   ├── core/
│   │   │   ├── config.py                     # Settings, paths, Ollama/Whisper defaults & resource/latency thresholds
│   │   │   ├── security.py                   # PBKDF2-SHA256 + CTR + HMAC credential vault, Google auth, session tokens
│   │   │   └── security_middleware.py        # HTTP security headers & sliding-window IP rate limiting
│   │   ├── db/
│   │   │   └── database.py                   # SQLite WAL manager, 13-table schema migrations, CRUD, _deduplicate_overlap
│   │   ├── models/
│   │   │   └── schemas.py                    # Pydantic v2 domain models, enums (PPTStyle, VisualCategory, TeacherMode)
│   │   ├── providers/
│   │   │   ├── base.py                       # Abstract base interfaces for LLM, Transcription, VLM, OCR & Embeddings
│   │   │   ├── provider_manager.py           # Single-active LLM switcher (Ollama/OpenAI/Gemini/Claude) & health validator
│   │   │   ├── llm_provider.py               # Unified completion pipeline + Ollama proxy-bypass + fallback chain
│   │   │   ├── transcription_provider.py     # faster-whisper engine (Silero VAD=0.35, beam=2, runtime model config)
│   │   │   ├── vlm_provider.py               # OpenCV visual category heuristics & optional cloud/Ollama VLM analysis
│   │   │   ├── ocr_provider.py               # Tesseract local text extraction helper
│   │   │   └── embedding_provider.py         # Deterministic 128-dim character 3-gram semantic vector generator
│   │   └── services/
│   │       ├── agents_service.py             # 7 specialized agents (Context, Lecture, Visual, Tutor, Strategy, Artifact, Orchestrator)
│   │       ├── transcript_quality_service.py # Acoustic WAV energy pre-gate, loop/glitch quarantine & duplicate reconciliation
│   │       ├── screenshot_service.py         # Per-region dHash deduplication, blank-frame guard & async OCR enrichment
│   │       ├── knowledge_service.py          # Concept extractor, relationship graph & unified multimodal timeline
│   │       ├── rag_service.py                # Hybrid BM25 + semantic cosine RAG with strict session_id isolation
│   │       ├── teacher_service.py            # 12-mode pedagogical prompt builder & strict citation formatting
│   │       ├── ppt_service.py                # 9-layout AI PPT Studio (region-filtered + QA) & Classic Ordered Screenshot PPT
│   │       ├── pdf_service.py                # ReportLab Teaching Report, Visual Study Pack & 16:9 Slide-Only PDFs
│   │       ├── diagram_service.py            # Pillow 1280x800 concept flow/architecture PNG diagram generator
│   │       ├── artifact_studio_service.py    # Unified Studio orchestrator (PPT, Flashcards, Concept Map, Formula Sheet)
│   │       ├── quiz_service.py               # Grounded quiz builder, meta-leak filter, PDF importer & mastery updater
│   │       ├── task_agent_service.py         # Pause/Resume/Stop task state machine & <1ms deterministic status fast-path
│   │       ├── hyper_ingest_service.py       # Accelerated non-linear video/course ingestion service
│   │       ├── video_import_service.py       # Local video upload & remote yt-dlp stream fetcher
│   │       └── demo_service.py               # Built-in Fortinet NSE 2 sample module seeder for out-of-box evaluation
│   └── tests/
│       ├── test_api.py                       # REST endpoints, chat, PPT/PDF generation & resilience tests
│       ├── test_hyper_ingest.py              # HyperIngest status & 16:9 slide-only export endpoints tests
│       ├── test_rag.py                       # Session-scoped RAG relevance & cross-session leak prevention tests
│       └── test_security_hardening.py        # Security headers, HMAC tokens, path traversal & rate limiter tests
│
├── frontend/
│   ├── package.json                          # React 19, Vite 8, Tailwind CSS 3.4, Lucide icons (zero paid UI SDKs)
│   ├── index.html                            # App shell entry HTML
│   └── src/
│       ├── App.tsx                           # Root workspace controller, region deletion sync, WS events & modals
│       ├── index.css                         # Command Center dark cosmic theme, glowing cyan border & reduced-motion CSS
│       ├── types/index.ts                    # Shared TypeScript interfaces matching Pydantic schemas
│       ├── services/
│       │   ├── api.ts                        # Typed HTTP client for sessions, regions, providers, agents & exports
│       │   ├── mediaCapture.ts               # Browser screen/region cropper, 16kHz PCM mixer, 6x norm, 0.85s overlap WAV
│       │   └── websocket.ts                  # Resilient WebSocket client with heartbeats & typed event dispatch
│       └── components/
│           ├── AITeacherOrb.tsx              # Animated SVG/CSS AI companion orb (idle/listening/thinking/speaking/error)
│           ├── LiveKnowledgeGraph.tsx        # Interactive SVG concept network panel on Live Command Center
│           ├── ModernStudioLayout.tsx        # Primary Live Command Center (Hero + Telemetry + Carousel + Orb + Dock)
│           ├── RegionSelectorOverlay.tsx     # object-contain calibrated draw/move/resize region overlay & crop preview
│           ├── VoiceCompanionPanel.tsx       # Push-to-talk / hands-free voice agent UI (bar & command_orb modes)
│           ├── SessionDashboard.tsx          # Overview workspace with mastery progress, metrics, shortcuts & concepts
│           ├── ChatInterface.tsx             # 12-mode AI Teacher chat interface with TTS & evidence citations
│           ├── TranscriptViewer.tsx          # Searchable transcript viewer, TXT exporter & quarantine recovery drawer
│           ├── SlideCollection.tsx           # Category-filtered slide gallery, REGION CROP tags & high-res OCR modal
│           ├── LearnerProfileView.tsx        # Mastery dashboard, Strategy gap remediation & unified timeline
│           ├── QuizPracticeModal.tsx         # Grounded interactive quiz runner, custom quiz dialog & PDF quiz import
│           ├── StudyArtifacts.tsx            # AI PPT Studio previewer + Selectable/Reorderable Classic Screenshot PPT/PDF
│           ├── SettingsModal.tsx             # Unified 1-click single-active LLM switcher & Whisper model configurator
│           ├── HumanControlBar.tsx           # Top header with real elapsed duration, source badge, Pause/Stop & Auth
│           ├── Sidebar.tsx                   # Session navigator, search bar, Overall Mastery circular ring & shortcuts
│           ├── AuthModal.tsx                 # Google Sign-In dialog
│           ├── AutoPilotModal.tsx            # Accelerated course HyperIngest & AutoPilot control dialog
│           ├── LiveCaptureStudio.tsx         # Legacy capture helper layout
│           ├── StartLearningModal.tsx        # New workspace creation dialog
│           └── FormattedAnswer.tsx           # Structured educational markdown renderer
│
├── extension/                                # Chrome Manifest V3 Companion Extension
│   ├── manifest.json                         # MV3 permissions (sidePanel, activeTab, storage)
│   ├── background.js                         # Service worker lifecycle manager
│   ├── content.js                            # Course Auto-Next DOM helper (triggered explicitly by user)
│   ├── popup.html / popup.js                 # Quick extension launcher popup
│   └── sidepanel.html / sidepanel.js         # Side panel companion wired to orchestrator & Study Studio
│
├── tests/                                    # Root Real-Engine & Acceptance Test Suites
│   ├── test_e2e_acceptance.py                # Non-mocked Windows Speech WAV->Whisper, WS, region PPT & ZIP/media audit
│   ├── test_learnlens_20_systems.py          # Anti-hallucination, vault crypto, single-provider, multi-agent & Studio tests
│   ├── test_live_transcription_fast.py       # Overlap stitching, in-memory WAV & minute upsert tests
│   ├── test_quiz_custom_generation.py        # Arbitrary concept & custom quiz size tests
│   ├── test_quiz_ongoing_concept.py          # Topic grounding & contaminated quiz remediation tests
│   ├── test_teacher_any_topic.py             # Cross-domain & exam mode tutoring checks
│   └── test_teacher_gpt_queries.py           # General knowledge grounding & PPT deck generation checks
│
├── data/                                     # Local runtime SQLite DB & session screenshots/exports
│   └── sessions/demo_cybersecurity_module_2/ # Pre-seeded demo module
├── docs/                                     # 20 Complete Markdown Specs + compiled docs/pdf/*.pdf
└── scripts/
    └── generate_docs_pdf.py                  # Compiles docs/*.md into publication PDFs
```

---

## 15. Environment Variables & Cloud Deployment (`render.yaml`)

| Environment Variable | Default (Local) | Render Cloud (`render.yaml`) | Description |
| :--- | :--- | :--- | :--- |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | `http://localhost:11434` | Local Ollama endpoint (bypasses proxies with `trust_env=False`) |
| `DEFAULT_LLM_MODEL` | `qwen2.5:latest` | `qwen2.5:latest` | Default Ollama model tag |
| `WHISPER_MODEL` | `tiny.en` | `tiny.en` | Default faster-whisper model (runtime switchable to `base.en`/`small.en`) |
| `WHISPER_LANGUAGE` | `en` | `en` | Language tag or `auto` |
| `ENABLE_LIVE_WHISPER` | `true` | `"true"` | Toggle live WebSocket Whisper transcription |
| `ENABLE_LIVE_VLM` | `false` | `"false"` | Optional async VLM frame enrichment |
| `FAST_MODE` | `true` | `"true"` | Fast grounded response heuristics for CPU-constrained environments |
| `ACTIVE_LLM_PROVIDER` | `ollama` | `ollama` | Startup intelligence engine (`ollama`, `openai`, `gemini`, `claude`) |
| `OPENAI_API_KEY` | `""` | *(Optional)* | Server fallback key if not saved in Settings UI vault |
| `GEMINI_API_KEY` | `""` | *(Optional)* | Server fallback key if not saved in Settings UI vault |
| `ANTHROPIC_API_KEY` | `""` | *(Optional)* | Server fallback key if not saved in Settings UI vault |
| `SESSION_SECRET` | `""` | *(Auto-generated `data/.vault_key`)* | Key used for HMAC session signing and encrypted API key storage |
| `GOOGLE_CLIENT_ID` | `""` | *(Optional)* | Google Sign-In OAuth client identifier |
| `ALLOWED_ORIGINS` | `""` | *(Optional CSV)* | Extra allowed CORS origins alongside localhost and `*.onrender.com` |
| `RATE_LIMIT_ENABLED` | `true` | `true` | Sliding-window rate limiter middleware toggle |
| `VITE_API_URL` | `http://127.0.0.1:8000/api` | `https://transcript-agent-backend.onrender.com/api` | Frontend API base URL injected at Vite build time |

---

## 16. Chrome Manifest V3 Extension Guide

1. Open Google Chrome and visit `chrome://extensions/`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select [`extension/`](extension/).
4. Pin **LearnLens AI Companion** and open its **Side Panel** (`sidepanel.html`) while watching lectures on YouTube, Coursera, Udemy, or Google Meet to query the 7-agent tutor or trigger exports right beside your video.

---

## 17. Privacy, Security & Academic Integrity Safeguards

- **Explicit Permission Only**: Browser capture strictly uses `navigator.mediaDevices.getDisplayMedia`; LearnLens AI never accesses unauthorized tabs, browser cookies, or third-party account tokens.
- **Local Cropping Privacy**: When a highlighted capture region is active, pixels outside the region rectangle are cropped out before upload.
- **No Unofficial Account Scraping**: External LLMs (`OpenAI GPT`, `Google Gemini`, `Anthropic Claude`) integrate exclusively through official REST APIs using encrypted credentials (`enc:v1:...`), never browser session hijacking.
- **Traversal & Injection Guards**: Export downloads enforce `Path.resolve().is_relative_to(...)`; session IDs and input strings are length-bounded and sanitized; SQLite queries are parameterized.
- **One-Click Session Purge**: Deleting a session deletes its rows across all 12 session-scoped SQLite tables plus all saved screenshots and exports on disk.
- **Academic Integrity Guardrail**: Formative Quiz Practice provides concept-grounded explanations and gap remediation—never live graded test cheating automation.

---

## 18. Complete Technical Documentation Library (`docs/`)

Full engineering documentation exists in both Markdown (`docs/`) and compiled PDF (`docs/pdf/`):

| # | Specification Document | Markdown | Compiled PDF |
| :---: | :--- | :--- | :--- |
| **01** | Software Requirements Specification (SRS) | [View](docs/01_SOFTWARE_REQUIREMENTS_SPECIFICATION.md) | [PDF](docs/pdf/01_SOFTWARE_REQUIREMENTS_SPECIFICATION.pdf) |
| **02** | System Architecture Document (SAD) | [View](docs/02_SYSTEM_ARCHITECTURE_DOCUMENT.md) | [PDF](docs/pdf/02_SYSTEM_ARCHITECTURE_DOCUMENT.pdf) |
| **03** | Project Proposal | [View](docs/03_PROJECT_PROPOSAL.md) | [PDF](docs/pdf/03_PROJECT_PROPOSAL.pdf) |
| **04** | Class Diagram (Mermaid) | [View](docs/04_CLASS_DIAGRAM.md) | [PDF](docs/pdf/04_CLASS_DIAGRAM.pdf) |
| **05** | Use Case Diagram (Mermaid) | [View](docs/05_USE_CASE_DIAGRAM.md) | [PDF](docs/pdf/05_USE_CASE_DIAGRAM.pdf) |
| **06** | Data Flow Diagrams (DFD 0, 1, 2) | [View](docs/06_DATA_FLOW_DIAGRAMS.md) | [PDF](docs/pdf/06_DATA_FLOW_DIAGRAMS.pdf) |
| **07** | Sequence / Interaction Diagrams | [View](docs/07_SEQUENCE_INTERACTION_DIAGRAMS.md) | [PDF](docs/pdf/07_SEQUENCE_INTERACTION_DIAGRAMS.pdf) |
| **08** | Activity Diagram | [View](docs/08_ACTIVITY_DIAGRAM.md) | [PDF](docs/pdf/08_ACTIVITY_DIAGRAM.pdf) |
| **09** | Component Diagram | [View](docs/09_COMPONENT_DIAGRAM.md) | [PDF](docs/pdf/09_COMPONENT_DIAGRAM.pdf) |
| **10** | Deployment Diagram | [View](docs/10_DEPLOYMENT_DIAGRAM.md) | [PDF](docs/pdf/10_DEPLOYMENT_DIAGRAM.pdf) |
| **11** | Database ER Diagram | [View](docs/11_DATABASE_ER_DIAGRAM.md) | [PDF](docs/pdf/11_DATABASE_ER_DIAGRAM.pdf) |
| **12** | API Specification (REST & WebSockets) | [View](docs/12_API_SPECIFICATION.md) | [PDF](docs/pdf/12_API_SPECIFICATION.pdf) |
| **13** | Security & Privacy Design | [View](docs/13_SECURITY_AND_PRIVACY_DESIGN.md) | [PDF](docs/pdf/13_SECURITY_AND_PRIVACY_DESIGN.pdf) |
| **14** | Testing Strategy & Test Results | [View](docs/14_TESTING_STRATEGY_AND_RESULTS.md) | [PDF](docs/pdf/14_TESTING_STRATEGY_AND_RESULTS.pdf) |
| **15** | User Manual & Learning Guide | [View](docs/15_USER_MANUAL.md) | [PDF](docs/pdf/15_USER_MANUAL.pdf) |
| **16** | Developer Documentation | [View](docs/16_DEVELOPER_DOCUMENTATION.md) | [PDF](docs/pdf/16_DEVELOPER_DOCUMENTATION.pdf) |
| **17** | Installation & Setup Guide | [View](docs/17_INSTALLATION_GUIDE.md) | [PDF](docs/pdf/17_INSTALLATION_GUIDE.pdf) |
| **18** | Future Scope & Roadmap | [View](docs/18_FUTURE_SCOPE.md) | [PDF](docs/pdf/18_FUTURE_SCOPE.pdf) |
| **19** | Technical Decision Records (ADR-001 – 005) | [View](docs/19_TECHNICAL_DECISION_RECORDS.md) | [PDF](docs/pdf/19_TECHNICAL_DECISION_RECORDS.pdf) |
| **20** | Project Presentation Master Deck | [View](docs/20_PROJECT_PRESENTATION.md) | [PDF](docs/pdf/20_PROJECT_PRESENTATION.pdf) |

Recompile documentation PDFs anytime via:

```bash
python scripts/generate_docs_pdf.py
```

---

## 19. Automated Verification & Test Suites

The repository includes 47 automated tests across 11 suites plus frontend TypeScript/Vite and Chrome MV3 checks:

```bash
# 1. Core E2E Acceptance (Real Synthesized English WAV -> Whisper, Region PPT, ZIP/Image Audit),
#    2.0 Systems, Transcription Quality, RAG Isolation & Security Hardening
python -u -m pytest tests/test_e2e_acceptance.py tests/test_learnlens_20_systems.py tests/test_live_transcription_fast.py tests/test_quiz_ongoing_concept.py backend/tests/test_rag.py backend/tests/test_security_hardening.py -v

# 2. REST API, HyperIngest, Custom Quiz & Domain Tutor Suites
python -u -m pytest backend/tests/test_api.py backend/tests/test_hyper_ingest.py tests/test_quiz_custom_generation.py tests/test_teacher_any_topic.py tests/test_teacher_gpt_queries.py -v

# 3. Frontend TypeScript Type Check & Production Bundle
npm --prefix frontend run build

# 4. Chrome Extension Manifest & Script Syntax Validation
python -m json.tool extension/manifest.json
node --check extension/background.js
node --check extension/content.js
node --check extension/sidepanel.js
```
