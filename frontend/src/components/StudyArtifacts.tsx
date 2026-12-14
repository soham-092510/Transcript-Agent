import React, { useState } from 'react';
import {
  Presentation,
  FileText,
  Download,
  Sparkles,
  CheckCircle2,
  Loader2,
  Zap,
  Layers,
  Network,
  Calculator,
  Eye,
  RotateCw,
  Crop,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react';
import { LearningSession, PreviewSlideMeta, ValidationReport, FrameCapture, CaptureRegion } from '../types';
import { api, getExportDownloadUrl, getFrameThumbnailUrl, getFrameImageUrl } from '../services/api';

interface StudyArtifactsProps {
  session: LearningSession;
  frames?: FrameCapture[];
  captureRegions?: CaptureRegion[];
  onGeneratePPT: (style: string, count: number) => Promise<{ filename: string; download_url: string; preview_slides?: PreviewSlideMeta[]; validation_report?: ValidationReport } | null>;
  onGeneratePDF: (type: 'teaching_report' | 'visual_pack') => Promise<{ filename: string; download_url: string } | null>;
}

const PPT_STYLES = [
  { id: 'teaching', name: 'NotebookLM Visual Deck', desc: 'Left unique slide/diagram + right reframed spoken explanation + validation' },
  { id: 'exam', name: 'Exam Revision PPT', desc: 'High-yield definitions, rule contrasts, and recall prompts' },
  { id: 'quick', name: 'Quick Executive PPT', desc: 'Crisp 5-slide key takeaway deck' },
  { id: 'detailed', name: 'Comprehensive Course PPT', desc: 'Multi-template 12-slide structured curriculum deck' },
];

export const StudyArtifacts: React.FC<StudyArtifactsProps> = ({
  session,
  frames = [],
  captureRegions = [],
  onGeneratePPT,
  onGeneratePDF,
}) => {
  const regionFrameCount = frames.filter(f => Boolean(f.region_id) && f.category !== 'LOW_VALUE').length;
  const cleanFrameCount = frames.filter(f => f.category !== 'LOW_VALUE').length;

  const [selectedPptStyle, setSelectedPptStyle] = useState('teaching');
  const [slideCount, setSlideCount] = useState(8);
  const [customFocus, setCustomFocus] = useState('');

  const [isGeneratingPPT, setIsGeneratingPPT] = useState(false);
  const [lastPPTUrl, setLastPPTUrl] = useState<string | null>(null);
  const [previewSlides, setPreviewSlides] = useState<PreviewSlideMeta[]>([]);
  const [validationReport, setValidationReport] = useState<ValidationReport | null>(null);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);

  const [isGeneratingPDFReport, setIsGeneratingPDFReport] = useState(false);
  const [lastPDFReportUrl, setLastPDFReportUrl] = useState<string | null>(null);

  const [isGeneratingVisualPack, setIsGeneratingVisualPack] = useState(false);
  const [lastVisualPackUrl, setLastVisualPackUrl] = useState<string | null>(null);

  const [isGeneratingSlideOnlyPdf, setIsGeneratingSlideOnlyPdf] = useState(false);
  const [lastSlideOnlyPdfUrl, setLastSlideOnlyPdfUrl] = useState<string | null>(null);

  const [isGeneratingSlideOnlyPptx, setIsGeneratingSlideOnlyPptx] = useState(false);
  const [lastSlideOnlyPptxUrl, setLastSlideOnlyPptxUrl] = useState<string | null>(null);

  const [studioLoading, setStudioLoading] = useState<string | null>(null);
  const [flashcards, setFlashcards] = useState<any[]>([]);
  const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({});
  const [conceptMapData, setConceptMapData] = useState<any | null>(null);
  const [formulaItems, setFormulaItems] = useState<any[]>([]);

  // Selectable & reorderable screenshot queue for Classic Screenshot-Only PPTX / PDF
  const [orderedFrameIds, setOrderedFrameIds] = useState<string[]>(() => frames.map(f => f.id));
  const [selectedFrameIds, setSelectedFrameIds] = useState<Set<string>>(() => new Set(frames.map(f => f.id)));

  React.useEffect(() => {
    setOrderedFrameIds(prev => {
      const existing = new Set(prev);
      const validIds = new Set(frames.map(f => f.id));
      const kept = prev.filter(id => validIds.has(id));
      const added = frames.filter(f => !existing.has(f.id)).map(f => f.id);
      return [...kept, ...added];
    });
    setSelectedFrameIds(prev => {
      const valid = new Set(frames.map(f => f.id));
      const next = new Set(Array.from(prev).filter(id => valid.has(id)));
      for (const f of frames) {
        if (!prev.has(f.id) && next.size === prev.size) {
          next.add(f.id);
        }
      }
      return next.size === 0 && frames.length > 0 && prev.size === 0
        ? new Set(frames.map(f => f.id))
        : next;
    });
  }, [frames]);

  const orderedFramesForPicker = orderedFrameIds
    .map(id => frames.find(f => f.id === id))
    .filter((f): f is FrameCapture => Boolean(f));

  const activeSelectedOrderedIds = orderedFrameIds.filter(id => selectedFrameIds.has(id));

  const toggleSelectFrame = (id: string) => {
    setSelectedFrameIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const moveFrameOrder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= orderedFrameIds.length) return;
    const copy = [...orderedFrameIds];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setOrderedFrameIds(copy);
  };

  const handleCreatePPT = async () => {
    setIsGeneratingPPT(true);
    try {
      const res = await api.generateStudioArtifact(session.id, {
        artifact_type: 'ppt',
        style: selectedPptStyle,
        slide_count: slideCount,
        custom_focus: customFocus.trim() || undefined,
      });
      if (res?.download_url) setLastPPTUrl(getExportDownloadUrl(res.download_url));
      if (res?.preview_slides) {
        setPreviewSlides(res.preview_slides);
        setActivePreviewIdx(0);
      }
      if (res?.validation_report) setValidationReport(res.validation_report);
    } catch (_) {
      const fallback = await onGeneratePPT(selectedPptStyle, slideCount);
      if (fallback?.download_url) setLastPPTUrl(getExportDownloadUrl(fallback.download_url));
    } finally {
      setIsGeneratingPPT(false);
    }
  };

  const handleCreatePDF = async (type: 'teaching_report' | 'visual_pack') => {
    if (type === 'teaching_report') {
      setIsGeneratingPDFReport(true);
      try {
        const res = await onGeneratePDF('teaching_report');
        if (res?.download_url) setLastPDFReportUrl(getExportDownloadUrl(res.download_url));
      } finally {
        setIsGeneratingPDFReport(false);
      }
    } else {
      setIsGeneratingVisualPack(true);
      try {
        const res = await onGeneratePDF('visual_pack');
        if (res?.download_url) setLastVisualPackUrl(getExportDownloadUrl(res.download_url));
      } finally {
        setIsGeneratingVisualPack(false);
      }
    }
  };

  const handleCreateSlideOnlyPdf = async () => {
    setIsGeneratingSlideOnlyPdf(true);
    try {
      const ids = activeSelectedOrderedIds.length > 0 ? activeSelectedOrderedIds : undefined;
      const res = await api.exportSlideOnlyPdf(session.id, ids);
      if (res?.download_url) setLastSlideOnlyPdfUrl(getExportDownloadUrl(res.download_url));
    } finally {
      setIsGeneratingSlideOnlyPdf(false);
    }
  };

  const handleCreateSlideOnlyPptx = async () => {
    setIsGeneratingSlideOnlyPptx(true);
    try {
      const ids = activeSelectedOrderedIds.length > 0 ? activeSelectedOrderedIds : undefined;
      const res = await api.exportSlideOnlyPptx(session.id, ids);
      if (res?.download_url) setLastSlideOnlyPptxUrl(getExportDownloadUrl(res.download_url));
    } finally {
      setIsGeneratingSlideOnlyPptx(false);
    }
  };

  const handleGenerateExtraArtifact = async (type: 'flashcards' | 'concept_map' | 'formula_sheet') => {
    setStudioLoading(type);
    try {
      const res = await api.generateStudioArtifact(session.id, { artifact_type: type });
      if (type === 'flashcards' && res?.cards) setFlashcards(res.cards);
      if (type === 'concept_map') setConceptMapData(res);
      if (type === 'formula_sheet' && res?.formulas) setFormulaItems(res.formulas);
    } finally {
      setStudioLoading(null);
    }
  };

  const currentPreview = previewSlides[activePreviewIdx];

  return (
    <div className="flex-1 overflow-y-auto bg-transparent p-6 lg:p-8 space-y-7 text-slate-200">
      {/* Command Header */}
      <div className="ll-cmd-panel p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Presentation className="w-5 h-5 text-cyan-400" />
            NotebookLM-Style Learning Artifact Studio
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Synthesizes region-cropped lecture slides, original concept diagrams, and transcript insights into Canva-clean PPTX decks, flashcards, concept maps & formula sheets.
          </p>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: NotebookLM Presentation Planner & QA (7 cols) */}
        <div className="lg:col-span-7 ll-cmd-panel p-6 rounded-2xl space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white shadow-md">
                <Presentation className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">AI Presentation Studio (.PPTX)</h3>
                <p className="text-xs text-slate-400">9 templates • Zero duplicate images • Auto layout QA</p>
              </div>
            </div>
            {validationReport && (
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  validationReport.passed
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                }`}
              >
                QA: {validationReport.overflow_warnings} overflows • {validationReport.unique_images_used} unique visuals
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PPT_STYLES.map((st) => (
              <div
                key={st.id}
                onClick={() => setSelectedPptStyle(st.id)}
                className={`p-3 rounded-xl border cursor-pointer transition-all ${
                  selectedPptStyle === st.id
                    ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-[0_0_16px_rgba(34,211,238,0.2)]'
                    : 'bg-slate-900/65 border-slate-800 text-slate-300 hover:border-cyan-500/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-white">{st.name}</span>
                  {selectedPptStyle === st.id && <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{st.desc}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Target Slide Count</span>
                <span className="font-mono font-bold text-cyan-300">{slideCount} Slides</span>
              </div>
              <input
                type="range"
                min={4}
                max={16}
                value={slideCount}
                onChange={(e) => setSlideCount(parseInt(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Optional Focus Topic</label>
              <input
                type="text"
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                placeholder="e.g. Exam focus on Neural Architectures"
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700/80 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* Highlighted Region PPT Filter Status */}
          <div
            className={`px-3 py-2.5 rounded-xl border text-[11px] font-medium flex items-center gap-2 ${
              regionFrameCount > 0 || captureRegions.length > 0
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-slate-900/75 border-slate-700/80 text-slate-300'
            }`}
          >
            <Crop className="w-4 h-4 shrink-0 text-cyan-400" />
            <span>
              {regionFrameCount > 0
                ? `PPT Region Filter Active: Using ONLY ${regionFrameCount} clean captures from your highlighted slide region(s) — excluding chats, webcams & background windows.`
                : captureRegions.length > 0
                ? `Highlighted Slide Region Configured (${captureRegions.length} box): Upcoming screen changes inside your box will feed clean slides into your PPT.`
                : `Clean Visual Filter Active (${cleanFrameCount} filtered slide captures). Tip: Use "Highlight Slide Region" in Live Observation to crop strictly to your slides.`}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCreatePPT}
              disabled={isGeneratingPPT}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(34,211,238,0.3)] cursor-pointer"
            >
              {isGeneratingPPT ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Planning & Rendering NotebookLM Deck...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Build Presentation & Preview
                </>
              )}
            </button>
            {lastPPTUrl && (
              <a
                href={lastPPTUrl}
                download
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md"
              >
                <Download className="w-4 h-4" /> Download .PPTX
              </a>
            )}
          </div>

          {/* Live Slide Deck Previewer */}
          {previewSlides.length > 0 && currentPreview && (
            <div className="border-t border-cyan-500/20 pt-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-cyan-400" />
                  Live Deck Preview ({activePreviewIdx + 1} / {previewSlides.length})
                </span>
                <div className="flex gap-1.5 flex-wrap">
                  {previewSlides.map((ps, idx) => (
                    <button
                      key={ps.slide_number}
                      type="button"
                      onClick={() => setActivePreviewIdx(idx)}
                      className={`w-6 h-6 rounded-md text-[11px] font-bold cursor-pointer ${
                        idx === activePreviewIdx
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-900 text-slate-300 border border-slate-700 hover:border-cyan-400'
                      }`}
                    >
                      {ps.slide_number}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/80 border border-cyan-500/25 space-y-2">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-teal-400 uppercase">
                    {currentPreview.kicker} • {currentPreview.layout}
                  </span>
                  <span className="font-mono text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-400/30">
                    {currentPreview.evidence_timestamp}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-white">{currentPreview.title}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                  {currentPreview.image_url && (
                    <div className="sm:col-span-5 bg-slate-900 rounded-lg border border-slate-800 p-1.5 flex items-center justify-center">
                      <img
                        src={getExportDownloadUrl(currentPreview.image_url)}
                        alt={currentPreview.title}
                        className="rounded max-h-36 object-contain"
                      />
                    </div>
                  )}
                  <ul className={`${currentPreview.image_url ? 'sm:col-span-7' : 'sm:col-span-12'} space-y-1.5 text-xs text-slate-300`}>
                    {currentPreview.bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-cyan-400 font-bold">•</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Interactive Knowledge Artifacts & PDFs (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="ll-cmd-panel p-5 rounded-2xl space-y-3">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-400" />
              Interactive Knowledge Artifacts
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleGenerateExtraArtifact('flashcards')}
                disabled={studioLoading !== null}
                className="p-3 rounded-xl bg-gradient-to-br from-violet-600/30 to-purple-900/50 hover:brightness-110 border border-violet-400/40 text-xs font-bold text-white flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className={`w-4 h-4 text-violet-300 ${studioLoading === 'flashcards' ? 'animate-spin' : ''}`} />
                Flashcards
              </button>
              <button
                type="button"
                onClick={() => handleGenerateExtraArtifact('concept_map')}
                disabled={studioLoading !== null}
                className="p-3 rounded-xl bg-gradient-to-br from-emerald-600/30 to-teal-900/50 hover:brightness-110 border border-emerald-400/40 text-xs font-bold text-white flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <Network className="w-4 h-4 text-emerald-300" />
                Concept Map
              </button>
              <button
                type="button"
                onClick={() => handleGenerateExtraArtifact('formula_sheet')}
                disabled={studioLoading !== null}
                className="p-3 rounded-xl bg-gradient-to-br from-amber-600/30 to-orange-900/50 hover:brightness-110 border border-amber-400/40 text-xs font-bold text-white flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <Calculator className="w-4 h-4 text-amber-300" />
                Formulas
              </button>
            </div>
          </div>

          <div className="ll-cmd-panel p-5 rounded-2xl space-y-3.5">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" />
              PDF Study Packs & 16:9 Slide Decks
            </h3>

            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-white">AI Teaching Report PDF</p>
                <p className="text-[10px] text-slate-400">Notes, definitions, exam takeaways & self-checks</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCreatePDF('teaching_report')}
                  disabled={isGeneratingPDFReport}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isGeneratingPDFReport ? '...' : 'Generate'}
                </button>
                {lastPDFReportUrl && (
                  <a href={lastPDFReportUrl} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-300">
                    <Download className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-white">Visual Study Pack PDF</p>
                <p className="text-[10px] text-slate-400">Captured slide screenshots, OCR & timestamps</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCreatePDF('visual_pack')}
                  disabled={isGeneratingVisualPack}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isGeneratingVisualPack ? '...' : 'Generate'}
                </button>
                {lastVisualPackUrl && (
                  <a href={lastVisualPackUrl} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-300">
                    <Download className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Classic Screenshot-Only PPT & PDF (Exact Order)
                </div>
                <span className="text-[10px] font-mono text-amber-300">
                  {activeSelectedOrderedIds.length} / {frames.length} selected
                </span>
              </div>
              <p className="text-[10px] text-slate-300 leading-snug">
                Pure 16:9 deck made directly from your captured screenshots in order — customize selection & order below.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCreateSlideOnlyPptx}
                  disabled={isGeneratingSlideOnlyPptx || frames.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 disabled:opacity-50 text-slate-950 text-[11px] font-extrabold cursor-pointer shadow-sm"
                >
                  {isGeneratingSlideOnlyPptx ? 'Building PPT...' : `Normal Screenshot PPT (${activeSelectedOrderedIds.length})`}
                </button>
                {lastSlideOnlyPptxUrl && (
                  <a href={lastSlideOnlyPptxUrl} download className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1">
                    <Download className="w-3 h-3" /> Download PPTX
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCreateSlideOnlyPdf}
                  disabled={isGeneratingSlideOnlyPdf || frames.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-amber-400/40 text-[11px] font-bold text-amber-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {isGeneratingSlideOnlyPdf ? 'Building PDF...' : `Screenshot PDF (${activeSelectedOrderedIds.length})`}
                </button>
                {lastSlideOnlyPdfUrl && (
                  <a href={lastSlideOnlyPdfUrl} target="_blank" rel="noreferrer" className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1">
                    <Download className="w-3 h-3" /> Open PDF
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Screenshot Selector & Reorder Strip for Classic Screenshot PPT/PDF */}
      {frames.length > 0 && (
        <div className="ll-cmd-panel p-5 rounded-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                Select & Reorder Screenshots for Classic PPT ({activeSelectedOrderedIds.length} Selected)
              </h3>
              <p className="text-[11px] text-slate-400">
                Click any screenshot to include/exclude it, or use arrows to reorder slides before building your Screenshot-Only PPTX / PDF.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-[11px]">
              <button
                type="button"
                onClick={() => setSelectedFrameIds(new Set(frames.map(f => f.id)))}
                className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400 cursor-pointer font-semibold"
              >
                Select All ({frames.length})
              </button>
              {regionFrameCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedFrameIds(new Set(frames.filter(f => Boolean(f.region_id)).map(f => f.id)))}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25 cursor-pointer font-semibold"
                >
                  Region Crops Only ({regionFrameCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedFrameIds(new Set())}
                className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-rose-300 cursor-pointer font-semibold"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto pb-2 scrollbar-thin">
            {orderedFramesForPicker.map((frame, idx) => {
              const isSelected = selectedFrameIds.has(frame.id);
              return (
                <div
                  key={frame.id}
                  className={`w-40 shrink-0 rounded-xl border p-2 transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/10 shadow-[0_0_14px_rgba(245,158,11,0.22)]'
                      : 'border-slate-800 bg-slate-900/50 opacity-55 hover:opacity-90'
                  }`}
                >
                  <div
                    onClick={() => toggleSelectFrame(frame.id)}
                    className="relative aspect-video rounded-lg overflow-hidden bg-slate-950 cursor-pointer mb-2"
                  >
                    <img
                      src={getFrameThumbnailUrl(frame.id)}
                      alt={`Slide ${idx + 1}`}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = getFrameImageUrl(frame.id);
                      }}
                    />
                    <span
                      className={`absolute top-1.5 left-1.5 w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-extrabold border ${
                        isSelected
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-950/85 text-slate-400 border-slate-700'
                      }`}
                    >
                      {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : idx + 1}
                    </span>
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.2 rounded bg-slate-950/90 text-cyan-300 font-mono text-[9px] font-bold">
                      {frame.timestamp_formatted}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1 text-[10px] text-slate-300">
                    <span className="truncate font-semibold">
                      #{idx + 1} {frame.category}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveFrameOrder(idx, -1)}
                        disabled={idx === 0}
                        className="p-0.5 rounded hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        title="Move earlier"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveFrameOrder(idx, 1)}
                        disabled={idx === orderedFramesForPicker.length - 1}
                        className="p-0.5 rounded hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        title="Move later"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rendered Flashcards Deck */}
      {flashcards.length > 0 && (
        <div className="ll-cmd-panel p-6 rounded-2xl space-y-4">
          <h3 className="font-bold text-white text-sm">Active Recall Flashcards (Click any card to flip)</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {flashcards.map((fc) => {
              const isFlipped = !!flippedCards[fc.id];
              return (
                <div
                  key={fc.id}
                  onClick={() => setFlippedCards(prev => ({ ...prev, [fc.id]: !prev[fc.id] }))}
                  className={`p-4 rounded-xl border cursor-pointer min-h-[120px] flex flex-col justify-between transition-all ${
                    isFlipped
                      ? 'bg-teal-500/15 border-teal-400/50'
                      : 'bg-slate-900/75 border-slate-800 hover:border-cyan-400/50'
                  }`}
                >
                  <div className="flex justify-between text-[10px] font-bold text-slate-400">
                    <span>{isFlipped ? 'ANSWER' : 'QUESTION'}</span>
                    <span className="font-mono text-cyan-300">{fc.timestamp}</span>
                  </div>
                  <p className="text-xs font-semibold text-white py-2">
                    {isFlipped ? fc.back : fc.front}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Concept Map Preview */}
      {conceptMapData && (
        <div className="ll-cmd-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-bold text-white text-sm">
              Session Concept Graph ({conceptMapData.graph?.nodes?.length || 0} Nodes)
            </h3>
            {conceptMapData.download_url && (
              <a
                href={getExportDownloadUrl(conceptMapData.download_url)}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Open High-Res Diagram
              </a>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(conceptMapData.graph?.edges || []).map((e: any, i: number) => (
              <div key={i} className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 text-xs flex items-center gap-2">
                <span className="font-bold text-cyan-300">{e.source}</span>
                <span className="text-[10px] font-mono text-slate-400">—[{e.relation}]→</span>
                <span className="font-bold text-teal-300">{e.target}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Formula Sheet */}
      {formulaItems.length > 0 && (
        <div className="ll-cmd-panel p-6 rounded-2xl space-y-3">
          <h3 className="font-bold text-white text-sm">Captured Formulas & Key Equations</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {formulaItems.map((item, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-cyan-500/25 text-slate-100 font-mono text-xs space-y-1">
                <div className="text-[10px] text-cyan-400">
                  [{item.timestamp}] {item.note}
                </div>
                <div className="font-bold">{item.expression}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
