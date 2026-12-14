import React, { useEffect, useState } from 'react';
import {
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Network,
  Clock,
  Sparkles,
} from 'lucide-react';
import { LearnerProfile, LearningSession } from '../types';
import { api } from '../services/api';

interface LearnerProfileViewProps {
  session: LearningSession;
  profile: LearnerProfile | null;
  onTeachAgain: (conceptName: string) => void;
}

export const LearnerProfileView: React.FC<LearnerProfileViewProps> = ({
  session,
  profile,
  onTeachAgain,
}) => {
  const [graphData, setGraphData] = useState<any | null>(null);
  const [strategyData, setStrategyData] = useState<any | null>(null);

  useEffect(() => {
    if (!session?.id) return;
    Promise.all([
      api.getKnowledgeGraph(session.id).catch(() => null),
      api.getLearningStrategy(session.id).catch(() => null),
    ]).then(([g, s]) => {
      if (g) setGraphData(g);
      if (s) setStrategyData(s);
    });
  }, [session?.id]);

  if (!profile) {
    return (
      <div className="flex-1 overflow-y-auto bg-transparent p-8 text-center text-slate-400 text-xs">
        Loading learner profile & knowledge graph...
      </div>
    );
  }

  const accuracyPct = strategyData ? Math.round(strategyData.accuracy_pct || 0) : Math.round(profile.practice_accuracy * 100);
  const weakAreas: string[] = strategyData?.weak_areas || profile.weak_areas || [];
  const recommendations: string[] = strategyData?.recommendations || [];

  return (
    <div className="flex-1 overflow-y-auto bg-transparent p-6 lg:p-8 space-y-6 text-slate-200">
      <div className="ll-cmd-panel p-5 rounded-2xl">
        <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-cyan-400" />
          Personal Knowledge Tracker & Concept Graph
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Tracks mastered concepts, quiz accuracy, knowledge dependencies, and multimodal lecture timeline grounded in observed evidence.
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="ll-cmd-panel p-4 rounded-2xl">
          <p className="text-[11px] font-bold text-slate-400 uppercase">Questions Asked</p>
          <p className="text-2xl font-bold text-white font-mono mt-1">{profile.questions_asked_count}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Interactive Doubts</p>
        </div>

        <div className="ll-cmd-panel p-4 rounded-2xl">
          <p className="text-[11px] font-bold text-emerald-400 uppercase">Concepts Grasped</p>
          <p className="text-2xl font-bold text-emerald-300 font-mono mt-1">{profile.concepts_grasped.length}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Verified via Assessment</p>
        </div>

        <div className="ll-cmd-panel p-4 rounded-2xl">
          <p className="text-[11px] font-bold text-amber-400 uppercase">Weak Areas</p>
          <p className="text-2xl font-bold text-amber-300 font-mono mt-1">{weakAreas.length}</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Evidence-Backed Gaps</p>
        </div>

        <div className="ll-cmd-panel p-4 rounded-2xl">
          <p className="text-[11px] font-bold text-cyan-400 uppercase">Practice Accuracy</p>
          <p className="text-2xl font-bold text-cyan-300 font-mono mt-1">{accuracyPct}%</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Quiz Performance</p>
        </div>
      </div>

      {/* Gap Remediation + Knowledge Graph */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ll-cmd-panel p-5 rounded-2xl space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-white text-sm">Learning Strategy Agent: Gap Remediation</h3>
          </div>

          {recommendations.length > 0 && (
            <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/30 space-y-1 text-xs text-cyan-100">
              <p className="font-bold flex items-center gap-1 text-cyan-300">
                <Sparkles className="w-3.5 h-3.5" /> Next Study Actions:
              </p>
              {recommendations.map((rec, i) => (
                <p key={i} className="text-[11px]">• {rec}</p>
              ))}
            </div>
          )}

          {weakAreas.length === 0 ? (
            <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              No knowledge gaps flagged from quiz answers yet! Run Practice Quiz to verify mastery.
            </div>
          ) : (
            <div className="space-y-2">
              {weakAreas.map((w, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-xs text-white">{w}</p>
                    <p className="text-[11px] text-slate-400">Recommended: Re-explain mechanism & inspect linked slide.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTeachAgain(w)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Teach Again
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Concept Relationship Graph */}
        <div className="ll-cmd-panel p-5 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Network className="w-4 h-4 text-teal-400" />
              Session Knowledge Graph ({graphData?.nodes?.length || 0} Concepts)
            </h3>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1 scrollbar-thin">
            {(graphData?.edges || []).length > 0 ? (
              graphData.edges.map((e: any, i: number) => (
                <div
                  key={i}
                  onClick={() => onTeachAgain(e.source)}
                  className="p-2.5 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-cyan-300">{e.source}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[10px] font-mono text-slate-400">
                      {e.relation}
                    </span>
                    <span className="font-bold text-teal-300">{e.target}</span>
                  </div>
                  {e.timestamp && <span className="text-[10px] font-mono text-slate-400">[{e.timestamp}]</span>}
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 italic">Capture slides or transcripts to build concept connections automatically.</p>
            )}
          </div>
        </div>
      </div>

      {/* Unified Multimodal Timeline */}
      {graphData?.timeline && graphData.timeline.length > 0 && (
        <div className="ll-cmd-panel p-5 rounded-2xl space-y-3">
          <h3 className="font-bold text-white text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            Unified Multimodal Lecture Timeline (Slides + Speech + Concepts)
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1 scrollbar-thin">
            {graphData.timeline.slice(-12).map((item: any, idx: number) => (
              <div key={idx} className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-start gap-3 text-xs">
                <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 font-mono text-[10px] font-bold shrink-0">
                  {item.timestamp}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[10px] font-bold text-slate-300 shrink-0">
                  {item.category}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-white">{item.title}</p>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{item.summary}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
