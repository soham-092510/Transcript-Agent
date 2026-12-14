import React from 'react';
import {
  Play,
  MessageSquare,
  RotateCcw,
  Presentation,
  FileText,
  Image as ImageIcon,
  FileCheck,
  HelpCircle,
  Pin,
  Sparkles,
} from 'lucide-react';
import { LearningSession, Concept, LearnerProfile } from '../types';

interface SessionDashboardProps {
  session: LearningSession;
  concepts: Concept[];
  learnerProfile: LearnerProfile | null;
  onNavigateTab: (tab: string) => void;
  onQuickTeachConcept: (conceptName: string) => void;
  onGeneratePPT: () => void;
  onGeneratePDF: (type: 'teaching_report' | 'visual_pack') => void;
  onTogglePinConcept: (conceptId: string, currentPinned: boolean) => void;
}

export const SessionDashboard: React.FC<SessionDashboardProps> = ({
  session,
  concepts,
  learnerProfile,
  onNavigateTab,
  onQuickTeachConcept,
  onGeneratePPT,
  onGeneratePDF,
  onTogglePinConcept,
}) => {
  const durationMins = Math.floor(session.duration_sec / 60);
  const durationSecs = Math.floor(session.duration_sec % 60);
  const masteryPct = learnerProfile ? Math.round((learnerProfile.practice_accuracy || 0) * 100) : session.progress_pct;

  return (
    <div className="flex-1 overflow-y-auto bg-transparent p-6 lg:p-8 space-y-7 text-slate-200">
      {/* Hero Session Command Banner */}
      <div className="ll-cmd-panel rounded-2xl p-6 relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 text-[11px] font-bold uppercase tracking-wider">
                {session.source_platform}
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                ID: {session.id.slice(0, 14)}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">{session.title}</h1>
            <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
              Multimodal workspace automatically compiled from your screen region observation, Whisper speech transcript, and OCR slide intelligence.
            </p>
          </div>

          {/* Command Telemetry Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <MetricCard label="Processed" value={`${durationMins}m ${durationSecs}s`} sub="Audio & Vision" accent="text-cyan-300" />
            <MetricCard label="Concepts" value={concepts.length.toString()} sub="Knowledge Nodes" accent="text-violet-300" />
            <MetricCard label="Visual Slides" value={session.screenshot_count.toString()} sub="Clean Captures" accent="text-emerald-300" />
            <MetricCard label="Weak Areas" value={(learnerProfile?.weak_areas.length || 0).toString()} sub="To Reinforce" highlight />
          </div>
        </div>

        {/* Mastery Progress Bar */}
        <div className="mt-6 pt-4 border-t border-cyan-500/15">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-300 font-medium">Session Mastery & Concept Coverage</span>
            <span className="text-cyan-300 font-bold font-mono">{masteryPct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-900/90 border border-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-sky-500 to-violet-500 transition-all duration-500 rounded-full"
              style={{ width: `${Math.max(4, masteryPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Primary Quick Actions Command Grid */}
      <div>
        <h3 className="text-[11px] font-bold text-cyan-300/90 uppercase tracking-wider mb-3">
          Command Center Shortcuts
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <ActionButton
            iconBg="from-emerald-500/25 to-teal-900/40 border-emerald-400/40 text-emerald-300"
            icon={<Play className="w-4 h-4" />}
            title="Live Observation"
            desc="Resume screen & region capture"
            onClick={() => onNavigateTab('live')}
          />
          <ActionButton
            iconBg="from-cyan-500/25 to-blue-900/40 border-cyan-400/40 text-cyan-300"
            icon={<MessageSquare className="w-4 h-4" />}
            title="Ask AI Teacher"
            desc="Multimodal voice & text tutor"
            onClick={() => onNavigateTab('chat')}
          />
          <ActionButton
            iconBg="from-amber-500/25 to-orange-900/40 border-amber-400/40 text-amber-300"
            icon={<RotateCcw className="w-4 h-4" />}
            title="Revise Session"
            desc="Targeted exam summary"
            onClick={() => onQuickTeachConcept('Revise the entire module')}
          />
          <ActionButton
            iconBg="from-orange-500/25 to-rose-900/40 border-orange-400/40 text-orange-300"
            icon={<Presentation className="w-4 h-4" />}
            title="Generate PPT"
            desc="Clean region-filtered deck"
            onClick={onGeneratePPT}
          />
          <ActionButton
            iconBg="from-sky-500/25 to-indigo-900/40 border-sky-400/40 text-sky-300"
            icon={<FileText className="w-4 h-4" />}
            title="Teaching Report PDF"
            desc="Complete study guide"
            onClick={() => onGeneratePDF('teaching_report')}
          />
          <ActionButton
            iconBg="from-indigo-500/25 to-purple-900/40 border-indigo-400/40 text-indigo-300"
            icon={<ImageIcon className="w-4 h-4" />}
            title="Visual Study Pack"
            desc="Diagrams & clean slides"
            onClick={() => onGeneratePDF('visual_pack')}
          />
          <ActionButton
            iconBg="from-teal-500/25 to-cyan-900/40 border-teal-400/40 text-teal-300"
            icon={<FileCheck className="w-4 h-4" />}
            title="View Transcript"
            desc="Timestamped Whisper log"
            onClick={() => onNavigateTab('transcript')}
          />
          <ActionButton
            iconBg="from-violet-500/25 to-purple-900/40 border-violet-400/40 text-violet-300"
            icon={<HelpCircle className="w-4 h-4" />}
            title="Practice Quiz"
            desc="Interactive knowledge check"
            onClick={() => onNavigateTab('quiz')}
          />
        </div>
      </div>

      {/* Extracted Knowledge Concepts Grid */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[11px] font-bold text-cyan-300/90 uppercase tracking-wider">
            Grounded Lecture Concepts ({concepts.length})
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('chat')}
            className="text-xs text-cyan-400 font-semibold hover:text-cyan-300 cursor-pointer"
          >
            Teach All Concepts →
          </button>
        </div>

        {concepts.length === 0 ? (
          <div className="ll-cmd-panel p-8 rounded-2xl text-center text-xs text-slate-400">
            No concepts extracted yet. Capture lecture slides or speak to populate the concept base automatically.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {concepts.map((c) => (
              <div
                key={c.id}
                className="ll-cmd-panel p-4 rounded-2xl flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <h4 className="font-bold text-white text-sm">{c.name}</h4>
                    <button
                      type="button"
                      onClick={() => onTogglePinConcept(c.id, c.is_pinned)}
                      title={c.is_pinned ? 'Unpin' : 'Pin concept'}
                      className={`p-1 rounded transition-colors cursor-pointer ${
                        c.is_pinned ? 'text-amber-400' : 'text-slate-500 hover:text-slate-200'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-3 mb-3">
                    {c.definition}
                  </p>
                </div>

                <div className="pt-3 border-t border-cyan-500/15 flex items-center justify-between text-[11px]">
                  <span className="text-cyan-400 font-mono font-semibold">
                    {c.evidence_timestamp ? `[${c.evidence_timestamp}]` : 'Lesson'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onQuickTeachConcept(`Teach me about ${c.name}`)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    Teach Me
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const MetricCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
  accent?: string;
}> = ({ label, value, sub, highlight, accent }) => (
  <div
    className={`p-3 rounded-xl border backdrop-blur-md ${
      highlight
        ? 'bg-amber-500/15 border-amber-400/40'
        : 'bg-slate-900/75 border-cyan-500/20'
    }`}
  >
    <p className="text-[10px] uppercase font-bold text-slate-400">{label}</p>
    <p className={`text-xl font-bold font-mono my-0.5 ${highlight ? 'text-amber-300' : accent || 'text-white'}`}>
      {value}
    </p>
    <p className="text-[10px] text-slate-400 truncate">{sub}</p>
  </div>
);

const ActionButton: React.FC<{
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  desc: string;
  onClick: () => void;
}> = ({ icon, iconBg, title, desc, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="ll-cmd-panel p-3.5 rounded-2xl text-left transition-all group cursor-pointer"
  >
    <div className={`w-8 h-8 rounded-xl bg-gradient-to-br border flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform ${iconBg}`}>
      {icon}
    </div>
    <p className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors">{title}</p>
    <p className="text-[10px] text-slate-400 truncate mt-0.5">{desc}</p>
  </button>
);
