import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Radio,
  Sparkles,
  CheckCircle2,
  Square,
  Download,
  Bot,
  ChevronDown,
} from 'lucide-react';
import { api, getExportDownloadUrl } from '../services/api';
import { AITeacherOrb, OrbState } from './AITeacherOrb';

type VoiceStatus = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING' | 'INTERRUPTED' | 'PAUSED';

interface VoiceCompanionPanelProps {
  sessionId: string;
  activeFrameId?: string;
  currentTimestampSec?: number;
  onVoiceTurnCompleted?: (replyData: any) => void;
  variant?: 'bar' | 'command_orb';
  latestTextReply?: string;
  isChatLoading?: boolean;
}

const VOICE_QUICK_COMMANDS = [
  'Explain the current slide',
  'Why does this formula work?',
  'Give me a simpler example',
  'Create a diagram for this concept',
  'Mark this topic as important',
  'Generate revision notes from the last 20 minutes',
  "Create a presentation from today's lecture",
  'Quiz me on everything taught so far',
];

export const VoiceCompanionPanel: React.FC<VoiceCompanionPanelProps> = ({
  sessionId,
  activeFrameId,
  currentTimestampSec,
  onVoiceTurnCompleted,
  variant = 'bar',
  latestTextReply,
  isChatLoading = false,
}) => {
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('IDLE');
  const [continuousMode, setContinuousMode] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastReply, setLastReply] = useState<any | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<{ query: string; prompt: string } | null>(null);
  const [showMoreCommands, setShowMoreCommands] = useState(false);

  const recognitionRef = useRef<any>(null);
  const continuousRef = useRef(false);

  useEffect(() => {
    continuousRef.current = continuousMode;
  }, [continuousMode]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
        window.speechSynthesis?.cancel();
      } catch (_) {}
    };
  }, []);

  const interruptSpeech = () => {
    try {
      window.speechSynthesis?.cancel();
    } catch (_) {}
    if (voiceStatus === 'SPEAKING') {
      setVoiceStatus('INTERRUPTED');
    }
  };

  const speakResponse = (text: string) => {
    if (ttsMuted || !text || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.03;
      utter.onstart = () => setVoiceStatus('SPEAKING');
      utter.onend = () => {
        setVoiceStatus('IDLE');
        if (continuousRef.current) {
          startListening(false);
        }
      };
      utter.onerror = () => setVoiceStatus('IDLE');
      window.speechSynthesis.speak(utter);
    } catch (_) {
      setVoiceStatus('IDLE');
    }
  };

  const submitVoiceQuery = async (text: string, confirmAction: boolean = false) => {
    const clean = text.trim();
    if (!clean) return;
    interruptSpeech();
    setVoiceStatus('PROCESSING');
    setPendingConfirmation(null);

    try {
      const res = await api.sendVoiceInteraction(sessionId, {
        transcript: clean,
        confirm_action: confirmAction,
        current_timestamp_sec: currentTimestampSec,
        active_frame_id: activeFrameId,
        voice_mode: continuousRef.current ? 'continuous' : 'push_to_talk',
      });

      setLastReply(res);
      if (res.requires_confirmation) {
        setPendingConfirmation({ query: clean, prompt: res.response });
      }
      if (onVoiceTurnCompleted) {
        onVoiceTurnCompleted(res);
      }
      if (res.speech_summary && !ttsMuted) {
        speakResponse(res.speech_summary);
      } else {
        setVoiceStatus('IDLE');
      }
    } catch (err) {
      console.error('Voice agent error:', err);
      setVoiceStatus('IDLE');
    }
  };

  const startListening = (interruptOngoing: boolean = true) => {
    if (interruptOngoing) interruptSpeech();
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Speech recognition is not supported in this browser. Type your command below instead.');
      return;
    }

    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-US';

      let finalCaptured = '';
      rec.onstart = () => {
        setLiveTranscript('');
        setVoiceStatus('LISTENING');
      };
      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalCaptured += ` ${piece}`;
          else interim += piece;
        }
        setLiveTranscript((finalCaptured + ' ' + interim).trim());
      };
      rec.onend = () => {
        const text = finalCaptured.trim();
        if (text) {
          submitVoiceQuery(text, false);
        } else {
          setVoiceStatus('IDLE');
        }
      };
      rec.onerror = () => setVoiceStatus('IDLE');
      rec.start();
    } catch (_) {
      setVoiceStatus('IDLE');
    }
  };

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch (_) {}
    setVoiceStatus('IDLE');
  };

  const statusBadgeColor =
    voiceStatus === 'LISTENING' ? 'bg-rose-100 text-rose-700 border-rose-300' :
    voiceStatus === 'PROCESSING' ? 'bg-amber-100 text-amber-800 border-amber-300' :
    voiceStatus === 'SPEAKING' ? 'bg-sky-100 text-sky-800 border-sky-300' :
    voiceStatus === 'INTERRUPTED' ? 'bg-slate-200 text-slate-700 border-slate-300' :
    'bg-emerald-50 text-emerald-700 border-emerald-200';

  const orbState: OrbState =
    voiceStatus === 'LISTENING'
      ? 'listening'
      : voiceStatus === 'PROCESSING' || isChatLoading
      ? 'thinking'
      : voiceStatus === 'SPEAKING'
      ? 'speaking'
      : 'idle';

  if (variant === 'command_orb') {
    const bubbleText =
      liveTranscript
        ? `Heard: "${liveTranscript}"`
        : lastReply?.speech_summary ||
          latestTextReply ||
          'Ask me to explain the highlighted slide, verify a formula, or quiz you.';
    return (
      <div className="space-y-2.5">
        {/* Compact Status & Voice Toggle Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                orbState === 'listening'
                  ? 'bg-rose-400 animate-ping'
                  : orbState === 'thinking'
                  ? 'bg-violet-400 animate-pulse'
                  : orbState === 'speaking'
                  ? 'bg-teal-400 animate-pulse'
                  : 'bg-emerald-400'
              }`}
            />
            <span className="text-[11px] font-semibold text-emerald-300">
              {orbState === 'listening'
                ? 'Listening...'
                : orbState === 'thinking'
                ? 'Thinking...'
                : orbState === 'speaking'
                ? 'Speaking...'
                : 'Online'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900/70 border border-slate-700/80 text-[10px] text-slate-300 cursor-pointer"
              title="Opt-in continuous voice conversation"
            >
              <input
                type="checkbox"
                checked={continuousMode}
                onChange={(e) => {
                  setContinuousMode(e.target.checked);
                  if (!e.target.checked) stopListening();
                }}
                className="accent-cyan-400 w-3 h-3"
              />
              Hands-free
            </label>
            <button
              type="button"
              onClick={() => {
                if (!ttsMuted) interruptSpeech();
                setTtsMuted(!ttsMuted);
              }}
              className={`p-1 rounded-lg border text-[11px] cursor-pointer ${
                ttsMuted
                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                  : 'bg-slate-900/70 text-cyan-300 border-slate-700/80'
              }`}
              title={ttsMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
            >
              {ttsMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Floating Animated AI Companion Orb */}
        <div className="flex justify-center py-0.5">
          <AITeacherOrb state={orbState} size={86} />
        </div>

        {/* Speech Bubble / Live Response */}
        <div className="p-2.5 rounded-xl bg-slate-900/85 border border-cyan-400/30 shadow-inner text-[11px] text-slate-100 leading-relaxed max-h-[82px] overflow-y-auto scrollbar-thin">
          <p>{bubbleText}</p>
          {lastReply?.download_url && (
            <a
              href={getExportDownloadUrl(lastReply.download_url)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded bg-teal-600 text-white text-[10px] font-bold"
            >
              <Download className="w-3 h-3" /> Open Generated Artifact
            </a>
          )}
        </div>

        {pendingConfirmation && (
          <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-200 flex items-center justify-between gap-2">
            <span className="truncate">{pendingConfirmation.prompt}</span>
            <button
              type="button"
              onClick={() => submitVoiceQuery(pendingConfirmation.query, true)}
              className="px-2 py-0.5 rounded bg-cyan-500 text-slate-950 font-bold shrink-0 cursor-pointer"
            >
              Confirm
            </button>
          </div>
        )}

        {/* Audio Waveform Bars */}
        <div className="flex items-center justify-center gap-1 py-1">
          {[8, 16, 26, 14, 22, 30, 16, 28, 12, 24, 28, 14, 20, 26, 14, 10].map((h, idx) => (
            <span
              key={idx}
              style={{ height: `${orbState === 'listening' || orbState === 'speaking' ? h : Math.max(4, Math.round(h * 0.45))}px` }}
              className={`w-1 rounded-full transition-all duration-200 ${
                orbState === 'listening' || orbState === 'speaking'
                  ? 'bg-gradient-to-t from-cyan-400 to-violet-400 animate-pulse'
                  : 'bg-cyan-500/35'
              }`}
            />
          ))}
        </div>

        {/* Tap to Speak CTA */}
        <div className="flex items-center gap-2">
          {voiceStatus === 'LISTENING' ? (
            <button
              type="button"
              onClick={stopListening}
              className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg animate-pulse cursor-pointer"
            >
              <MicOff className="w-3.5 h-3.5" /> Stop Listening
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startListening(true)}
              className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(56,189,248,0.35)] transition-all cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" /> Tap to Speak
            </button>
          )}
          {voiceStatus === 'SPEAKING' && (
            <button
              type="button"
              onClick={interruptSpeech}
              className="px-2.5 py-2 rounded-xl bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              title="Stop speaking"
            >
              <Square className="w-3 h-3 fill-white" />
            </button>
          )}
        </div>

        {/* Quick Voice Prompt Chips */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {['Explain the current slide', 'Give me a simpler example'].map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => submitVoiceQuery(cmd, false)}
              className="px-2 py-1 rounded-lg bg-slate-900/75 hover:bg-cyan-500/20 border border-slate-700/80 hover:border-cyan-400/50 text-[10px] font-medium text-slate-200 transition-colors cursor-pointer"
            >
              {cmd === 'Explain the current slide' ? 'Explain this slide' : 'Give an example'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowMoreCommands(!showMoreCommands)}
            className="px-2 py-1 rounded-lg bg-slate-900/75 border border-slate-700/80 text-[10px] text-slate-300 hover:text-cyan-300 flex items-center gap-0.5 cursor-pointer"
          >
            More <ChevronDown className="w-3 h-3" />
          </button>
        </div>

        {showMoreCommands && (
          <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-800/80">
            {VOICE_QUICK_COMMANDS.slice(2).map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => {
                  setShowMoreCommands(false);
                  submitVoiceQuery(cmd, false);
                }}
                className="px-2 py-0.5 rounded bg-slate-900 text-slate-300 hover:text-cyan-300 border border-slate-800 text-[9.5px] cursor-pointer"
              >
                {cmd}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900">Agentic AI Voice Companion</h3>
            <p className="text-[10px] text-slate-500">Push-to-talk or opt-in hands-free tutor with interruptible voice</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeColor}`}>
            {voiceStatus}
          </span>

          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg cursor-pointer">
            <input
              type="checkbox"
              checked={continuousMode}
              onChange={(e) => {
                setContinuousMode(e.target.checked);
                if (!e.target.checked) stopListening();
              }}
              className="accent-sky-600"
            />
            Continuous Conversation
          </label>

          <button
            type="button"
            onClick={() => {
              if (!ttsMuted) interruptSpeech();
              setTtsMuted(!ttsMuted);
            }}
            className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
              ttsMuted ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
            title={ttsMuted ? 'Unmute AI Voice' : 'Mute AI Voice'}
          >
            {ttsMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {voiceStatus === 'SPEAKING' && (
            <button
              type="button"
              onClick={interruptSpeech}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-white" /> Interrupt
            </button>
          )}

          {voiceStatus === 'LISTENING' ? (
            <button
              type="button"
              onClick={stopListening}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer animate-pulse"
            >
              <MicOff className="w-3.5 h-3.5" /> Stop Listening
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startListening(true)}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" /> Push to Talk
            </button>
          )}
        </div>
      </div>

      {/* Live Hearing Ticker */}
      {liveTranscript && (
        <div className="p-2 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900 font-medium flex items-center gap-2">
          <Radio className="w-3.5 h-3.5 text-rose-500 animate-pulse shrink-0" />
          <span>Heard: "{liveTranscript}"</span>
        </div>
      )}

      {/* Confirmation Gate for Consequential Autonomous Actions */}
      {pendingConfirmation && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-3">
          <p className="text-xs text-amber-900 font-medium">{pendingConfirmation.prompt}</p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingConfirmation(null)}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => submitVoiceQuery(pendingConfirmation.query, true)}
              className="px-3 py-1 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
            >
              Confirm & Run
            </button>
          </div>
        </div>
      )}

      {/* One-Click Natural Voice Commands */}
      <div className="flex flex-wrap gap-1.5">
        {VOICE_QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => submitVoiceQuery(cmd, false)}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-800 border border-slate-200 hover:border-sky-300 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
          >
            "{cmd}"
          </button>
        ))}
      </div>

      {/* Agent Orchestration Trace & Action Outputs */}
      {lastReply && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              <span className="font-bold text-slate-800">{lastReply.agent_used}</span>
              {(lastReply.pipeline_trace || []).map((step: any, i: number) => (
                <span key={i} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600">
                  {step.agent}
                </span>
              ))}
            </div>
            {lastReply.download_url && (
              <a
                href={getExportDownloadUrl(lastReply.download_url)}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1"
              >
                <Download className="w-3 h-3" /> Download Artifact
              </a>
            )}
            {lastReply.diagram_url && (
              <a
                href={getExportDownloadUrl(lastReply.diagram_url)}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[11px] font-bold flex items-center gap-1"
              >
                <CheckCircle2 className="w-3 h-3" /> Open Diagram
              </a>
            )}
          </div>
          <p className="text-slate-700 leading-relaxed whitespace-pre-line">{lastReply.speech_summary || lastReply.response}</p>
        </div>
      )}
    </div>
  );
};
