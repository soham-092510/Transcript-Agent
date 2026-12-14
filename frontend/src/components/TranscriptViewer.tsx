import React, { useState, useEffect } from 'react';
import {
  FileText,
  Search,
  Sparkles,
  Copy,
  Check,
  Download,
  Clock,
  User,
  ShieldAlert,
  RotateCcw,
} from 'lucide-react';
import { TranscriptSegment, TranscriptQualityEvent } from '../types';
import { api } from '../services/api';

interface TranscriptViewerProps {
  sessionId?: string;
  segments: TranscriptSegment[];
  onTeachSegment: (segment: TranscriptSegment) => void;
  onSelectTimestamp: (timestamp: string) => void;
  onSegmentRecovered?: () => void;
}

export const TranscriptViewer: React.FC<TranscriptViewerProps> = ({
  sessionId,
  segments,
  onTeachSegment,
  onSelectTimestamp,
  onSegmentRecovered,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qualityEvents, setQualityEvents] = useState<TranscriptQualityEvent[]>([]);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    api
      .getTranscriptQuality(sessionId)
      .then((d) => setQualityEvents(d?.events || []))
      .catch(() => {});
  }, [sessionId, segments.length]);

  const handleRecover = async (eventId: string) => {
    if (!sessionId) return;
    await api.recoverTranscriptEvent(sessionId, eventId);
    setQualityEvents((prev) => prev.filter((e) => e.id !== eventId));
    onSegmentRecovered?.();
  };

  const filtered = segments.filter(
    (s) =>
      !searchTerm ||
      s.text.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.topic && s.topic.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportTxt = () => {
    const fullContent = segments
      .map((s) => `[${s.timestamp_formatted}] ${s.speaker || 'Instructor'}: ${s.text}`)
      .join('\n\n');
    const blob = new Blob([fullContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LearnLens_Transcript_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-transparent p-6 lg:p-8 space-y-6 text-slate-200">
      {/* Header */}
      <div className="ll-cmd-panel p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-400" />
            Timestamped Speech Transcript ({segments.length} Chunks)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            VAD-gated faster-whisper transcription with hallucination & repetition quarantine.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search speech..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <button
            type="button"
            onClick={handleExportTxt}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Export TXT
          </button>

          {qualityEvents.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDiagnostics(!showDiagnostics)}
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Quality Filter ({qualityEvents.length})
            </button>
          )}
        </div>
      </div>

      {/* Recoverable Transcript Quality Diagnostics Drawer */}
      {showDiagnostics && qualityEvents.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/35 space-y-2.5 backdrop-blur-md">
          <p className="text-xs font-bold text-amber-200">
            Filtered Hallucinations / Repetition Loops (Recoverable if Spoken Intentionally)
          </p>
          {qualityEvents.map((ev) => (
            <div
              key={ev.id}
              className="p-3 rounded-xl bg-slate-900/90 border border-amber-400/25 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-mono text-[10px] font-bold">
                  {ev.issue_type} • {ev.action_taken}
                </span>
                <p className="text-slate-300 truncate">Raw: "{ev.raw_text}"</p>
              </div>
              {ev.action_taken === 'quarantined' && (
                <button
                  type="button"
                  onClick={() => handleRecover(ev.id)}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Recover
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Segments Feed */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="ll-cmd-panel p-12 text-center text-slate-400 text-xs rounded-2xl">
            No transcript segments found matching your query.
          </div>
        ) : (
          filtered.map((seg) => (
            <div
              key={seg.id}
              className="ll-cmd-panel p-4 rounded-2xl flex items-start justify-between gap-4 group"
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectTimestamp(seg.timestamp_formatted)}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 hover:bg-cyan-500/25 font-mono text-xs font-bold shrink-0 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Clock className="w-3 h-3" />
                  {seg.timestamp_formatted}
                </button>

                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-200 flex items-center gap-1">
                      <User className="w-3 h-3 text-cyan-400" />
                      {seg.speaker || 'Instructor'}
                    </span>
                    {seg.topic && (
                      <span className="px-2 py-0.5 rounded bg-violet-500/20 border border-violet-400/30 text-violet-200 font-medium">
                        {seg.topic}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed font-sans">{seg.text}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(seg.id, seg.text)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Copy segment"
                >
                  {copiedId === seg.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => onTeachSegment(seg)}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Teach This
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
