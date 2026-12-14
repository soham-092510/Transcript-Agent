import React from 'react';
import { 
  Pause, 
  Play, 
  Square, 
  Check, 
  Video, 
  User, 
  Cpu,
  Zap
} from 'lucide-react';
import { LearningSession } from '../types';

interface HumanControlBarProps {
  activeSession: LearningSession | null;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onSendCommand?: (cmd: string) => void;
  onOpenAutoPilot?: () => void;
  visualEnabled: boolean;
  setVisualEnabled: (val: boolean) => void;
  audioEnabled: boolean;
  setAudioEnabled: (val: boolean) => void;
  currentUser?: { id: string; email: string; name: string; picture: string } | null;
  onOpenAuth?: () => void;
  activeProvider?: string;
  activeModel?: string;
  onOpenSettings?: () => void;
}

export const HumanControlBar: React.FC<HumanControlBarProps> = ({
  activeSession,
  onPause,
  onResume,
  onStop,
  onOpenAutoPilot,
  visualEnabled,
  setVisualEnabled,
  audioEnabled,
  setAudioEnabled,
  currentUser,
  onOpenAuth,
  activeProvider = 'ollama',
  activeModel = 'qwen2.5:latest',
  onOpenSettings,
}) => {
  const isPaused = activeSession?.status === 'PAUSED';
  const totalSecs = Math.max(0, Math.floor(activeSession?.duration_sec || 0));
  const formattedDur = `${String(Math.floor(totalSecs / 60)).padStart(2, '0')}:${String(totalSecs % 60).padStart(2, '0')}`;

  return (
    <header className="h-16 bg-slate-950/75 backdrop-blur-xl border-b border-cyan-500/20 px-5 flex items-center justify-between z-20 shrink-0 shadow-2xl select-none">
      
      {/* LEFT: BRAND LOGO & TAGLINE MATCHING REFERENCE */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 via-sky-600 to-violet-600 flex items-center justify-center shadow-[0_0_16px_rgba(34,211,238,0.35)] text-white border border-cyan-400/50">
            <Video className="w-4 h-4 fill-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-bold text-sm text-white tracking-tight">
                LearnLens AI
              </h1>
            </div>
            <p className="text-[10px] text-cyan-300/90 font-medium">
              Watch. Listen. Understand. Interact. Master.
            </p>
          </div>
        </div>

        {/* Vertical divider */}
        <div className="h-7 w-[1px] bg-cyan-500/20 hidden md:block" />

        {/* CENTER-LEFT: ACTIVE SESSION TITLE & SOURCE PILL */}
        <div className="hidden md:flex flex-col">
          <h2 className="text-xs font-bold text-white truncate max-w-sm">
            {activeSession ? activeSession.title : 'Select or Start a Workspace'}
          </h2>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
              <span>{activeSession?.source_platform || 'Browser'} • Lecture Session</span>
            </span>
          </div>
        </div>
      </div>

      {/* CENTER-RIGHT & RIGHT CONTROLS */}
      <div className="flex items-center gap-4">
        
        {/* Observational Status Indicator & Telemetry Checks */}
        <div className="flex items-center gap-3 text-xs font-medium">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 border border-cyan-500/25">
            <span className={`w-2 h-2 rounded-full ${isPaused ? 'bg-amber-400' : 'bg-emerald-400'} animate-pulse`} />
            <span className={`text-[10px] font-bold uppercase tracking-wider ${isPaused ? 'text-amber-400' : 'text-emerald-300'}`}>
              {isPaused ? 'PAUSED' : activeSession?.status || 'READY'}
            </span>
            <span className="text-[11px] font-mono text-cyan-300 ml-0.5">
              {formattedDur}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setAudioEnabled(!audioEnabled)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md border cursor-pointer ${
                audioEnabled ? 'bg-slate-800/80 border-slate-700 text-slate-200' : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
            >
              <span>Audio</span>
              {audioEnabled && <Check className="w-3 h-3 text-sky-400 stroke-[2.5]" />}
            </button>
            <button
              type="button"
              onClick={() => setVisualEnabled(!visualEnabled)}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md border cursor-pointer ${
                visualEnabled ? 'bg-slate-800/80 border-slate-700 text-slate-200' : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
            >
              <span>Vision</span>
              {visualEnabled && <Check className="w-3 h-3 text-sky-400 stroke-[2.5]" />}
            </button>
          </div>

          {/* 1-Click Active LLM Provider Pill */}
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              title={`Active Intelligence Engine: ${activeProvider.toUpperCase()} (${activeModel}). Click to switch Ollama / GPT / Gemini / Claude.`}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 text-[11px] font-bold cursor-pointer transition-colors"
            >
              <Cpu className="w-3.5 h-3.5 text-sky-400" />
              <span className="uppercase">{activeProvider}</span>
            </button>
          )}

          {onOpenAutoPilot && (
            <button
              type="button"
              onClick={onOpenAutoPilot}
              className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-[11px] font-bold cursor-pointer"
            >
              <Zap className="w-3 h-3 fill-amber-300" />
              AUTO
            </button>
          )}
        </div>

        {/* Action Buttons: Pause & Stop */}
        <div className="flex items-center gap-2">
          {isPaused ? (
            <button
              onClick={onResume}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 hover:border-slate-500 text-slate-200 text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current text-sky-400" />
              <span>Resume</span>
            </button>
          ) : (
            <button
              onClick={onPause}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 hover:border-slate-500 text-slate-200 text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Pause className="w-3 h-3 text-slate-300" />
              <span>Pause</span>
            </button>
          )}

          <button
            onClick={onStop}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-500 border border-rose-400/40 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Stop</span>
          </button>
        </div>

        {/* User Profile / Google Auth Trigger */}
        <div className="flex items-center pl-2 border-l border-white/10">
          <button
            onClick={onOpenAuth}
            title={currentUser ? `Signed in as ${currentUser.name} (${currentUser.email})` : 'Continue with Google'}
            className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 hover:border-sky-500/50 transition-all cursor-pointer group shadow-sm"
          >
            {currentUser?.picture ? (
              <img
                src={currentUser.picture}
                alt={currentUser.name}
                className="w-6 h-6 rounded-full object-cover border border-sky-400/50"
              />
            ) : (
              <div className="w-6 h-6 rounded-full bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 font-bold text-[10px]">
                {currentUser?.name ? currentUser.name[0].toUpperCase() : <User className="w-3 h-3" />}
              </div>
            )}
            <div className="flex flex-col text-left max-w-[110px]">
              <span className="text-[11px] font-semibold text-slate-200 group-hover:text-white truncate leading-tight">
                {currentUser?.name || 'Sign In'}
              </span>
              <span className="text-[9px] text-slate-400 truncate leading-tight">
                {currentUser ? 'Google' : 'Guest'}
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
