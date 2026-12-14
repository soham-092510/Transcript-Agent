import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  Pause,
  Volume2,
  Maximize2,
  Settings as SettingsIcon,
  Subtitles,
  Mic,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Send,
  Bot,
  FileText,
  Layers,
  BrainCircuit,
  Eye,
  Presentation,
  Target,
  Crop,
  Focus,
  Camera,
  Search,
  Radio,
} from 'lucide-react';
import {
  LearningSession,
  FrameCapture,
  TranscriptSegment,
  Concept,
  ChatMessage,
  CaptureRegion,
} from '../types';
import { mediaCaptureManager } from '../services/mediaCapture';
import { getFrameImageUrl, getFrameThumbnailUrl, api } from '../services/api';
import { FormattedAnswer } from './FormattedAnswer';
import { RegionSelectorOverlay } from './RegionSelectorOverlay';
import { VoiceCompanionPanel } from './VoiceCompanionPanel';
import { LiveKnowledgeGraph } from './LiveKnowledgeGraph';

interface ModernStudioLayoutProps {
  session: LearningSession | null;
  isCapturing: boolean;
  onStartCapture: () => void | Promise<any>;
  onStopCapture: () => void;
  onForceCapture?: () => void;
  recentFrames: FrameCapture[];
  recentSegments: TranscriptSegment[];
  interimTranscript: string;
  interimWordTicker?: string;
  concepts: Concept[];
  chatMessages: ChatMessage[];
  isChatLoading: boolean;
  onSendMessage: (msg: string, mode?: any) => Promise<void>;
  onOpenSlidePreview: (frameId: string) => void;
  onNavigateTab: (tab: string) => void;
  onGeneratePPT: (style?: any, slideCount?: any) => void | Promise<any>;
  onGeneratePDF: (type: any) => void | Promise<any>;
  onTakeQuiz: () => void;
  captureMode?: 'display' | 'window' | 'tab' | 'region';
  onChangeCaptureMode?: (mode: 'display' | 'window' | 'tab' | 'region') => void;
  captureRegions?: CaptureRegion[];
  onChangeCaptureRegions?: (regions: CaptureRegion[]) => void;
  isMonitoringPaused?: boolean;
  onToggleMonitoringPause?: () => void;
  qualityWarningCount?: number;
  onOpenSettings?: () => void;
  onVoiceTurnCompleted?: (res: any) => void;
}

export const ModernStudioLayout: React.FC<ModernStudioLayoutProps> = ({
  session,
  isCapturing,
  onStartCapture,
  onStopCapture,
  onForceCapture,
  recentFrames,
  recentSegments,
  interimTranscript,
  interimWordTicker = '',
  concepts,
  chatMessages,
  isChatLoading,
  onSendMessage,
  onOpenSlidePreview,
  onNavigateTab,
  onGeneratePPT,
  onTakeQuiz,
  captureMode = 'tab',
  onChangeCaptureMode = () => {},
  captureRegions = [],
  onChangeCaptureRegions = () => {},
  isMonitoringPaused = false,
  onToggleMonitoringPause = () => {},
  qualityWarningCount = 0,
  onOpenSettings,
  onVoiceTurnCompleted,
}) => {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [inputQuestion, setInputQuestion] = useState('');
  const [showRegionEditor, setShowRegionEditor] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [transcriptFilter, setTranscriptFilter] = useState('');
  const [showFullThread, setShowFullThread] = useState(false);
  const [artifactBusy, setArtifactBusy] = useState<string | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const transcriptScrollRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const carouselRef = useRef<HTMLDivElement>(null);

  // Re-attach live screen stream cleanly when capture starts OR region selector mounts
  useEffect(() => {
    if (isCapturing && videoPreviewRef.current) {
      const stream = mediaCaptureManager.getMediaStream();
      if (stream) {
        videoPreviewRef.current.srcObject = stream;
        videoPreviewRef.current.play().catch(e => console.warn('Video preview play note:', e));
      }
    }
  }, [isCapturing, showRegionEditor]);

  useEffect(() => {
    if (recentFrames.length > 0) {
      setActiveSlideIndex(recentFrames.length - 1);
    }
  }, [recentFrames.length]);

  useEffect(() => {
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTop = transcriptScrollRef.current.scrollHeight;
    }
  }, [recentSegments, interimTranscript]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, isChatLoading]);

  const activeFrame =
    recentFrames[activeSlideIndex] ||
    (recentFrames.length > 0 ? recentFrames[recentFrames.length - 1] : null);

  const displayFrames = recentFrames;
  const activeRegionCount = captureRegions.filter(r => !r.is_paused).length;
  const regionCapturedCount = recentFrames.filter(f => Boolean(f.region_id) && f.category !== 'LOW_VALUE').length;
  const ocrReadyCount = recentFrames.filter(f => Boolean(f.ocr_text && f.ocr_text.trim().length > 3)).length;

  const latestAssistantMsg = [...chatMessages]
    .reverse()
    .find(m => m.sender === 'assistant')?.text;

  const filteredSegments = recentSegments.filter(
    s =>
      !transcriptFilter.trim() ||
      s.text.toLowerCase().includes(transcriptFilter.toLowerCase()) ||
      (s.speaker && s.speaker.toLowerCase().includes(transcriptFilter.toLowerCase()))
  );

  const handleSendPrompt = (promptText?: string) => {
    const textToSend = promptText || inputQuestion;
    if (!textToSend.trim() || isChatLoading) return;
    onSendMessage(textToSend.trim(), 'simple');
    setInputQuestion('');
  };

  const handleQuickArtifact = async (type: 'ppt' | 'flashcards' | 'concept_map' | 'quiz' | 'all') => {
    if (!session) return;
    if (type === 'quiz') {
      onTakeQuiz();
      return;
    }
    setArtifactBusy(type);
    try {
      if (type === 'ppt' || type === 'all') {
        await onGeneratePPT('teaching', 8);
        onNavigateTab('artifacts');
      } else {
        await api.generateStudioArtifact(session.id, { artifact_type: type });
        onNavigateTab('artifacts');
      }
    } finally {
      setArtifactBusy(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-transparent p-4 lg:p-5 pb-24 space-y-4">
      {/* Main Command Center Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* =================================================================== */}
        {/* LEFT COLUMN: HERO SCREEN + TELEMETRY CARDS + CAPTURED MOMENTS       */}
        {/* =================================================================== */}
        <div className={`${focusMode ? 'lg:col-span-12' : 'lg:col-span-6'} space-y-4`}>
          {/* Top Strip: Region Selector Toggle + Instant Capture + Quality Shield */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowRegionEditor(!showRegionEditor)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 shadow-sm ${
                  showRegionEditor || captureRegions.length > 0
                    ? 'bg-gradient-to-r from-cyan-500 to-sky-600 text-white border-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                    : 'bg-slate-900/80 text-cyan-200 border-cyan-500/40 hover:bg-slate-800'
                }`}
              >
                <Crop className="w-3.5 h-3.5" />
                <span>{showRegionEditor ? 'Done Selecting Region' : 'Highlight Slide Region (PPT Crop)'}</span>
                {captureRegions.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-white text-sky-700 text-[10px] font-extrabold">
                    {captureRegions.length}
                  </span>
                )}
              </button>

              {isCapturing && onForceCapture && (
                <button
                  type="button"
                  onClick={onForceCapture}
                  className="px-3 py-1.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/50 text-teal-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" /> Capture Slide Now
                </button>
              )}
            </div>

            {qualityWarningCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold">
                🛡️ {qualityWarningCount} Glitch/Repeat Loop(s) Filtered
              </span>
            )}
          </div>

          {showRegionEditor ? (
            <RegionSelectorOverlay
              sessionId={session?.id}
              captureMode={captureMode}
              onChangeCaptureMode={onChangeCaptureMode}
              regions={captureRegions}
              onChangeRegions={onChangeCaptureRegions}
              isMonitoringPaused={isMonitoringPaused}
              onToggleMonitoringPause={onToggleMonitoringPause}
              videoRef={videoPreviewRef}
              isCapturing={isCapturing}
            />
          ) : (
            /* Hero Lecture Observation Viewport with Glowing Cyan Region Border */
            <div
              className={`relative w-full aspect-video rounded-2xl bg-slate-950/90 overflow-hidden group flex flex-col justify-between transition-all ${
                activeRegionCount > 0 || isCapturing
                  ? 'border-2 border-cyan-400/80 ll-region-active-glow'
                  : 'border border-cyan-500/25 shadow-2xl'
              }`}
            >
              {/* Corner Region Handle Accents */}
              {(activeRegionCount > 0 || isCapturing) && (
                <>
                  <span className="absolute top-1 left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-cyan-300 rounded-tl pointer-events-none z-20" />
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-cyan-300 rounded-tr pointer-events-none z-20" />
                  <span className="absolute bottom-1 left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-cyan-300 rounded-bl pointer-events-none z-20" />
                  <span className="absolute bottom-1 right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-cyan-300 rounded-br pointer-events-none z-20" />
                </>
              )}

              {/* Top-left Learning Region Indicator Pill */}
              <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRegionEditor(true)}
                  className="px-2.5 py-1 rounded-full bg-slate-950/85 border border-cyan-400/40 text-[11px] font-semibold text-slate-100 flex items-center gap-1.5 backdrop-blur-md hover:border-cyan-300 cursor-pointer"
                >
                  <span className={`w-2 h-2 rounded-full ${isCapturing ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400'}`} />
                  <span>
                    {activeRegionCount > 0
                      ? `Learning Region Active (${activeRegionCount} crop)`
                      : isCapturing
                      ? 'Full Screen Active (Click to Crop)'
                      : 'Region Ready'}
                  </span>
                  <Crop className="w-3 h-3 text-cyan-300" />
                </button>
              </div>

              {/* Live Visual Content / Captured Frame / Command Center Blueprint */}
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950">
                {isCapturing ? (
                  <video
                    ref={videoPreviewRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-contain"
                  />
                ) : activeFrame && activeFrame.id ? (
                  <img
                    src={getFrameImageUrl(activeFrame.id)}
                    alt="Captured Slide"
                    className="w-full h-full object-contain cursor-pointer"
                    onClick={() => onOpenSlidePreview(activeFrame.id)}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#060D24] via-[#0B173B] to-[#0E1E4A] p-6 flex flex-col justify-between text-white select-none">
                    <div className="pt-6 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-[10px] font-bold text-cyan-300 uppercase tracking-wider">
                        AI Visual Command Viewport
                      </span>
                      <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-2">
                        {session?.title || 'Select or Share a Lecture Screen'}
                      </h2>
                      <p className="text-xs text-slate-300 mt-1 max-w-md mx-auto">
                        Share your YouTube lecture, Google Meet, or PDF slide window, then draw a slide region so ONLY clean educational content feeds into transcripts & PPTs.
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-3 pb-8">
                      <button
                        type="button"
                        onClick={onStartCapture}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white font-bold text-xs flex items-center gap-2 shadow-[0_0_24px_rgba(56,189,248,0.45)] cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-white" /> Start Screen & Audio Capture
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowRegionEditor(true)}
                        className="px-4 py-2.5 rounded-xl bg-slate-900/80 border border-cyan-400/40 text-cyan-200 hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Crop className="w-3.5 h-3.5" /> Configure Slide Box
                      </button>
                    </div>
                  </div>
                )}

                {/* Highlight active region perimeter on preview when capturing */}
                {isCapturing && captureRegions.filter(r => !r.is_paused).map((r) => (
                  <div
                    key={r.id}
                    style={{
                      left: `${r.x * 100}%`,
                      top: `${r.y * 100}%`,
                      width: `${r.width * 100}%`,
                      height: `${r.height * 100}%`,
                    }}
                    className="absolute border-2 border-cyan-400/90 bg-cyan-400/5 pointer-events-none shadow-[0_0_14px_rgba(34,211,238,0.35)]"
                  />
                ))}
              </div>

              {/* Bottom-Right Real Analyzing Content Pill */}
              {(isCapturing || isChatLoading) && (
                <div className="absolute bottom-14 right-3 z-20 px-3 py-1 rounded-full bg-slate-950/90 border border-cyan-400/40 text-[11px] font-semibold text-cyan-200 flex items-center gap-1.5 backdrop-blur-md shadow-lg">
                  <Sparkles className="w-3 h-3 text-cyan-400 animate-spin" />
                  <span>{isChatLoading ? 'Synthesizing Answer...' : 'Analyzing Content...'}</span>
                </div>
              )}

              {/* Bottom Media Controls Strip */}
              <div className="relative z-20 mt-auto bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent p-3 pt-5 flex items-center justify-between text-white text-xs">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={isCapturing ? onStopCapture : onStartCapture}
                    className="hover:text-cyan-400 transition-colors cursor-pointer"
                    title={isCapturing ? 'Stop capture' : 'Start capture'}
                  >
                    {isCapturing ? <Pause className="w-4 h-4 text-rose-400" /> : <Play className="w-4 h-4 fill-current text-cyan-300" />}
                  </button>
                  <Volume2 className="w-4 h-4 text-slate-300" />
                  <span className="font-mono text-[11px] text-slate-200">
                    {activeFrame ? activeFrame.timestamp_formatted : '00:00'}
                  </span>
                </div>

                <div className="flex-1 mx-4">
                  <div className="w-full bg-white/15 h-1.5 rounded-full overflow-hidden">
                    <div
                      style={{
                        width: `${
                          displayFrames.length > 0
                            ? Math.min(100, Math.round(((activeSlideIndex + 1) / displayFrames.length) * 100))
                            : isCapturing
                            ? 45
                            : 12
                        }%`,
                      }}
                      className="bg-gradient-to-r from-cyan-400 via-sky-500 to-violet-500 h-full rounded-full transition-all duration-300"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 text-slate-300">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('transcript')}
                    className="hover:text-cyan-300 cursor-pointer"
                    title="Open Transcript Tab"
                  >
                    <Subtitles className="w-4 h-4" />
                  </button>
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="hover:text-cyan-300 cursor-pointer"
                      title="AI Provider & Whisper Settings"
                    >
                      <SettingsIcon className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => activeFrame && onOpenSlidePreview(activeFrame.id)}
                    className="hover:text-cyan-300 cursor-pointer"
                    title="Expand Active Slide"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4 Colorful Intelligence Telemetry Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="ll-cmd-panel p-3 rounded-2xl flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-violet-500/20 border border-violet-400/50 text-violet-300 flex items-center justify-center shrink-0">
                <Mic className={`w-4 h-4 ${isCapturing ? 'animate-pulse' : ''}`} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-200">Audio</p>
                <p className="text-[10px] font-semibold text-violet-300 truncate">
                  {isCapturing ? 'Listening...' : `${recentSegments.length} segments`}
                </p>
              </div>
            </div>

            <div className="ll-cmd-panel p-3 rounded-2xl flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-sky-500/20 border border-sky-400/50 text-sky-300 flex items-center justify-center shrink-0">
                <Eye className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-200">Vision</p>
                <p className="text-[10px] font-semibold text-cyan-300 truncate">
                  {isCapturing ? 'Analyzing...' : `${recentFrames.length} frames`}
                </p>
              </div>
            </div>

            <div className="ll-cmd-panel p-3 rounded-2xl flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-200">OCR</p>
                <p className="text-[10px] font-semibold text-emerald-300 truncate">
                  {isCapturing ? 'Extracting...' : `${ocrReadyCount} slides ready`}
                </p>
              </div>
            </div>

            <div className="ll-cmd-panel p-3 rounded-2xl flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
                <BrainCircuit className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-200">Knowledge</p>
                <p className="text-[10px] font-semibold text-amber-300 truncate">
                  {isCapturing ? 'Updating...' : `${concepts.length} concepts`}
                </p>
              </div>
            </div>
          </div>

          {/* Captured Moments Horizontal Carousel */}
          <div className="ll-cmd-panel p-4 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-3.5 h-3.5 text-cyan-400" />
                <h3 className="text-xs font-bold text-slate-100">Captured Moments</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-mono font-bold border border-cyan-400/30">
                  {displayFrames.length} Slides
                </span>
                {regionCapturedCount > 0 && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 font-semibold">
                    {regionCapturedCount} Region Crops
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('slides')}
                className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-0.5 cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {displayFrames.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-700/80 rounded-xl">
                No captured slides yet. Start screen observation or import a lecture video to build your visual timeline.
              </div>
            ) : (
              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => carouselRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-cyan-300 shrink-0 cursor-pointer"
                  aria-label="Scroll slides left"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div ref={carouselRef} className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none flex-1">
                  {displayFrames.map((frame, idx) => {
                    const isSelected = idx === activeSlideIndex;
                    return (
                      <div
                        key={frame.id || idx}
                        onClick={() => {
                          setActiveSlideIndex(idx);
                          onOpenSlidePreview(frame.id);
                        }}
                        className={`w-32 shrink-0 p-1.5 rounded-xl border transition-all cursor-pointer group ${
                          isSelected
                            ? 'border-2 border-cyan-400 bg-cyan-500/10 shadow-[0_0_16px_rgba(34,211,238,0.28)]'
                            : 'border-slate-800 bg-slate-900/70 hover:border-cyan-500/40'
                        }`}
                      >
                        <div className="aspect-video rounded-lg bg-slate-950 overflow-hidden mb-1.5 relative border border-white/5">
                          <img
                            src={getFrameThumbnailUrl(frame.id)}
                            alt={frame.visual_description || `Slide ${idx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = getFrameImageUrl(frame.id);
                            }}
                          />
                          {frame.region_id && (
                            <span className="absolute top-1 right-1 px-1 py-0.2 rounded bg-cyan-500/90 text-slate-950 text-[8px] font-extrabold">
                              CROP
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-mono font-bold text-cyan-300 px-0.5">
                          {frame.timestamp_formatted}
                        </p>
                        <p className="text-[10px] text-slate-300 truncate px-0.5">
                          {frame.topic_label || frame.concepts?.[0] || frame.category}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => carouselRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
                  className="w-7 h-7 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-cyan-300 shrink-0 cursor-pointer"
                  aria-label="Scroll slides right"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* =================================================================== */}
        {/* MIDDLE COLUMN: AI TEACHER ORB + LIVE TRANSCRIPT                     */}
        {/* =================================================================== */}
        {!focusMode && (
          <div className="lg:col-span-3 space-y-4">
            {/* Top Card: AI Teacher Voice-First Orb Companion */}
            <div className="ll-cmd-panel p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-violet-400" />
                  <h3 className="text-xs font-bold text-white">AI Teacher</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFullThread(!showFullThread)}
                  className="text-[10px] text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
                >
                  {showFullThread ? 'Orb View' : `History (${chatMessages.length})`}
                </button>
              </div>

              {session && !showFullThread ? (
                <VoiceCompanionPanel
                  sessionId={session.id}
                  activeFrameId={activeFrame?.id}
                  currentTimestampSec={activeFrame?.timestamp_sec}
                  onVoiceTurnCompleted={onVoiceTurnCompleted}
                  variant="command_orb"
                  latestTextReply={latestAssistantMsg}
                  isChatLoading={isChatLoading}
                />
              ) : (
                <div
                  ref={chatScrollRef}
                  className="max-h-[260px] overflow-y-auto space-y-2.5 pr-1 text-xs scrollbar-thin"
                >
                  {chatMessages.map((msg, i) => (
                    <div
                      key={msg.id || i}
                      className={`p-2.5 rounded-xl text-[11px] ${
                        msg.sender === 'user'
                          ? 'bg-sky-600/80 text-white ml-4'
                          : 'bg-slate-900/90 border border-slate-700/80 text-slate-200 mr-1'
                      }`}
                    >
                      {msg.sender === 'user' ? msg.text : <FormattedAnswer content={msg.text} />}
                    </div>
                  ))}
                  {isChatLoading && (
                    <div className="p-2 rounded-xl bg-slate-900 text-cyan-300 text-[11px] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 animate-spin" /> Synthesizing...
                    </div>
                  )}
                </div>
              )}

              {/* Compact Text Fallback Input */}
              <div className="relative flex items-center bg-slate-950/75 rounded-xl border border-slate-700/80 focus-within:border-cyan-400/70">
                <input
                  type="text"
                  placeholder="Type a question or follow-up..."
                  value={inputQuestion}
                  onChange={(e) => setInputQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSendPrompt();
                    }
                  }}
                  className="w-full bg-transparent pl-3 pr-10 py-2 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleSendPrompt()}
                  disabled={!inputQuestion.trim() || isChatLoading}
                  className="absolute right-1.5 p-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white disabled:opacity-40 cursor-pointer"
                  aria-label="Send message"
                >
                  <Send className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Bottom Card: Live Transcript Stream + Search */}
            <div className="ll-cmd-panel p-4 rounded-2xl flex flex-col h-[310px]">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-cyan-500/15 shrink-0">
                <div className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  <h3 className="text-xs font-bold text-slate-100">Transcript</h3>
                </div>
                <div className="relative flex-1 max-w-[140px]">
                  <Search className="w-3 h-3 absolute left-2 top-1.5 text-slate-400" />
                  <input
                    type="text"
                    value={transcriptFilter}
                    onChange={(e) => setTranscriptFilter(e.target.value)}
                    placeholder="Search..."
                    className="w-full bg-slate-950/75 border border-slate-800 rounded-lg pl-6 pr-2 py-0.5 text-[10px] text-slate-200 focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
                {isCapturing && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[9px] font-bold">
                    <Radio className="w-2.5 h-2.5 animate-pulse" /> LIVE
                  </span>
                )}
              </div>

              <div
                ref={transcriptScrollRef}
                className="flex-1 overflow-y-auto py-2.5 space-y-2.5 pr-1 text-xs scrollbar-thin"
              >
                {filteredSegments.length === 0 && !interimWordTicker ? (
                  <p className="text-[11px] text-slate-400 text-center py-8">
                    Waiting for live lecture audio or transcript segments...
                  </p>
                ) : (
                  filteredSegments.map((seg, idx) => (
                    <div
                      key={seg.id || idx}
                      onClick={() =>
                        handleSendPrompt(`Explain what was taught at [${seg.timestamp_formatted}]: "${seg.text}"`)
                      }
                      className="p-2 rounded-xl bg-slate-900/65 hover:bg-slate-800/80 border border-slate-800/90 hover:border-cyan-500/40 cursor-pointer transition-colors space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-mono">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                        <span className="font-bold text-cyan-300">{seg.timestamp_formatted}</span>
                        <span className="text-slate-400">{seg.speaker || 'Instructor'}</span>
                      </div>
                      <p className="text-[11px] text-slate-200 leading-relaxed line-clamp-3">{seg.text}</p>
                    </div>
                  ))
                )}

                {(interimWordTicker || interimTranscript) && (
                  <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-400/40 text-[11px] text-cyan-100">
                    <span className="text-[9px] font-bold text-cyan-300 block mb-0.5">● Speaking now</span>
                    {interimWordTicker || interimTranscript}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* RIGHT COLUMN: KNOWLEDGE GRAPH + ARTIFACT STUDIO LAUNCHER            */}
        {/* =================================================================== */}
        {!focusMode && (
          <div className="lg:col-span-3 space-y-4">
            <LiveKnowledgeGraph
              sessionTitle={session?.title || 'Active Lecture'}
              concepts={concepts}
              onSelectConcept={(prompt) => handleSendPrompt(prompt)}
              onViewAll={() => onNavigateTab('learner')}
            />

            {/* Artifact Studio Quick-Launch Grid */}
            <div className="ll-cmd-panel p-4 rounded-2xl space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <h3 className="text-xs font-bold text-white">Artifact Studio</h3>
                  </div>
                  {regionCapturedCount > 0 && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold">
                      Region-Filtered
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Generate Study Materials from Clean Slides
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!!artifactBusy}
                  onClick={() => handleQuickArtifact('ppt')}
                  className="p-2.5 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 hover:brightness-110 text-white text-left flex items-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <Presentation className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-bold leading-tight">
                    {artifactBusy === 'ppt' ? 'Building...' : 'PPT Slides'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!!artifactBusy}
                  onClick={() => handleQuickArtifact('flashcards')}
                  className="p-2.5 rounded-xl bg-gradient-to-br from-violet-600 to-purple-700 hover:brightness-110 text-white text-left flex items-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-bold leading-tight">
                    {artifactBusy === 'flashcards' ? 'Building...' : 'Flashcards'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!!artifactBusy}
                  onClick={() => handleQuickArtifact('concept_map')}
                  className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 hover:brightness-110 text-white text-left flex items-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <BrainCircuit className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-bold leading-tight">
                    {artifactBusy === 'concept_map' ? 'Mapping...' : 'Mind Map'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!!artifactBusy}
                  onClick={() => handleQuickArtifact('quiz')}
                  className="p-2.5 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 hover:brightness-110 text-white text-left flex items-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <Target className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-bold leading-tight">Quiz</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!!artifactBusy}
                onClick={() => handleQuickArtifact('all')}
                className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:brightness-110 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-[0_0_18px_rgba(34,211,238,0.4)] cursor-pointer disabled:opacity-50"
              >
                <span>{artifactBusy === 'all' ? 'Generating Deck...' : 'Generate All'}</span>
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* FLOATING BOTTOM COMMAND DOCK PILL                                     */}
      {/* ===================================================================== */}
      <div className="sticky bottom-2 z-30 flex justify-center pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 px-4 py-2 rounded-full bg-slate-950/90 border border-cyan-400/35 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.65),0_0_24px_rgba(56,189,248,0.18)]">
          <button
            type="button"
            onClick={isCapturing && onForceCapture ? onForceCapture : onStartCapture}
            className="px-3 py-1.5 rounded-full bg-gradient-to-r from-sky-600 to-blue-700 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{isCapturing ? 'Snap Slide' : 'Capture'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRegionEditor(!showRegionEditor)}
            className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              showRegionEditor ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/50' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Select Region</span>
          </button>

          <button
            type="button"
            onClick={() => setFocusMode(!focusMode)}
            className={`px-2.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              focusMode ? 'bg-violet-500/25 text-violet-200 border border-violet-400/50' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Focus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{focusMode ? 'Exit Focus' : 'Focus Mode'}</span>
          </button>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <SettingsIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          )}

          {/* Mini Live Audio Activity Indicator */}
          <div className="hidden md:flex items-center gap-0.5 pl-2 border-l border-slate-800">
            {[8, 16, 12, 22, 14, 18, 10].map((h, i) => (
              <span
                key={i}
                style={{ height: `${isCapturing ? h : 6}px` }}
                className={`w-1 rounded-full transition-all ${
                  isCapturing ? 'bg-cyan-400 animate-pulse' : 'bg-slate-600'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
