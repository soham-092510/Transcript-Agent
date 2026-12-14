import React, { useState, useEffect, useRef } from 'react';
import { Loader2, Sparkles, Radio, RefreshCw, AlertCircle, GraduationCap, Zap, Server, Globe } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { HumanControlBar } from './components/HumanControlBar';
import { ChatInterface } from './components/ChatInterface';
import { SessionDashboard } from './components/SessionDashboard';
import { LiveCaptureStudio } from './components/LiveCaptureStudio';
import { SlideCollection } from './components/SlideCollection';
import { TranscriptViewer } from './components/TranscriptViewer';
import { StudyArtifacts } from './components/StudyArtifacts';
import { QuizPracticeModal } from './components/QuizPracticeModal';
import { LearnerProfileView } from './components/LearnerProfileView';
import { StartLearningModal } from './components/StartLearningModal';
import { AutoPilotModal } from './components/AutoPilotModal';
import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';

import { api, getApiBase, setBackendUrl } from './services/api';
import { SessionWebSocketClient } from './services/websocket';
import { mediaCaptureManager } from './services/mediaCapture';
import { 
  LearningSession, 
  ChatMessage, 
  Concept, 
  FrameCapture, 
  TranscriptSegment, 
  QuizQuestion, 
  LearnerProfile, 
  SystemStatus, 
  TeacherMode,
  CaptureRegion
} from './types';

import { ModernStudioLayout } from './components/ModernStudioLayout';

export function App() {
  const [currentTab, setCurrentTab] = useState('live');
  const [sessions, setSessions] = useState<LearningSession[]>([]);
  const [activeSession, setActiveSession] = useState<LearningSession | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [frames, setFrames] = useState<FrameCapture[]>([]);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [learnerProfile, setLearnerProfile] = useState<LearnerProfile | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);

  const [isCapturing, setIsCapturing] = useState(false);
  const [interruptedSession, setInterruptedSession] = useState<LearningSession | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id: string; email: string; name: string; picture: string } | null>(null);
  const [visualEnabled, setVisualEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [isChatLoading, setIsChatLoading] = useState(false);

  const [startModalOpen, setStartModalOpen] = useState(false);
  const [autoModalOpen, setAutoModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedPreviewId, setSelectedPreviewId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [interimSpeech, setInterimSpeech] = useState<string>('');
  // Holds the live-accumulating text for the current 60-second window
  const [interimMinuteText, setInterimMinuteText] = useState<string>('');

  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [wakeStatusText, setWakeStatusText] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [customBackendInput, setCustomBackendInput] = useState('');
  const [showBackendConfig, setShowBackendConfig] = useState(false);

  // LearnLens 2.0 State: Region Capture, Active Provider, & Transcript Quality
  const [captureMode, setCaptureMode] = useState<'display' | 'window' | 'tab' | 'region'>('tab');
  const [captureRegions, setCaptureRegions] = useState<CaptureRegion[]>([]);
  const [isMonitoringPaused, setIsMonitoringPaused] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string>('ollama');
  const [activeModel, setActiveModel] = useState<string>('qwen2.5:latest');
  const [qualityWarningCount, setQualityWarningCount] = useState<number>(0);

  const wsClientRef = useRef<SessionWebSocketClient | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const quizInputRef = useRef<HTMLInputElement>(null);

  // Initial load with retry loop and user profile check
  useEffect(() => {
    const stored = api.getStoredUserProfile();
    if (stored) setCurrentUser(stored);
    api.getCurrentUser().then(u => {
      if (u) setCurrentUser(u);
    }).catch(() => {});
    loadInitialData();
  }, []);

  // Accidental navigation and tab closure protection during active capture
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isCapturing) {
        e.preventDefault();
        e.returnValue = 'Live lecture capture is currently in progress! Navigating away or going back will pause your screen share stream. Do you want to exit?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isCapturing]);


  const loadInitialData = async (retries = 6, delayMs = 1200) => {
    setIsLoadingInitial(true);
    setConnectionError(null);
    setWakeStatusText(null);

    // Auto-heal any stale or corrupted localStorage URL
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem('LEARNLENS_BACKEND_URL');
        if (
          stored &&
          (stored === 'transcript-agent-backend' ||
            stored.includes('transcript-agent-backend/api') ||
            (stored.includes('transcript-agent-backend') && !stored.includes('.onrender.com')))
        ) {
          window.localStorage.removeItem('LEARNLENS_BACKEND_URL');
        }
      } catch (_) {}
    }

    const isCloud =
      typeof window !== 'undefined' &&
      (window.location.hostname.includes('.onrender.com') ||
        (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'));
    const effectiveRetries = isCloud ? 16 : retries;
    const effectiveDelay = isCloud ? 2500 : delayMs;

    for (let attempt = 1; attempt <= effectiveRetries; attempt++) {
      try {
        const status = await api.getSystemStatus();
        setSystemStatus(status);
        if (status.active_provider) setActiveProvider(status.active_provider);
        if (status.active_model) setActiveModel(status.active_model);

        let sessList = await api.listSessions();
        if (!sessList || sessList.length === 0) {
          try {
            await api.seedDemo();
            sessList = await api.listSessions();
          } catch (seedErr) {
            console.warn('Auto-seed demo note:', seedErr);
          }
        }

        setSessions(sessList || []);

        if (sessList && sessList.length > 0) {
          const savedSessionId =
            typeof window !== 'undefined'
              ? window.localStorage.getItem('LEARNLENS_ACTIVE_SESSION_ID')
              : null;
          const wasRecording =
            typeof window !== 'undefined'
              ? window.localStorage.getItem('LEARNLENS_WAS_CAPTURING') === 'true'
              : false;

          let preferredSession: LearningSession | undefined;
          if (savedSessionId) {
            preferredSession = sessList.find((s) => s.id === savedSessionId);
          }
          if (!preferredSession) {
            preferredSession =
              sessList.find((s) => (s.concept_count || 0) > 0 || (s.screenshot_count || 0) > 0) ||
              sessList[0];
          }

          if (preferredSession) {
            await selectSession(preferredSession);
            if (wasRecording) {
              setInterruptedSession(preferredSession);
            }
          }
        }
        setIsLoadingInitial(false);
        setConnectionError(null);
        setWakeStatusText(null);
        return;
      } catch (e: any) {
        console.warn(`Connection attempt ${attempt}/${effectiveRetries} failed:`, e);

        // Auto-heal if target base has corrupt internal hostname
        const currentTarget = getApiBase();
        if (currentTarget.includes('transcript-agent-backend') && !currentTarget.includes('.onrender.com')) {
          setBackendUrl('https://transcript-agent-backend.onrender.com');
        }

        if (attempt < effectiveRetries) {
          if (isCloud && attempt >= 2) {
            setWakeStatusText(
              `Waking up LearnLens AI Cloud Engine (${attempt}/${effectiveRetries})... Render instances sleep when inactive and take ~30s to boot.`
            );
          }
          await new Promise(r => setTimeout(r, effectiveDelay));
        } else {
          setConnectionError(
            isCloud
              ? `Could not reach cloud backend at ${getApiBase()}. The Render service may still be deploying or spinning up.`
              : `Could not connect to LearnLens AI backend at ${getApiBase()}. Please ensure 'python run.py' or uvicorn is running.`
          );
          setIsLoadingInitial(false);
          setWakeStatusText(null);
        }
      }
    }
  };

  const selectSession = async (s: LearningSession) => {
    setActiveSession(s);
    try {
      window.localStorage.setItem('LEARNLENS_ACTIVE_SESSION_ID', s.id);
    } catch (_) {}
    try {
      const [cList, fList, tList, qList, pObj, mList, rList] = await Promise.all([
        api.getConcepts(s.id),
        api.getFrames(s.id),
        api.getTranscript(s.id),
        api.getQuizQuestions(s.id),
        api.getLearnerProfile(s.id),
        api.getChatHistory(s.id),
        api.getCaptureRegions(s.id).catch(() => [])
      ]);

      setConcepts(cList);
      setFrames(fList);
      setSegments(tList);
      setQuizQuestions(qList);
      setLearnerProfile(pObj);
      setChatMessages(mList);
      setCaptureRegions(rList || []);
      mediaCaptureManager.setCaptureRegions(rList || []);
      setQualityWarningCount(0);

      // Connect WebSocket
      if (wsClientRef.current) {
        wsClientRef.current.disconnect();
      }

      wsClientRef.current = new SessionWebSocketClient(s.id, {
        onTranscriptReceived: (newSeg, newConcepts) => {
          setInterimMinuteText('');
          setSegments(prev => {
            const idx = prev.findIndex(seg => seg.id === newSeg.id || seg.timestamp_formatted === newSeg.timestamp_formatted);
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = newSeg;
              return updated;
            }
            return [...prev, newSeg];
          });
          if (newConcepts && newConcepts.length > 0) {
            setConcepts(prev => {
              const existingIds = new Set(prev.map(c => c.id));
              const additions = newConcepts.filter(c => !existingIds.has(c.id));
              return [...prev, ...additions];
            });
          }
        },
        onTranscriptInterim: (text) => {
          // Update the live-building text for the current minute window
          setInterimMinuteText(text);
        },
        onFrameAnalyzed: (newFrame) => {
          setFrames(prev => {
            if (prev.some(f => f.id === newFrame.id)) return prev;
            return [...prev, newFrame];
          });
        },
        onConceptsUpdated: (newConcepts) => {
          if (newConcepts && newConcepts.length > 0) {
            setConcepts(prev => {
              const existingIds = new Set(prev.map(c => c.id));
              const additions = newConcepts.filter(c => !existingIds.has(c.id));
              return [...prev, ...additions];
            });
          }
        },
        onTranscriptQualityWarning: () => {
          setQualityWarningCount(prev => prev + 1);
        }
      });
      wsClientRef.current.connect();

    } catch (e) {
      console.error('Failed to load session details:', e);
    }
  };

  // Start Learning via Native Screen/Tab Sharing
  const startMediaObservation = async () => {
    const surfaceMap: Record<string, 'browser' | 'window' | 'monitor'> = {
      tab: 'browser',
      region: 'browser',
      window: 'window',
      display: 'monitor',
    };
    return await mediaCaptureManager.startCapture({
      onFrameCaptured: (b64, sec, force, regionId) => {
        if (visualEnabled && wsClientRef.current) {
          wsClientRef.current.sendFrameCapture(b64, sec, force, regionId);
        }
      },
      onTranscriptChunk: (text, sec, speaker, sourceType) => {
        setInterimSpeech('');
        if (audioEnabled && wsClientRef.current) {
          wsClientRef.current.sendTranscriptChunk(text, sec, speaker || 'Speaker');
        }
      },
      onInterimTranscript: (text, sec, speaker) => {
        setInterimSpeech(text);
      },
      onAudioChunk: (b64Audio, sec, speaker) => {
        if (audioEnabled && wsClientRef.current) {
          wsClientRef.current.sendAudioChunk(b64Audio, sec, speaker || 'Speaker');
        }
      },
      onStopped: () => {
        setInterimSpeech('');
        setIsCapturing(false);
        try {
          window.localStorage.removeItem('LEARNLENS_WAS_CAPTURING');
        } catch (_) {}
      }
    }, { displaySurface: surfaceMap[captureMode] || 'browser' });
  };

  const handleChangeCaptureRegions = async (nextRegions: CaptureRegion[]) => {
    const removed = captureRegions.filter(oldR => !nextRegions.some(nr => nr.id === oldR.id));
    setCaptureRegions(nextRegions);
    mediaCaptureManager.setCaptureRegions(nextRegions);
    if (activeSession) {
      for (const rem of removed) {
        api.deleteCaptureRegion(activeSession.id, rem.id).catch(() => {});
      }
      for (const r of nextRegions) {
        api.saveCaptureRegion(activeSession.id, {
          id: r.id,
          label: r.label,
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          capture_mode: r.capture_mode,
          is_active: r.is_active,
          is_paused: r.is_paused,
        }).catch(() => {});
      }
    }
  };

  const handleToggleMonitoringPause = () => {
    const nextPaused = !isMonitoringPaused;
    setIsMonitoringPaused(nextPaused);
    mediaCaptureManager.setMonitoringPaused(nextPaused);
  };

  const handleConfirmStart = async (title: string, platform: string) => {
    setStartModalOpen(false);
    try {
      if (!navigator?.mediaDevices?.getDisplayMedia) {
        alert("Screen capture is optimized for desktop browsers (Chrome, Edge, Brave, or Safari on macOS). On mobile devices and tablets, you can explore courses, view slide decks, take practice quizzes, and chat with the AI Teacher!");
        return;
      }

      // 1. Immediately trigger screen sharing while the browser transient activation is fresh
      const startObsPromise = startMediaObservation();

      // 2. Concurrently create session in backend
      const newSessionPromise = api.createSession(title, platform);

      const [ok, newSession] = await Promise.all([startObsPromise, newSessionPromise]);
      if (ok && newSession) {
        setSessions(prev => [newSession, ...prev]);
        await selectSession(newSession);
        setIsCapturing(true);
        try {
          window.localStorage.setItem('LEARNLENS_WAS_CAPTURING', 'true');
        } catch (_) {}
        setCurrentTab('live');
      }
    } catch (e: any) {
      console.error('Could not start learning session:', e);
      const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator?.userAgent || '');
      if (isMobile) {
        alert("Screen capture is designed for desktop browsers (Chrome, Edge, Brave, Safari Mac). On mobile devices, you can explore sessions, view slides, take quizzes, and chat with the AI Teacher!");
      } else {
        alert(e?.message || "Screen capture was cancelled or not permitted.");
      }
    }
  };

  const handleStartObservationForActive = async () => {
    if (!activeSession) {
      setStartModalOpen(true);
      return;
    }
    if (!navigator?.mediaDevices?.getDisplayMedia) {
      alert("Screen capture requires a desktop browser (Chrome, Edge, Brave, or Safari on macOS). On mobile devices and tablets, you can explore existing courses, view slide decks, take practice quizzes, and chat with the AI Teacher!");
      return;
    }
    try {
      const ok = await startMediaObservation();
      if (ok) {
        setIsCapturing(true);
        try {
          window.localStorage.setItem('LEARNLENS_WAS_CAPTURING', 'true');
        } catch (_) {}
        setCurrentTab('live');
      }
    } catch (e: any) {
      console.error('Could not start media observation:', e);
    }
  };

  const handleForceCapture = () => {
    mediaCaptureManager.forceCapture();
  };

  const handleInstantSlidePdf = async () => {
    if (!activeSession) return;
    try {
      const res = await api.exportSlideOnlyPdf(activeSession.id);
      if (res && res.download_url) {
        window.open(res.download_url, '_blank');
      }
    } catch (err) {
      console.error('Instant slide PDF export failed:', err);
    }
  };

  const handleStopCapture = () => {
    // Flush the current minute buffer before stopping
    if (wsClientRef.current) {
      const elapsedSec = (Date.now() - (mediaCaptureManager as any).startTime) / 1000 || 0;
      wsClientRef.current.sendSessionStop(elapsedSec);
    }
    mediaCaptureManager.stopCapture();
    setIsCapturing(false);
    try {
      window.localStorage.removeItem('LEARNLENS_WAS_CAPTURING');
    } catch (_) {}
    setInterimMinuteText('');
    if (activeSession) {
      api.stopAgent(activeSession.id);
    }
  };

  const handleFinishAndTeach = async () => {
    if (isCapturing) {
      handleStopCapture();
    }
    setCurrentTab('chat');
    handleSendMessage(
      "Please teach me everything covered in this lecture session. Break it down into clear concepts, explain the key slides captured, highlight important takeaways, and give me 3 practice review questions.",
      'simple'
    );
  };

  // Demo session seeding
  const handleLoadDemo = async () => {
    const res = await api.seedDemo();
    const updatedSessions = await api.listSessions();
    setSessions(updatedSessions);
    const demo = updatedSessions.find(s => s.id === res.session_id);
    if (demo) {
      selectSession(demo);
    }
  };

  // AI Teacher Chat
  const handleSendMessage = async (text: string, mode: TeacherMode) => {
    if (!activeSession) return;
    const tempUserMsg: ChatMessage = {
      id: Date.now().toString(),
      session_id: activeSession.id,
      sender: 'user',
      text,
      mode,
      timestamp: Date.now() / 1000,
      evidence: []
    };
    setChatMessages(prev => [...prev, tempUserMsg]);
    setIsChatLoading(true);

    try {
      const reply = await api.sendMessage(activeSession.id, text, mode);
      setChatMessages(prev => [...prev, reply]);
      // Refresh learner profile
      const prof = await api.getLearnerProfile(activeSession.id);
      setLearnerProfile(prof);
    } catch (e) {
      console.error('Chat error:', e);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Human Control Commands
  const handleSendCommand = async (command: string) => {
    if (!activeSession) return;
    try {
      const res = await api.sendCommand(activeSession.id, command);
      if (res.response) {
        setChatMessages(prev => [
          ...prev,
          {
            id: Date.now().toString(),
            session_id: activeSession.id,
            sender: 'user',
            text: command,
            timestamp: Date.now() / 1000,
            evidence: []
          },
          {
            id: (Date.now() + 1).toString(),
            session_id: activeSession.id,
            sender: 'assistant',
            text: res.response,
            timestamp: (Date.now() + 1) / 1000,
            evidence: res.evidence || []
          }
        ]);
        setCurrentTab('chat');
      } else if (res.status === 'PAUSED' || res.status === 'OBSERVING') {
        setActiveSession({ ...activeSession, status: res.status });
      }
    } catch (e) {
      console.error('Command failed:', e);
    }
  };

  const handlePause = async () => {
    if (!activeSession) return;
    await api.pauseAgent(activeSession.id);
    setActiveSession({ ...activeSession, status: 'PAUSED' });
  };

  const handleResume = async () => {
    if (!activeSession) return;
    await api.resumeAgent(activeSession.id);
    setActiveSession({ ...activeSession, status: 'OBSERVING' });
  };

  const handleStop = async () => {
    if (!activeSession) return;
    handleStopCapture();
    await api.stopAgent(activeSession.id);
    setActiveSession({ ...activeSession, status: 'COMPLETED' });
  };

  const handleDeleteSession = async (id: string) => {
    await api.deleteSession(id);
    try {
      if (window.localStorage.getItem('LEARNLENS_ACTIVE_SESSION_ID') === id) {
        window.localStorage.removeItem('LEARNLENS_ACTIVE_SESSION_ID');
      }
      if (interruptedSession?.id === id) {
        setInterruptedSession(null);
        window.localStorage.removeItem('LEARNLENS_WAS_CAPTURING');
      }
    } catch (_) {}
    const remaining = sessions.filter(s => s.id !== id);
    setSessions(remaining);
    if (activeSession?.id === id) {
      if (remaining.length > 0) selectSession(remaining[0]);
      else setActiveSession(null);
    }
  };

  // Pinning
  const handleTogglePinConcept = async (conceptId: string, currentPinned: boolean) => {
    await api.togglePin('concept', conceptId, !currentPinned);
    setConcepts(prev => prev.map(c => c.id === conceptId ? { ...c, is_pinned: !currentPinned } : c));
  };

  const handleTogglePinFrame = async (frameId: string, currentPinned: boolean) => {
    await api.togglePin('frame', frameId, !currentPinned);
    setFrames(prev => prev.map(f => f.id === frameId ? { ...f, is_pinned: !currentPinned } : f));
  };

  // Artifact generation
  const handleGeneratePPT = async (style: string, count: number) => {
    if (!activeSession) return null;
    return await api.generatePPT(activeSession.id, style, count);
  };

  const handleGeneratePDF = async (type: 'teaching_report' | 'visual_pack') => {
    if (!activeSession) return null;
    return await api.generatePDF(activeSession.id, type);
  };

  // Quiz
  const handleSubmitQuizAnswer = async (qId: string, selIdx: number) => {
    const res = await api.submitQuizAnswer(qId, selIdx);
    if (activeSession) {
      const prof = await api.getLearnerProfile(activeSession.id);
      setLearnerProfile(prof);
    }
    return res;
  };

  const handleImportQuizPdf = async (file: File) => {
    if (!activeSession) return;
    const res = await api.importQuizPdf(activeSession.id, file);
    if (res.questions) {
      setQuizQuestions(res.questions);
    }
  };

  const handleGenerateOngoingQuiz = async () => {
    if (!activeSession) return;
    const res = await api.generateQuizQuestions(activeSession.id);
    if (res && res.questions) {
      setQuizQuestions(res.questions);
    }
  };

  const handleCreateCustomQuiz = async (conceptName: string, numQuestions: number, difficulty: string) => {
    if (!activeSession) return;
    const res = await api.createCustomQuiz(activeSession.id, conceptName, numQuestions, difficulty);
    if (res && res.questions) {
      setQuizQuestions(res.questions);
    }
  };

  // Offline video import
  const handleVideoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const res = await api.importOfflineVideo(file);
      const updated = await api.listSessions();
      setSessions(updated);
      const newSess = updated.find(s => s.id === res.session_id);
      if (newSess) selectSession(newSess);
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0A0A1F] techno-grid-bg font-sans text-[#E2E8F0]">
      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={videoInputRef}
        accept="video/mp4,video/webm,video/mkv,video/quicktime"
        onChange={handleVideoFileSelected}
        className="hidden"
      />
      <input
        type="file"
        ref={quizInputRef}
        accept=".pdf"
        onChange={(e) => e.target.files && handleImportQuizPdf(e.target.files[0])}
        className="hidden"
      />

      {/* Left Sidebar */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        sessions={sessions}
        activeSession={activeSession}
        onSelectSession={selectSession}
        onDeleteSession={handleDeleteSession}
        onStartLearning={() => setStartModalOpen(true)}
        onLoadDemo={handleLoadDemo}
        onOpenVideoImport={() => videoInputRef.current?.click()}
        onOpenQuizImport={() => quizInputRef.current?.click()}
        systemStatus={systemStatus}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onOpenSettings={() => setSettingsOpen(true)}
        masteryPercent={learnerProfile ? Math.round((learnerProfile.practice_accuracy || 0) * 100) : 0}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Top Human Control Bar */}
        <HumanControlBar
          activeSession={activeSession}
          onPause={handlePause}
          onResume={handleResume}
          onStop={handleStop}
          onSendCommand={handleSendCommand}
          onOpenAutoPilot={() => setAutoModalOpen(true)}
          visualEnabled={visualEnabled}
          setVisualEnabled={setVisualEnabled}
          audioEnabled={audioEnabled}
          setAudioEnabled={setAudioEnabled}
          currentUser={currentUser}
          onOpenAuth={() => setAuthModalOpen(true)}
          activeProvider={activeProvider}
          activeModel={activeModel}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {/* Interrupted Session Recovery Notification Banner */}
        {interruptedSession && !isCapturing && (
          <div className="bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-transparent border-b border-amber-500/40 px-4 py-2.5 flex items-center justify-between text-xs text-amber-200 backdrop-blur-md shrink-0 shadow-lg animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
              </span>
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Previous session <strong>"{interruptedSession.title}"</strong> was interrupted when leaving or refreshing. All previous slides and transcripts are safely saved in the database!
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setInterruptedSession(null);
                  try {
                    window.localStorage.removeItem('LEARNLENS_WAS_CAPTURING');
                  } catch (_) {}
                  handleStartObservationForActive();
                }}
                className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg transition-colors cursor-pointer text-xs flex items-center gap-1.5 shadow-sm"
              >
                <Radio className="w-3 h-3 text-slate-950" />
                Resume Screen Share
              </button>
              <button
                onClick={() => {
                  setInterruptedSession(null);
                  try {
                    window.localStorage.removeItem('LEARNLENS_WAS_CAPTURING');
                  } catch (_) {}
                }}
                className="px-2.5 py-1 text-slate-400 hover:text-slate-200 text-xs transition-colors cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* View Switcher */}
        {activeSession ? (
          <>
            {currentTab === 'chat' && (
              <ChatInterface
                session={activeSession}
                messages={chatMessages}
                onSendMessage={handleSendMessage}
                onSelectEvidenceTimestamp={(ts) => {
                  setCurrentTab('transcript');
                }}
                onOpenSlidePreview={(fId) => {
                  setSelectedPreviewId(fId);
                  setCurrentTab('slides');
                }}
                isLoading={isChatLoading}
              />
            )}

            {currentTab === 'dashboard' && (
              <SessionDashboard
                session={activeSession}
                concepts={concepts}
                learnerProfile={learnerProfile}
                onNavigateTab={setCurrentTab}
                onQuickTeachConcept={(concept) => {
                  handleSendMessage(`Teach me about ${concept} with examples and exam highlights`, 'simple');
                  setCurrentTab('chat');
                }}
                onGeneratePPT={() => {
                  handleGeneratePPT('teaching', 8);
                  setCurrentTab('artifacts');
                }}
                onGeneratePDF={(type) => {
                  handleGeneratePDF(type);
                  setCurrentTab('artifacts');
                }}
                onTogglePinConcept={handleTogglePinConcept}
              />
            )}

            {currentTab === 'live' && (
              <ModernStudioLayout
                session={activeSession}
                isCapturing={isCapturing}
                onStartCapture={handleStartObservationForActive}
                onStopCapture={handleStopCapture}
                onForceCapture={handleForceCapture}
                recentFrames={frames}
                recentSegments={segments}
                interimTranscript={interimMinuteText}
                interimWordTicker={interimSpeech}
                concepts={concepts}
                chatMessages={chatMessages}
                isChatLoading={isChatLoading}
                onSendMessage={handleSendMessage}
                onOpenSlidePreview={(fId) => {
                  setSelectedPreviewId(fId);
                  setCurrentTab('slides');
                }}
                onNavigateTab={setCurrentTab}
                onGeneratePPT={handleGeneratePPT}
                onGeneratePDF={handleGeneratePDF}
                onTakeQuiz={() => setCurrentTab('quiz')}
                captureMode={captureMode}
                onChangeCaptureMode={setCaptureMode}
                captureRegions={captureRegions}
                onChangeCaptureRegions={handleChangeCaptureRegions}
                isMonitoringPaused={isMonitoringPaused}
                onToggleMonitoringPause={handleToggleMonitoringPause}
                qualityWarningCount={qualityWarningCount}
                onOpenSettings={() => setSettingsOpen(true)}
                onVoiceTurnCompleted={(res) => {
                  if (res?.message) {
                    setChatMessages(prev => [...prev, res.message]);
                  }
                  if (activeSession) {
                    api.getConcepts(activeSession.id).then(setConcepts).catch(() => {});
                  }
                }}
              />
            )}

            {currentTab === 'slides' && (
              <SlideCollection
                frames={frames}
                onTogglePinFrame={handleTogglePinFrame}
                onTeachWithSlide={(frame) => {
                  handleSendMessage(`Explain this lecture visual from timestamp [${frame.timestamp_formatted}]: ${frame.visual_description}`, 'simple');
                  setCurrentTab('chat');
                }}
                selectedPreviewId={selectedPreviewId}
                setSelectedPreviewId={setSelectedPreviewId}
              />
            )}

            {currentTab === 'transcript' && (
              <TranscriptViewer
                sessionId={activeSession.id}
                segments={segments}
                onTeachSegment={(seg) => {
                  handleSendMessage(`Explain this segment from [${seg.timestamp_formatted}]: "${seg.text}"`, 'simple');
                  setCurrentTab('chat');
                }}
                onSelectTimestamp={(ts) => {
                  setCurrentTab('slides');
                }}
                onSegmentRecovered={() => {
                  api.getTranscript(activeSession.id).then(setSegments).catch(() => {});
                }}
              />
            )}

            {currentTab === 'artifacts' && (
              <StudyArtifacts
                session={activeSession}
                frames={frames}
                captureRegions={captureRegions}
                onGeneratePPT={handleGeneratePPT}
                onGeneratePDF={handleGeneratePDF}
              />
            )}

            {currentTab === 'quiz' && (
              <QuizPracticeModal
                session={activeSession}
                questions={quizQuestions}
                concepts={concepts}
                onSubmitAnswer={handleSubmitQuizAnswer}
                onImportPdf={handleImportQuizPdf}
                onGenerateOngoingQuiz={handleGenerateOngoingQuiz}
                onCreateCustomQuiz={handleCreateCustomQuiz}
                onTeachConcept={(cName) => {
                  handleSendMessage(`Teach me the concept of ${cName} tested in the practice quiz`, 'simple');
                  setCurrentTab('chat');
                }}
              />
            )}

            {currentTab === 'learner' && (
              <LearnerProfileView
                session={activeSession}
                profile={learnerProfile}
                onTeachAgain={(cName) => {
                  handleSendMessage(`Teach me again about ${cName}, focusing on why it matters and common exam pitfalls`, 'teach_from_scratch');
                  setCurrentTab('chat');
                }}
              />
            )}
          </>
        ) : isLoadingInitial ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-transparent">
            <div className="relative mb-6">
              <div className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-400 shadow-metallic-subtle animate-pulse">
                <GraduationCap className="w-8 h-8 text-sky-400" />
              </div>
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center shadow-xs">
                <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin" />
              </div>
            </div>
            <h2 className="text-base font-bold text-slate-100 tracking-tight">
              {wakeStatusText || "Connecting to LearnLens AI Engine"}
            </h2>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              {wakeStatusText 
                ? "Connecting to Render cloud instance and loading course library..." 
                : "Initializing multimodal observation pipeline, SQLite knowledge base, and AI teacher studio..."}
            </p>
            <div className="mt-5 flex items-center gap-2 text-[11px] text-slate-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping" />
              <span>{wakeStatusText ? "Cloud Deployed • Global Access" : "Local-first • Zero cloud telemetry • 100% Private"}</span>
            </div>
          </div>
        ) : connectionError ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-transparent max-w-xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-4 shadow-sm">
              <AlertCircle className="w-8 h-8 text-rose-400" />
            </div>
            <h2 className="text-base font-bold text-slate-100">Cannot Connect to LearnLens Backend</h2>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-md">
              {connectionError}
            </p>

            <div className="mt-4 px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700 text-[11px] text-slate-300 font-mono flex items-center gap-2">
              <span className="text-slate-400">Target Endpoint:</span>
              <span className="text-sky-300 font-semibold">{getApiBase()}</span>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => loadInitialData(5, 1200)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl metallic-accent-btn text-white text-xs font-semibold shadow-metallic-subtle transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Connection
              </button>
              <button
                onClick={() => setShowBackendConfig(!showBackendConfig)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl metallic-btn text-slate-200 hover:text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Server className="w-3.5 h-3.5 text-sky-400" />
                {showBackendConfig ? 'Hide Config' : 'Configure Backend URL'}
              </button>
              <button
                onClick={handleLoadDemo}
                className="flex items-center gap-2 px-4 py-2 rounded-xl metallic-btn text-slate-200 hover:text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Load Demo Session
              </button>
            </div>

            {showBackendConfig && (
              <div className="mt-6 w-full p-4 rounded-2xl bg-slate-900/90 border border-slate-700/80 text-left space-y-3 animate-in fade-in duration-200">
                <div className="text-xs font-semibold text-slate-200">Backend API URL Configuration</div>
                <p className="text-[11px] text-slate-400">
                  Override the target backend server URL if your backend is hosted on a custom Render URL or local port.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customBackendInput}
                    onChange={(e) => setCustomBackendInput(e.target.value)}
                    placeholder="https://transcript-agent-backend.onrender.com"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    onClick={() => {
                      if (customBackendInput.trim()) {
                        setBackendUrl(customBackendInput.trim());
                        window.location.reload();
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save & Connect
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setBackendUrl('http://127.0.0.1:8000');
                      window.location.reload();
                    }}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                  >
                    Preset: Localhost (8000)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBackendUrl('');
                      window.location.reload();
                    }}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                  >
                    Reset to Auto-detect
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto bg-transparent p-8 flex flex-col items-center justify-center">
            <div className="max-w-xl w-full metallic-panel rounded-3xl border border-slate-700/80 shadow-2xl p-8 text-center space-y-6">
              <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 text-sky-400 mx-auto flex items-center justify-center shadow-metallic-subtle">
                <GraduationCap className="w-7 h-7 text-sky-400" />
              </div>

              <div className="space-y-2">
                <h2 className="text-xl font-bold text-slate-100 tracking-tight">
                  Welcome to LearnLens AI Studio
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed max-w-md mx-auto">
                  Your local-first multimodal learning companion. Authorize any Chrome tab or video source to extract slides, transcribe speech, build grounded knowledge, and teach interactively.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
                <button
                  onClick={() => setAutoModalOpen(true)}
                  className="p-4 rounded-xl border border-amber-500/30 bg-slate-900/60 hover:bg-slate-850 hover:border-amber-400 transition-all cursor-pointer group text-left backdrop-blur-md"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <Zap className="w-4 h-4 text-amber-400 fill-current" />
                    <span className="text-xs font-bold text-amber-300">⚡ Auto Feature (10-15m)</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Ingest 11-hour / 100-video courses at 50x-100x speed, extract 16:9 slide changes, and auto-complete.
                  </p>
                </button>

                <button
                  onClick={handleLoadDemo}
                  className="p-4 rounded-xl border border-slate-700 bg-slate-900/60 hover:bg-slate-850 hover:border-sky-400 hover:shadow-metallic-subtle transition-all cursor-pointer group text-left backdrop-blur-md"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <Sparkles className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold text-slate-200 group-hover:text-sky-300">Explore Demo Course</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Pre-loaded with 7-concept MIT lecture, slide captures, and interactive exam quiz.
                  </p>
                </button>

                <button
                  onClick={() => setStartModalOpen(true)}
                  className="p-4 rounded-xl border border-slate-700 bg-slate-900/60 hover:bg-slate-850 hover:border-slate-500 hover:shadow-metallic-subtle transition-all cursor-pointer group text-left backdrop-blur-md"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <Radio className="w-4 h-4 text-slate-300" />
                    <span className="text-xs font-bold text-slate-200 group-hover:text-slate-100">Start Chrome Observation</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    Authorize any browser tab (YouTube, Coursera, Udemy, etc.) for live AI capture.
                  </p>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>Local SQLite Knowledge Base</span>
                <span>12 Interactive Teacher Modes</span>
                <span>Export 16:9 Slide PPTX & PDF</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Start Learning Modal */}
      <StartLearningModal
        isOpen={startModalOpen}
        onClose={() => setStartModalOpen(false)}
        onConfirmStart={handleConfirmStart}
      />

      {/* ⚡ Auto Feature HyperIngest & AutoPilot Modal */}
      <AutoPilotModal
        isOpen={autoModalOpen}
        onClose={() => setAutoModalOpen(false)}
        isCapturing={isCapturing}
        onStartChromeTabAutoPilot={async (title) => {
          setAutoModalOpen(false);
          await handleConfirmStart(title || "Autonomous Chrome Tab Course", "Chrome Tab Auto-Pilot");
        }}
        onSessionCreatedAndLoaded={async (sId) => {
          const updated = await api.listSessions();
          setSessions(updated);
          const s = updated.find(x => x.id === sId);
          if (s) selectSession(s);
        }}
        onQuickTeachPrompt={(promptText) => {
          handleSendMessage(promptText, 'simple');
          setCurrentTab('chat');
        }}
      />

      {/* Settings & AI Engine Configuration Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onProviderChanged={(prov, mod) => {
          setActiveProvider(prov);
          setActiveModel(mod);
        }}
      />

      {/* Google OAuth & Account Security Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        onAuthChange={setCurrentUser}
      />
    </div>
  );
}
export default App;
