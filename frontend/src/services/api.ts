import {
  LearningSession,
  ChatMessage,
  Concept,
  FrameCapture,
  TranscriptSegment,
  QuizQuestion,
  LearnerProfile,
  SystemStatus,
  TeacherMode
} from '../types';

const formatApiUrl = (raw: string): string => {
  if (!raw || !raw.trim()) {
    return 'https://transcript-agent-backend.onrender.com/api';
  }
  let url = raw.trim();

  // If internal Render service name was stored or passed without public domain
  if (
    url === 'transcript-agent-backend' ||
    url === 'http://transcript-agent-backend' ||
    url === 'https://transcript-agent-backend' ||
    url === 'transcript-agent-backend/api' ||
    url === 'http://transcript-agent-backend/api' ||
    url === 'https://transcript-agent-backend/api'
  ) {
    return 'https://transcript-agent-backend.onrender.com/api';
  }

  if (url.includes('transcript-agent-backend') && !url.includes('.onrender.com')) {
    url = url.replace('transcript-agent-backend', 'transcript-agent-backend.onrender.com');
  }

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  url = url.replace(/\/+$/, '');
  if (!url.endsWith('/api')) {
    url = `${url}/api`;
  }
  return url;
};

export const getApiBase = (): string => {
  // 1. Check custom localStorage override (incognito-safe)
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem('LEARNLENS_BACKEND_URL');
      if (saved && saved.trim()) {
        const trimmed = saved.trim();
        // Clear any old corrupted internal hostname
        if (
          trimmed === 'transcript-agent-backend' ||
          trimmed === 'https://transcript-agent-backend' ||
          trimmed === 'https://transcript-agent-backend/api'
        ) {
          window.localStorage.removeItem('LEARNLENS_BACKEND_URL');
        } else {
          return formatApiUrl(trimmed);
        }
      }
    } catch {
      // Safe fallback for strict privacy / incognito mode
    }
  }

  // 2. Direct static build-time environment variable (check if valid and not internal Render host)
  const buildTimeUrl = import.meta.env.VITE_API_URL;
  if (buildTimeUrl && typeof buildTimeUrl === 'string' && buildTimeUrl.trim()) {
    const trimmed = buildTimeUrl.trim();
    if (
      trimmed === 'transcript-agent-backend' ||
      trimmed === 'http://transcript-agent-backend' ||
      trimmed === 'https://transcript-agent-backend' ||
      trimmed === 'transcript-agent-backend/api' ||
      trimmed === 'https://transcript-agent-backend/api'
    ) {
      return 'https://transcript-agent-backend.onrender.com/api';
    }
    return formatApiUrl(trimmed);
  }

  // 3. Render cloud auto-detection: if hosted on *.onrender.com, route to matching -backend service
  if (typeof window !== 'undefined' && window.location && window.location.hostname) {
    const host = window.location.hostname;
    // e.g. transcript-agent-frontend.onrender.com -> transcript-agent-backend.onrender.com
    if (host.includes('.onrender.com')) {
      const backendHost = host.replace(/-frontend(\.[^.]+)?\.onrender\.com/, '-backend$1.onrender.com');
      return `https://${backendHost}/api`;
    }
  }

  // 4. Any external production host fallback (not localhost)
  if (
    typeof window !== 'undefined' &&
    window.location &&
    window.location.hostname &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return 'https://transcript-agent-backend.onrender.com/api';
  }

  // 5. Default for local development with Vite dev server proxy
  if (typeof window !== 'undefined') {
    return '/api';
  }
  return 'http://127.0.0.1:8000/api';
};

export const setBackendUrl = (url: string) => {
  if (typeof window !== 'undefined') {
    try {
      if (!url || !url.trim()) {
        window.localStorage.removeItem('LEARNLENS_BACKEND_URL');
      } else {
        window.localStorage.setItem('LEARNLENS_BACKEND_URL', url.trim());
      }
    } catch {
      // Safe fallback for strict privacy / incognito mode
    }
  }
};

export const getFrameImageUrl = (frameId: string): string => {
  return `${getApiBase()}/frames/${frameId}/image`;
};

export const getFrameThumbnailUrl = (frameId: string): string => {
  return `${getApiBase()}/frames/${frameId}/thumbnail`;
};

export const getExportDownloadUrl = (pathOrUrl: string): string => {
  if (!pathOrUrl) return '';
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const base = getApiBase(); // e.g. "https://transcript-agent-backend.onrender.com/api" or "/api"
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  if (cleanPath.startsWith('/api/')) {
    return `${base}${cleanPath.substring(4)}`;
  }
  return `${base}${cleanPath}`;
};

export const API_BASE = getApiBase();

export const getAuthToken = (): string | null => {
  if (typeof window !== 'undefined') {
    try {
      return window.localStorage.getItem('LEARNLENS_AUTH_TOKEN');
    } catch {
      return null;
    }
  }
  return null;
};

export const setAuthToken = (token: string | null) => {
  if (typeof window !== 'undefined') {
    try {
      if (token) {
        window.localStorage.setItem('LEARNLENS_AUTH_TOKEN', token);
      } else {
        window.localStorage.removeItem('LEARNLENS_AUTH_TOKEN');
        window.localStorage.removeItem('LEARNLENS_USER_PROFILE');
      }
    } catch {}
  }
};

export const getAuthHeaders = (extraHeaders: Record<string, string> = {}): Record<string, string> => {
  const token = getAuthToken();
  const headers: Record<string, string> = { ...extraHeaders };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

export const api = {
  // Authentication
  async authenticateGoogle(idToken: string): Promise<{ id: string; email: string; name: string; picture: string; token: string }> {
    const res = await fetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_token: idToken })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Authentication failed');
    }
    const data = await res.json();
    setAuthToken(data.token);
    try {
      window.localStorage.setItem('LEARNLENS_USER_PROFILE', JSON.stringify(data));
    } catch {}
    return data;
  },

  async getCurrentUser(): Promise<{ id: string; email: string; name: string; picture: string } | null> {
    const token = getAuthToken();
    if (!token) return null;
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) {
        setAuthToken(null);
        return null;
      }
      return await res.json();
    } catch {
      return null;
    }
  },

  getStoredUserProfile(): { id: string; email: string; name: string; picture: string } | null {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('LEARNLENS_USER_PROFILE');
        if (raw) return JSON.parse(raw);
      } catch {}
    }
    return null;
  },

  logoutUser() {
    setAuthToken(null);
  },

  // System Status & Demo
  async getSystemStatus(): Promise<SystemStatus> {
    const res = await fetch(`${API_BASE}/system/status`, {
      headers: getAuthHeaders()
    });
    return res.json();
  },

  async seedDemo(): Promise<{ status: string; session_id: string; message: string }> {
    const res = await fetch(`${API_BASE}/demo/seed`, { 
      method: 'POST',
      headers: getAuthHeaders()
    });
    return res.json();
  },

  // Sessions
  async listSessions(): Promise<LearningSession[]> {
    const res = await fetch(`${API_BASE}/sessions`, {
      headers: getAuthHeaders()
    });
    return res.json();
  },

  async getSession(id: string): Promise<LearningSession> {
    const res = await fetch(`${API_BASE}/sessions/${id}`);
    if (!res.ok) throw new Error('Session not found');
    return res.json();
  },

  async createSession(title: string, source_platform: string = 'Chrome Tab', source_url_or_title: string = 'Authorized Educational Source'): Promise<LearningSession> {
    const res = await fetch(`${API_BASE}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, source_platform, source_url_or_title }),
    });
    return res.json();
  },

  async updateSession(id: string, updates: Partial<LearningSession>): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    return res.json();
  },

  async deleteSession(id: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${id}`, { method: 'DELETE' });
    return res.json();
  },

  // Transcript
  async getTranscript(sessionId: string): Promise<TranscriptSegment[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/transcript`);
    return res.json();
  },

  // Frames
  async getFrames(sessionId: string): Promise<FrameCapture[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/frames`);
    return res.json();
  },

  getFrameImageUrl(frameId: string): string {
    return `${API_BASE}/frames/${frameId}/image`;
  },

  getFrameThumbnailUrl(frameId: string): string {
    return `${API_BASE}/frames/${frameId}/thumbnail`;
  },

  // Concepts
  async getConcepts(sessionId: string): Promise<Concept[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/concepts`);
    return res.json();
  },

  // Chat / AI Teacher
  async getChatHistory(sessionId: string): Promise<ChatMessage[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/chat`);
    return res.json();
  },

  async sendMessage(sessionId: string, message: string, mode: TeacherMode = 'simple', cross_session: boolean = false): Promise<ChatMessage> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, message, mode, cross_session }),
    });
    return res.json();
  },

  // Human Control Commands
  async sendCommand(sessionId: string, command: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, command }),
    });
    return res.json();
  },

  async pauseAgent(sessionId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/pause`, { method: 'POST' });
    return res.json();
  },

  async resumeAgent(sessionId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/resume`, { method: 'POST' });
    return res.json();
  },

  async stopAgent(sessionId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/stop`, { method: 'POST' });
    return res.json();
  },

  // Export generation
  async generatePPT(sessionId: string, style: string = 'teaching', slideCount: number = 8): Promise<{ status: string; filename: string; download_url: string }> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/generate-ppt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, style, slide_count: slideCount }),
    });
    const data = await res.json();
    if (data && data.download_url) {
      data.download_url = getExportDownloadUrl(data.download_url);
    }
    return data;
  },

  async generatePDF(sessionId: string, pdfType: 'teaching_report' | 'visual_pack'): Promise<{ status: string; filename: string; download_url: string }> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/generate-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, pdf_type: pdfType }),
    });
    const data = await res.json();
    if (data && data.download_url) {
      data.download_url = getExportDownloadUrl(data.download_url);
    }
    return data;
  },

  // Quiz & Practice
  async getQuizQuestions(sessionId: string): Promise<QuizQuestion[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/quiz`);
    return res.json();
  },

  async generateQuizQuestions(sessionId: string): Promise<{ status: string; count: number; questions: QuizQuestion[] }> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/quiz/generate`, {
      method: 'POST',
    });
    return res.json();
  },

  async createCustomQuiz(
    sessionId: string,
    conceptName: string,
    numQuestions: number,
    difficulty: string = 'MEDIUM'
  ): Promise<{ status: string; count: number; questions: QuizQuestion[] }> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/quiz/custom`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        concept_name: conceptName,
        num_questions: numQuestions,
        difficulty: difficulty,
      }),
    });
    return res.json();
  },

  async submitQuizAnswer(questionId: string, selectedOptionIndex: number): Promise<any> {
    const res = await fetch(`${API_BASE}/quiz/${questionId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selected_option_index: selectedOptionIndex }),
    });
    return res.json();
  },

  async importQuizPdf(sessionId: string, file: File): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/quiz/import`, {
      method: 'POST',
      body: formData,
    });
    return res.json();
  },

  // Learner Profile
  async getLearnerProfile(sessionId: string): Promise<LearnerProfile> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/learner-profile`);
    return res.json();
  },

  // Global Search & Pinning
  async search(query: string, sessionId?: string): Promise<{ concepts: any[]; transcripts: any[]; frames: any[] }> {
    const url = new URL(`${API_BASE}/search`);
    url.searchParams.set('q', query);
    if (sessionId) url.searchParams.set('session_id', sessionId);
    const res = await fetch(url.toString());
    return res.json();
  },

  async togglePin(itemType: string, itemId: string, isPinned: boolean): Promise<any> {
    const res = await fetch(`${API_BASE}/pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_type: itemType, item_id: itemId, is_pinned: isPinned }),
    });
    return res.json();
  },

  // Offline video import
  async importOfflineVideo(file: File, title?: string): Promise<{ status: string; session_id: string }> {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);
    const res = await fetch(`${API_BASE}/video/import`, {
      method: 'POST',
      body: formData,
    });
    return res.json();
  },

  // HyperIngest: Batch Multi-Video 10-15 Min Processing
  async hyperIngestVideos(files: File[], title?: string): Promise<{ status: string; session_id: string; total_videos: number }> {
    const formData = new FormData();
    files.forEach((f) => {
      formData.append('files', f);
    });
    if (title) formData.append('title', title);
    const res = await fetch(`${API_BASE}/video/hyper-ingest`, {
      method: 'POST',
      body: formData,
    });
    return res.json();
  },

  async getHyperIngestStatus(): Promise<{
    is_running: boolean;
    current_video_idx: number;
    total_videos: number;
    current_video_name: string;
    progress_pct: number;
    total_slides_captured: number;
    speed_multiplier: string;
    status_message: string;
    session_id: string | null;
  }> {
    const res = await fetch(`${API_BASE}/video/hyper-ingest/status`);
    return res.json();
  },

  async hyperIngestUrl(url: string, title?: string): Promise<{ status: string; session_id: string; message: string }> {
    const res = await fetch(`${API_BASE}/video/hyper-ingest-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, title }),
    });
    return res.json();
  },

  // 16:9 Video-Size Only Slide Exports
  async exportSlideOnlyPdf(sessionId: string, frameIds?: string[]): Promise<{ status: string; filename: string; download_url: string }> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/export/slide-pdf`, {
      method: 'POST',
      headers: frameIds ? { 'Content-Type': 'application/json' } : undefined,
      body: frameIds ? JSON.stringify({ frame_ids: frameIds }) : undefined,
    });
    const data = await res.json();
    if (data && data.download_url) {
      data.download_url = getExportDownloadUrl(data.download_url);
    }
    return data;
  },

  async exportSlideOnlyPptx(sessionId: string, frameIds?: string[]): Promise<{ status: string; filename: string; download_url: string }> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/export/slide-pptx`, {
      method: 'POST',
      headers: frameIds ? { 'Content-Type': 'application/json' } : undefined,
      body: frameIds ? JSON.stringify({ frame_ids: frameIds }) : undefined,
    });
    const data = await res.json();
    if (data && data.download_url) {
      data.download_url = getExportDownloadUrl(data.download_url);
    }
    return data;
  },

  // System Settings
  async getSystemSettings(): Promise<{
    fast_mode: boolean;
    default_llm_model: string;
    enable_live_vlm: boolean;
    enable_live_whisper: boolean;
    ollama_timeout_sec: number;
    installed_models: string[];
  }> {
    const res = await fetch(`${API_BASE}/system/settings`);
    return res.json();
  },

  async updateSystemSettings(settings: {
    fast_mode?: boolean;
    default_model?: string;
    enable_live_vlm?: boolean;
    enable_live_whisper?: boolean;
  }): Promise<{ status: string; settings: any }> {
    const res = await fetch(`${API_BASE}/system/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    return res.json();
  },

  // Unified Single-Active LLM Provider Switching
  async getProviders(): Promise<{
    active_provider: string;
    active_model: string;
    allow_ollama_fallback: boolean;
    providers: any[];
  }> {
    const res = await fetch(`${API_BASE}/providers`, { headers: getAuthHeaders() });
    return res.json();
  },

  async switchProvider(payload: {
    provider: 'ollama' | 'openai' | 'gemini' | 'claude';
    model_name?: string;
    api_key?: string;
    base_url?: string;
    allow_ollama_fallback?: boolean;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/providers/switch`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async checkProviderHealth(payload: {
    provider: 'ollama' | 'openai' | 'gemini' | 'claude';
    model_name?: string;
    api_key?: string;
    base_url?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/providers/health`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  // Capture Regions
  async getCaptureRegions(sessionId: string): Promise<any[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/regions`);
    return res.json();
  },

  async saveCaptureRegion(sessionId: string, region: {
    id?: string;
    label: string;
    x: number;
    y: number;
    width: number;
    height: number;
    capture_mode: string;
    is_active: boolean;
    is_paused: boolean;
  }): Promise<any> {
    const url = region.id
      ? `${API_BASE}/sessions/${sessionId}/regions/${region.id}`
      : `${API_BASE}/sessions/${sessionId}/regions`;
    const method = region.id ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(region),
    });
    return res.json();
  },

  async deleteCaptureRegion(sessionId: string, regionId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/regions/${regionId}`, { method: 'DELETE' });
    return res.json();
  },

  // Multi-Agent & Natural Voice Interaction
  async executeAgent(sessionId: string, payload: {
    query: string;
    mode?: TeacherMode;
    source?: 'text' | 'voice';
    confirm_action?: boolean;
    current_timestamp_sec?: number;
    active_frame_id?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/agent/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async sendVoiceInteraction(sessionId: string, payload: {
    transcript: string;
    confirm_action?: boolean;
    current_timestamp_sec?: number;
    active_frame_id?: string;
    voice_mode?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async getAgentTasks(sessionId: string): Promise<any[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/agent/tasks`);
    return res.json();
  },

  // Transcript Quality Diagnostics & Whisper Configuration
  async getTranscriptQuality(sessionId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/transcript-quality`);
    return res.json();
  },

  async recoverTranscriptEvent(sessionId: string, eventId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/transcript-quality/${eventId}/recover`, { method: 'POST' });
    return res.json();
  },

  async configureWhisper(model_size?: string, language?: string): Promise<any> {
    const res = await fetch(`${API_BASE}/system/whisper/configure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_size, language }),
    });
    return res.json();
  },

  // Knowledge Graph & Learning Strategy
  async getKnowledgeGraph(sessionId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/knowledge-graph`);
    return res.json();
  },

  async getLearningStrategy(sessionId: string): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/learning-strategy`);
    return res.json();
  },

  // NotebookLM-Style Artifact Studio
  async generateStudioArtifact(sessionId: string, payload: {
    artifact_type: string;
    style?: string;
    slide_count?: number;
    custom_focus?: string;
    time_window_minutes?: number;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/artifacts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (data && data.download_url) {
      data.download_url = getExportDownloadUrl(data.download_url);
    }
    return data;
  },

  async getArtifactJobs(sessionId: string): Promise<any[]> {
    const res = await fetch(`${API_BASE}/sessions/${sessionId}/artifacts/jobs`);
    return res.json();
  }
};
