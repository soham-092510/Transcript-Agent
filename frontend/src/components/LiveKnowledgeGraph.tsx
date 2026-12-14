import React, { useState } from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';
import { Concept } from '../types';

interface LiveKnowledgeGraphProps {
  sessionTitle: string;
  concepts: Concept[];
  onSelectConcept: (conceptName: string) => void;
  onViewAll: () => void;
}

const NODE_COLORS = [
  { bg: 'from-emerald-500/30 to-teal-900/60', border: 'border-emerald-400/70', stroke: '#34D399', text: 'text-emerald-200' },
  { bg: 'from-amber-500/30 to-orange-900/60', border: 'border-amber-400/70', stroke: '#FBBF24', text: 'text-amber-200' },
  { bg: 'from-sky-500/30 to-blue-900/60', border: 'border-sky-400/70', stroke: '#38BDF8', text: 'text-sky-200' },
  { bg: 'from-violet-500/30 to-purple-900/60', border: 'border-violet-400/70', stroke: '#C084FC', text: 'text-violet-200' },
  { bg: 'from-cyan-500/30 to-teal-900/60', border: 'border-cyan-400/70', stroke: '#22D3EE', text: 'text-cyan-200' },
];

const SATELLITE_COORDS = [
  { x: 50, y: 17 },
  { x: 84, y: 36 },
  { x: 78, y: 79 },
  { x: 22, y: 79 },
  { x: 16, y: 36 },
];

/**
 * Interactive SVG + HTML Concept Knowledge Graph node map.
 * Displays real extracted session concepts orbiting the lecture hub; clicking a node opens AI explanation.
 */
export const LiveKnowledgeGraph: React.FC<LiveKnowledgeGraphProps> = ({
  sessionTitle,
  concepts,
  onSelectConcept,
  onViewAll,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const hubLabel =
    sessionTitle.length > 20 ? `${sessionTitle.slice(0, 18)}…` : sessionTitle || 'Core Topic';

  const displayNodes =
    concepts.length > 0
      ? concepts.slice(0, 5)
      : [
          { id: 'k1', name: 'Core Principle', evidence_timestamp: '00:00' } as Concept,
          { id: 'k2', name: 'Mechanism', evidence_timestamp: '01:00' } as Concept,
          { id: 'k3', name: 'Formula / Logic', evidence_timestamp: '02:00' } as Concept,
          { id: 'k4', name: 'Key Example', evidence_timestamp: '03:00' } as Concept,
          { id: 'k5', name: 'Applications', evidence_timestamp: '04:00' } as Concept,
        ];

  return (
    <div className="ll-cmd-panel p-4 rounded-2xl flex flex-col justify-between">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          <h3 className="text-xs font-bold text-slate-100 tracking-tight">Knowledge Graph</h3>
          {concepts.length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-mono">
              {concepts.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-0.5 cursor-pointer"
        >
          <span>View All</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Interactive Orbital Concept Canvas */}
      <div className="relative w-full h-[218px] rounded-xl bg-slate-950/65 border border-cyan-500/15 overflow-hidden">
        {/* SVG Edges */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
          {displayNodes.map((_, i) => {
            const pt = SATELLITE_COORDS[i % SATELLITE_COORDS.length];
            const pal = NODE_COLORS[i % NODE_COLORS.length];
            const isHot = hoveredIdx === i;
            return (
              <line
                key={i}
                x1="50"
                y1="50"
                x2={pt.x}
                y2={pt.y}
                stroke={pal.stroke}
                strokeWidth={isHot ? '1.1' : '0.65'}
                strokeOpacity={isHot ? '0.95' : '0.45'}
                strokeDasharray={isHot ? undefined : '2 1.5'}
              />
            );
          })}
          {/* Outer faint constellation ring */}
          <circle cx="50" cy="50" r="34" fill="none" stroke="#38BDF8" strokeOpacity="0.12" strokeWidth="0.5" />
        </svg>

        {/* Central Topic Hub */}
        <button
          type="button"
          onClick={() => onSelectConcept(`Summarize the big picture of ${sessionTitle}`)}
          title={`Central Topic: ${sessionTitle}`}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[78px] h-[78px] rounded-full bg-gradient-to-br from-sky-500/40 via-indigo-600/45 to-slate-900 border-2 border-cyan-400/70 shadow-[0_0_24px_rgba(56,189,248,0.4)] flex flex-col items-center justify-center text-center p-1.5 hover:scale-105 transition-transform cursor-pointer z-10"
        >
          <span className="text-[9px] font-bold text-white leading-tight line-clamp-2">{hubLabel}</span>
          <span className="text-[8px] font-mono text-cyan-300 mt-0.5">
            {concepts.length > 0 ? 'Live Hub' : 'Ready'}
          </span>
        </button>

        {/* Orbiting Satellite Concept Nodes */}
        {displayNodes.map((node, i) => {
          const pt = SATELLITE_COORDS[i % SATELLITE_COORDS.length];
          const pal = NODE_COLORS[i % NODE_COLORS.length];
          const shortName = node.name.length > 15 ? `${node.name.slice(0, 13)}…` : node.name;
          return (
            <button
              key={node.id || i}
              type="button"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectConcept(`Explain "${node.name}" clearly with an example from this lecture`)}
              title={
                node.evidence_timestamp
                  ? `${node.name} (${node.evidence_timestamp}) — Click to ask AI Teacher`
                  : `${node.name} — Click to explain`
              }
              style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-xl bg-gradient-to-br ${pal.bg} border ${pal.border} backdrop-blur-md shadow-md hover:scale-110 transition-all cursor-pointer z-20 max-w-[104px]`}
            >
              <span className={`block text-[9.5px] font-bold ${pal.text} truncate`}>
                {shortName}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-[10px] text-slate-400 mt-2 truncate">
        {concepts.length > 0
          ? 'Click any concept node to jump into AI explanation.'
          : 'Concept nodes populate automatically as you capture slides & speech.'}
      </p>
    </div>
  );
};
