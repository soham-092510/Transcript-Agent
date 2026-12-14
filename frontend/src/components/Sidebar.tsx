import React from 'react';
import { 
  Home, 
  Radio, 
  GraduationCap, 
  FileText, 
  Layers, 
  Lightbulb, 
  Target, 
  Package, 
  Plus, 
  Sparkles, 
  Trash2, 
  ChevronRight, 
  Settings,
  Search,
  CheckCircle2
} from 'lucide-react';
import { LearningSession, SystemStatus } from '../types';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  sessions: LearningSession[];
  activeSession: LearningSession | null;
  onSelectSession: (s: LearningSession) => void;
  onDeleteSession: (id: string) => void;
  onStartLearning: () => void;
  onLoadDemo: () => void;
  onOpenVideoImport: () => void;
  onOpenQuizImport: () => void;
  systemStatus: SystemStatus | null;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onOpenSettings?: () => void;
  masteryPercent?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  sessions,
  activeSession,
  onSelectSession,
  onDeleteSession,
  onStartLearning,
  onLoadDemo,
  onOpenVideoImport,
  onOpenQuizImport,
  systemStatus,
  searchQuery,
  setSearchQuery,
  onOpenSettings,
  masteryPercent = 0,
}) => {
  const filteredSessions = sessions.filter((s) => {
    if (!searchQuery || !searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (s.title && s.title.toLowerCase().includes(q)) ||
      (s.source_platform && s.source_platform.toLowerCase().includes(q))
    );
  });


  return (
    <aside className="w-56 bg-slate-900/60 backdrop-blur-xl border-r border-white/10 flex flex-col h-screen select-none shrink-0 z-30 shadow-2xl">
      
      {/* Top "+ New Workspace" Action Button */}
      <div className="p-3.5 pb-2">
        <button
          onClick={onStartLearning}
          className="w-full py-2 px-3.5 rounded-xl metallic-accent-btn text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-metallic-subtle transition-all transform active:scale-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>New Workspace</span>
        </button>
      </div>

      {/* Main Navigation Workspace Items */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4 scrollbar-none">
        
        {/* WORKSPACE SECTION */}
        <div className="space-y-1">
          <p className="px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
            WORKSPACE
          </p>
          
          <SidebarNavItem
            icon={<Home className="w-3.5 h-3.5" />}
            label="Overview"
            active={currentTab === 'dashboard'}
            onClick={() => setCurrentTab('dashboard')}
          />
          <SidebarNavItem
            icon={<Radio className="w-3.5 h-3.5" />}
            label="Live"
            active={currentTab === 'live'}
            onClick={() => setCurrentTab('live')}
            isLiveDot={true}
          />
          <SidebarNavItem
            icon={<GraduationCap className="w-3.5 h-3.5" />}
            label="Teacher"
            active={currentTab === 'chat'}
            onClick={() => setCurrentTab('chat')}
          />
          <SidebarNavItem
            icon={<FileText className="w-3.5 h-3.5" />}
            label="Transcript"
            active={currentTab === 'transcript'}
            onClick={() => setCurrentTab('transcript')}
          />
          <SidebarNavItem
            icon={<Layers className="w-3.5 h-3.5" />}
            label="Slides"
            active={currentTab === 'slides'}
            onClick={() => setCurrentTab('slides')}
          />
          <SidebarNavItem
            icon={<Lightbulb className="w-3.5 h-3.5" />}
            label="Knowledge"
            active={currentTab === 'learner'}
            onClick={() => setCurrentTab('learner')}
          />
          <SidebarNavItem
            icon={<Target className="w-3.5 h-3.5" />}
            label="Practice"
            active={currentTab === 'quiz'}
            onClick={() => setCurrentTab('quiz')}
          />
          <SidebarNavItem
            icon={<Package className="w-3.5 h-3.5" />}
            label="Artifacts"
            active={currentTab === 'artifacts'}
            onClick={() => setCurrentTab('artifacts')}
          />
        </div>

        {/* SESSIONS SECTION */}
        <div className="space-y-1 pt-2 border-t border-white/10 flex-1 flex flex-col min-h-[160px]">
          <div className="flex items-center justify-between px-2 mb-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              SESSIONS ({sessions.length})
            </p>
          </div>

          {/* Search Box */}
          {sessions.length > 3 && (
            <div className="px-1 mb-1.5">
              <div className="relative">
                <Search className="w-3 h-3 absolute left-2 top-2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter sessions..."
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-lg pl-6 pr-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 transition-colors"
                />
              </div>
            </div>
          )}

          <div className="space-y-1 overflow-y-auto max-h-[220px] pr-1 scrollbar-thin scrollbar-thumb-slate-800">
            {filteredSessions.length > 0 ? (
              filteredSessions.map((sess, idx) => {
                const isSelected = activeSession?.id === sess.id;
                return (
                  <div
                    key={sess.id || idx}
                    onClick={() => onSelectSession(sess)}
                    className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-slate-800 text-sky-400 font-semibold border border-slate-700 shadow-metallic-subtle'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex flex-col min-w-0 pr-1 flex-1">
                      <div className="flex items-center gap-1.5">
                        <FileText className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-sky-400' : 'text-slate-500'}`} />
                        <span className="truncate text-[11px] font-medium">{sess.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 pl-5 text-[9px] text-slate-500">
                        {sess.screenshot_count ? (
                          <span className="text-sky-400/90 font-mono">{sess.screenshot_count} slides</span>
                        ) : null}
                        {sess.source_platform && (
                          <span className="truncate">· {sess.source_platform}</span>
                        )}
                      </div>
                    </div>
                    {sess.id !== 'demo_cybersecurity_module_2' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Delete session "${sess.title}"?`)) {
                            onDeleteSession(sess.id);
                          }
                        }}
                        title="Delete Session"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-500 hover:text-rose-400 transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="px-2 py-3 text-center text-[10px] text-slate-500 italic">
                {searchQuery ? 'No matching sessions' : 'No recorded sessions yet'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Mastery Ring + Settings Matching Command Center Layout */}
      <div className="p-3 border-t border-cyan-500/15 space-y-2.5 bg-transparent shrink-0">
        <div className="p-2.5 rounded-xl ll-cmd-panel flex items-center gap-3">
          <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 36 36" className="w-11 h-11 -rotate-90">
              <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="3.5" />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="3.5"
                strokeDasharray={`${Math.max(8, Math.round((masteryPercent / 100) * 94.2))} 100`}
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute text-[10px] font-bold text-white font-mono">
              {masteryPercent}%
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Learning Progress</p>
            <p className="text-xs font-bold text-cyan-300 truncate">Overall Mastery</p>
            <p className="text-[10px] text-emerald-400 font-semibold">
              {activeSession ? `${activeSession.concept_count || 0} concepts mapped` : 'Select a session'}
            </p>
          </div>
        </div>

        {/* Upgrade / Better Learning with AI Card */}
        <button
          onClick={onLoadDemo}
          className="w-full p-2.5 rounded-xl metallic-card border border-slate-700/70 hover:border-slate-500 flex items-center justify-between text-left transition-all group cursor-pointer shadow-metallic-subtle"
        >
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-slate-800 border border-slate-700 text-sky-400 flex items-center justify-center shrink-0 shadow-sm">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold text-slate-200 group-hover:text-sky-300 transition-colors">
              Better learning with AI
            </span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-300 transition-transform group-hover:translate-x-0.5" />
        </button>

        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            className="w-full py-2 px-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/40 flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-sky-300 transition-all cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Settings className="w-3.5 h-3.5 text-sky-400" />
              AI Provider & Audio Settings
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
          </button>
        )}
      </div>
    </aside>
  );
};

const SidebarNavItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
  isLiveDot?: boolean;
}> = ({ icon, label, active, onClick, isLiveDot }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
      active
        ? 'bg-slate-800 text-sky-400 font-bold border border-slate-700 shadow-metallic-subtle'
        : 'text-slate-400 hover:text-white hover:bg-slate-800/50 font-medium'
    }`}
  >
    <div className={`shrink-0 ${active ? 'text-sky-400' : 'text-slate-400'}`}>
      {icon}
    </div>
    <span className="truncate text-[11px]">{label}</span>
    {isLiveDot && active && (
      <span className="w-1.5 h-1.5 rounded-full bg-sky-400 ml-auto shrink-0 animate-pulse shadow-metallic-subtle" />
    )}
  </button>
);
