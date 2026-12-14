import React, { useState } from 'react';
import {
  Layers,
  Search,
  Pin,
  Sparkles,
  X,
  ExternalLink,
} from 'lucide-react';
import { FrameCapture } from '../types';
import { getFrameImageUrl, getFrameThumbnailUrl } from '../services/api';

interface SlideCollectionProps {
  frames: FrameCapture[];
  onTogglePinFrame: (frameId: string, currentPinned: boolean) => void;
  onTeachWithSlide: (frame: FrameCapture) => void;
  selectedPreviewId: string | null;
  setSelectedPreviewId: (id: string | null) => void;
}

const CATEGORIES = ['ALL', 'DIAGRAM', 'TABLE', 'CODE', 'SLIDE', 'FORMULA', 'DEFINITION'];

export const SlideCollection: React.FC<SlideCollectionProps> = ({
  frames,
  onTogglePinFrame,
  onTeachWithSlide,
  selectedPreviewId,
  setSelectedPreviewId,
}) => {
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [searchFilter, setSearchFilter] = useState('');

  const filteredFrames = frames.filter((f) => {
    const matchesCat = activeCategory === 'ALL' || f.category === activeCategory;
    const matchesSearch =
      !searchFilter ||
      f.ocr_text.toLowerCase().includes(searchFilter.toLowerCase()) ||
      f.visual_description.toLowerCase().includes(searchFilter.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const activeModalFrame = frames.find((f) => f.id === selectedPreviewId);

  return (
    <div className="flex-1 overflow-y-auto bg-transparent p-6 lg:p-8 space-y-6 text-slate-200">
      {/* Header & Search */}
      <div className="ll-cmd-panel p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Layers className="w-5 h-5 text-cyan-400" />
            Smart Slide & Diagram Collection ({frames.length})
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Deduplicated visual captures grouped by content category, OCR extraction, and region crops.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search OCR text or diagrams..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              activeCategory === cat
                ? 'bg-gradient-to-r from-cyan-500 to-sky-600 text-white shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                : 'bg-slate-900/75 hover:bg-slate-800 text-slate-300 border border-slate-700/80'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Frames Grid */}
      {filteredFrames.length === 0 ? (
        <div className="ll-cmd-panel text-center py-16 rounded-2xl">
          <Layers className="w-10 h-10 mx-auto text-slate-500 stroke-1 mb-2" />
          <p className="text-sm font-medium text-slate-400">No slides match your current filter</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredFrames.map((frame) => (
            <div
              key={frame.id}
              className="ll-cmd-panel rounded-2xl overflow-hidden flex flex-col justify-between group"
            >
              <div
                className="relative aspect-video bg-slate-950 cursor-pointer overflow-hidden"
                onClick={() => setSelectedPreviewId(frame.id)}
              >
                <img
                  src={getFrameThumbnailUrl(frame.id)}
                  alt="Lecture Slide"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = getFrameImageUrl(frame.id);
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                  <span className="text-xs font-bold text-cyan-300 flex items-center gap-1">
                    <ExternalLink className="w-3.5 h-3.5" /> Inspect Visual Details
                  </span>
                </div>
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-slate-950/90 text-[10px] font-mono font-bold text-cyan-300 border border-cyan-400/40">
                    [{frame.timestamp_formatted}]
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-950/90 text-[10px] font-bold text-teal-300 border border-teal-400/40">
                    {frame.category}
                  </span>
                  {frame.region_id && (
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/90 text-slate-950 text-[9px] font-extrabold">
                      REGION CROP
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold text-white line-clamp-2">{frame.visual_description}</p>
                  {frame.ocr_text && (
                    <p className="text-[11px] text-slate-300 font-mono line-clamp-2 mt-1.5 bg-slate-950/75 p-2 rounded-lg border border-slate-800">
                      {frame.ocr_text}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-cyan-500/15 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onTogglePinFrame(frame.id, frame.is_pinned)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      frame.is_pinned ? 'text-amber-400 bg-amber-500/15' : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                    title={frame.is_pinned ? 'Unpin' : 'Pin to Study Pack'}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onTeachWithSlide(frame)}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Teach This Slide
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* High-Res Slide Inspection Modal */}
      {activeModalFrame && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in">
          <div className="ll-cmd-panel rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 text-xs font-mono font-bold">
                  {activeModalFrame.timestamp_formatted}
                </span>
                <h3 className="text-base font-bold text-white">{activeModalFrame.category} Inspection</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPreviewId(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800">
              <img
                src={getFrameImageUrl(activeModalFrame.id)}
                alt="Full preview"
                className="w-full max-h-[480px] object-contain mx-auto"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                <p className="font-bold text-teal-400 uppercase tracking-wider text-[10px]">Visual Analysis</p>
                <p className="text-slate-200 leading-relaxed">{activeModalFrame.visual_description}</p>
                <p className="text-slate-400 pt-2">Importance Score: {(activeModalFrame.importance_score * 100).toFixed(0)}%</p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                <p className="font-bold text-cyan-400 uppercase tracking-wider text-[10px]">Extracted Text (OCR)</p>
                <p className="text-slate-200 font-mono leading-relaxed whitespace-pre-line">
                  {activeModalFrame.ocr_text || 'No significant printed text on this visual frame.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onTeachWithSlide(activeModalFrame);
                  setSelectedPreviewId(null);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Teach Me This Slide in AI Teacher
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
