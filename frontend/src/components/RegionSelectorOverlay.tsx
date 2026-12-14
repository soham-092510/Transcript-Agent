import React, { useState, useRef, useEffect } from 'react';
import {
  Crop,
  Plus,
  Trash2,
  Pause,
  Play,
  RotateCcw,
  Monitor,
  AppWindow,
  Globe,
  ShieldCheck,
  Move,
} from 'lucide-react';
import { CaptureRegion } from '../types';

interface RegionSelectorOverlayProps {
  sessionId?: string;
  captureMode: 'display' | 'window' | 'tab' | 'region';
  onChangeCaptureMode: (mode: 'display' | 'window' | 'tab' | 'region') => void;
  regions: CaptureRegion[];
  onChangeRegions: (regions: CaptureRegion[]) => void;
  isMonitoringPaused: boolean;
  onToggleMonitoringPause: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isCapturing: boolean;
}

type DragAction =
  | { type: 'draw'; startX: number; startY: number }
  | { type: 'move'; id: string; startX: number; startY: number; orig: CaptureRegion }
  | { type: 'resize'; id: string; handle: 'se' | 'nw' | 'ne' | 'sw'; startX: number; startY: number; orig: CaptureRegion };

export const RegionSelectorOverlay: React.FC<RegionSelectorOverlayProps> = ({
  captureMode,
  onChangeCaptureMode,
  regions,
  onChangeRegions,
  isMonitoringPaused,
  onToggleMonitoringPause,
  videoRef,
  isCapturing,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(regions[0]?.id || null);
  const [dragAction, setDragAction] = useState<DragAction | null>(null);
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [videoBounds, setVideoBounds] = useState<{ leftPct: number; topPct: number; widthPct: number; heightPct: number }>({
    leftPct: 0,
    topPct: 0,
    widthPct: 100,
    heightPct: 100,
  });

  // Compute exact object-contain video rectangle inside containerRef so region boxes align across any aspect ratio
  useEffect(() => {
    const computeBounds = () => {
      const container = containerRef.current;
      const video = videoRef.current;
      if (!container || !video || !video.videoWidth || !video.videoHeight) {
        setVideoBounds({ leftPct: 0, topPct: 0, widthPct: 100, heightPct: 100 });
        return;
      }
      const cw = container.clientWidth || 1;
      const ch = container.clientHeight || 1;
      const cRatio = cw / ch;
      const vRatio = video.videoWidth / video.videoHeight;

      let rw = cw;
      let rh = ch;
      let rx = 0;
      let ry = 0;
      if (vRatio > cRatio) {
        rw = cw;
        rh = cw / vRatio;
        ry = (ch - rh) / 2;
      } else {
        rh = ch;
        rw = ch * vRatio;
        rx = (cw - rw) / 2;
      }
      setVideoBounds({
        leftPct: (rx / cw) * 100,
        topPct: (ry / ch) * 100,
        widthPct: (rw / cw) * 100,
        heightPct: (rh / ch) * 100,
      });
    };

    computeBounds();
    const video = videoRef.current;
    video?.addEventListener('loadedmetadata', computeBounds);
    video?.addEventListener('resize', computeBounds);
    window.addEventListener('resize', computeBounds);
    return () => {
      video?.removeEventListener('loadedmetadata', computeBounds);
      video?.removeEventListener('resize', computeBounds);
      window.removeEventListener('resize', computeBounds);
    };
  }, [videoRef, isCapturing]);

  // Render live cropped preview of the active region every 500ms
  useEffect(() => {
    const id = setInterval(() => {
      const video = videoRef.current;
      const canvas = previewCanvasRef.current;
      if (!video || !canvas || !isCapturing || video.readyState < 2) return;
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const target = regions.find(r => r.id === selectedId) || regions[0];
      const rx = target ? target.x : 0;
      const ry = target ? target.y : 0;
      const rw = target ? target.width : 1;
      const rh = target ? target.height : 1;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        video,
        rx * vw,
        ry * vh,
        Math.max(16, rw * vw),
        Math.max(16, rh * vh),
        0,
        0,
        canvas.width,
        canvas.height
      );
    }, 500);
    return () => clearInterval(id);
  }, [videoRef, isCapturing, regions, selectedId]);

  const getRelCoords = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const vidLeft = rect.left + (videoBounds.leftPct / 100) * rect.width;
    const vidTop = rect.top + (videoBounds.topPct / 100) * rect.height;
    const vidWidth = Math.max(1, (videoBounds.widthPct / 100) * rect.width);
    const vidHeight = Math.max(1, (videoBounds.heightPct / 100) * rect.height);
    return {
      x: Math.max(0, Math.min(1, (clientX - vidLeft) / vidWidth)),
      y: Math.max(0, Math.min(1, (clientY - vidTop) / vidHeight)),
    };
  };

  const handlePointerDownCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pt = getRelCoords(e.clientX, e.clientY);
    setDragAction({ type: 'draw', startX: pt.x, startY: pt.y });
    setDraftBox({ x: pt.x, y: pt.y, width: 0.01, height: 0.01 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragAction) return;
    const pt = getRelCoords(e.clientX, e.clientY);

    if (dragAction.type === 'draw') {
      const x = Math.min(dragAction.startX, pt.x);
      const y = Math.min(dragAction.startY, pt.y);
      const width = Math.max(0.05, Math.abs(pt.x - dragAction.startX));
      const height = Math.max(0.05, Math.abs(pt.y - dragAction.startY));
      setDraftBox({ x, y, width: Math.min(1 - x, width), height: Math.min(1 - y, height) });
      return;
    }

    if (dragAction.type === 'move') {
      const dx = pt.x - dragAction.startX;
      const dy = pt.y - dragAction.startY;
      const nx = Math.max(0, Math.min(1 - dragAction.orig.width, dragAction.orig.x + dx));
      const ny = Math.max(0, Math.min(1 - dragAction.orig.height, dragAction.orig.y + dy));
      onChangeRegions(regions.map(r => (r.id === dragAction.id ? { ...r, x: nx, y: ny } : r)));
      return;
    }

    if (dragAction.type === 'resize') {
      const { orig, handle } = dragAction;
      let { x, y, width, height } = orig;
      if (handle === 'se') {
        width = Math.max(0.08, Math.min(1 - x, pt.x - x));
        height = Math.max(0.08, Math.min(1 - y, pt.y - y));
      } else if (handle === 'nw') {
        const right = orig.x + orig.width;
        const bottom = orig.y + orig.height;
        x = Math.max(0, Math.min(right - 0.08, pt.x));
        y = Math.max(0, Math.min(bottom - 0.08, pt.y));
        width = right - x;
        height = bottom - y;
      } else if (handle === 'ne') {
        const bottom = orig.y + orig.height;
        width = Math.max(0.08, Math.min(1 - x, pt.x - x));
        y = Math.max(0, Math.min(bottom - 0.08, pt.y));
        height = bottom - y;
      } else if (handle === 'sw') {
        const right = orig.x + orig.width;
        x = Math.max(0, Math.min(right - 0.08, pt.x));
        width = right - x;
        height = Math.max(0.08, Math.min(1 - y, pt.y - y));
      }
      onChangeRegions(regions.map(r => (r.id === dragAction.id ? { ...r, x, y, width, height } : r)));
    }
  };

  const handlePointerUp = () => {
    if (dragAction?.type === 'draw' && draftBox && draftBox.width > 0.06 && draftBox.height > 0.06) {
      const newRegion: CaptureRegion = {
        id: `reg_${Date.now()}`,
        label: `Slide Region ${regions.length + 1}`,
        x: Number(draftBox.x.toFixed(3)),
        y: Number(draftBox.y.toFixed(3)),
        width: Number(draftBox.width.toFixed(3)),
        height: Number(draftBox.height.toFixed(3)),
        capture_mode: 'region',
        is_active: true,
        is_paused: false,
      };
      onChangeRegions([...regions, newRegion]);
      setSelectedId(newRegion.id);
      onChangeCaptureMode('region');
    }
    setDragAction(null);
    setDraftBox(null);
  };

  const addPresetSlideRegion = () => {
    const newReg: CaptureRegion = {
      id: `reg_${Date.now()}`,
      label: regions.length === 0 ? 'Main Slide Canvas' : `Focus Region ${regions.length + 1}`,
      x: 0.04,
      y: 0.08,
      width: 0.72,
      height: 0.82,
      capture_mode: 'region',
      is_active: true,
      is_paused: false,
    };
    onChangeRegions([...regions, newReg]);
    setSelectedId(newReg.id);
    onChangeCaptureMode('region');
  };

  const toggleRegionPause = (id: string) => {
    onChangeRegions(regions.map(r => (r.id === id ? { ...r, is_paused: !r.is_paused } : r)));
  };

  const removeRegion = (id: string) => {
    const next = regions.filter(r => r.id !== id);
    onChangeRegions(next);
    if (selectedId === id) setSelectedId(next[0]?.id || null);
  };

  const resetAllRegions = () => {
    onChangeRegions([]);
    setSelectedId(null);
  };

  return (
    <div className="space-y-3">
      {/* Capture Mode & Privacy Bar */}
      <div className="ll-cmd-panel rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-cyan-300 px-1.5">Capture Mode:</span>
          {[
            { id: 'tab' as const, label: 'Browser Tab', icon: Globe },
            { id: 'window' as const, label: 'App Window', icon: AppWindow },
            { id: 'display' as const, label: 'Full Display', icon: Monitor },
            { id: 'region' as const, label: 'Highlighted Region', icon: Crop },
          ].map(m => {
            const Icon = m.icon;
            const active = captureMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeCaptureMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500 to-sky-600 text-white shadow-sm'
                    : 'bg-slate-900/80 text-slate-300 border border-slate-700/80 hover:border-cyan-400/40'
                }`}
              >
                <Icon className="w-3 h-3" />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={addPresetSlideRegion}
            className="px-2.5 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 border border-teal-400/40 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add Slide Box
          </button>
          <button
            type="button"
            onClick={onToggleMonitoringPause}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
              isMonitoringPaused
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
            }`}
          >
            {isMonitoringPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {isMonitoringPaused ? 'Resume Monitor' : 'Pause Monitor'}
          </button>
          {regions.length > 0 && (
            <button
              type="button"
              onClick={resetAllRegions}
              className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Interactive Region Overlay Canvas positioned above Video Preview */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDownCanvas}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-300 bg-slate-950 select-none cursor-crosshair shadow-inner"
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-contain pointer-events-none ${isCapturing ? 'opacity-100' : 'opacity-20'}`}
        />

        {!isCapturing && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
            <Crop className="w-8 h-8 text-sky-400 mb-2" />
            <p className="text-xs font-bold text-slate-100">Interactive Region & Slide Selector Ready</p>
            <p className="text-[11px] text-slate-400 max-w-md mt-1">
              Start screen observation, then drag anywhere on this preview to restrict LearnLens AI to ONLY your lecture slides or whiteboard box — ignoring instructor webcam movement, chats, and sidebars.
            </p>
          </div>
        )}

        {/* Video-Aligned Coordinate Plane (keeps drawn boxes strictly over rendered object-contain frame) */}
        <div
          style={{
            left: `${videoBounds.leftPct}%`,
            top: `${videoBounds.topPct}%`,
            width: `${videoBounds.widthPct}%`,
            height: `${videoBounds.heightPct}%`,
          }}
          className="absolute pointer-events-none"
        >
        {/* Active Regions */}
        {regions.map((r, idx) => {
          const isSelected = r.id === selectedId;
          return (
            <div
              key={r.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelectedId(r.id);
                const pt = getRelCoords(e.clientX, e.clientY);
                setDragAction({ type: 'move', id: r.id, startX: pt.x, startY: pt.y, orig: r });
              }}
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.width * 100}%`,
                height: `${r.height * 100}%`,
              }}
              className={`absolute border-2 transition-colors cursor-move pointer-events-auto ${
                r.is_paused
                  ? 'border-amber-400 bg-amber-400/10'
                  : isSelected
                  ? 'border-sky-400 bg-sky-500/15 shadow-[0_0_0_9999px_rgba(15,23,42,0.42)]'
                  : 'border-teal-400 bg-teal-400/10'
              }`}
            >
              {/* Region Tag */}
              <div className="absolute -top-6 left-0 flex items-center gap-1 bg-slate-900/95 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow pointer-events-auto">
                <Move className="w-2.5 h-2.5 text-sky-400" />
                <span>#{idx + 1} {r.label} {r.is_paused ? '(PAUSED)' : ''}</span>
              </div>

              {/* 4 Corner Resize Handles */}
              {(['nw', 'ne', 'sw', 'se'] as const).map(handle => {
                const posCls =
                  handle === 'nw' ? '-top-1.5 -left-1.5 cursor-nwse-resize' :
                  handle === 'ne' ? '-top-1.5 -right-1.5 cursor-nesw-resize' :
                  handle === 'sw' ? '-bottom-1.5 -left-1.5 cursor-nesw-resize' :
                  '-bottom-1.5 -right-1.5 cursor-nwse-resize';
                return (
                  <div
                    key={handle}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const pt = getRelCoords(e.clientX, e.clientY);
                      setDragAction({ type: 'resize', id: r.id, handle, startX: pt.x, startY: pt.y, orig: r });
                    }}
                    className={`absolute w-3 h-3 bg-white border-2 border-sky-600 rounded-sm shadow pointer-events-auto ${posCls}`}
                  />
                );
              })}
            </div>
          );
        })}

        {/* Draft Drawing Rectangle */}
        {draftBox && (
          <div
            style={{
              left: `${draftBox.x * 100}%`,
              top: `${draftBox.y * 100}%`,
              width: `${draftBox.width * 100}%`,
              height: `${draftBox.height * 100}%`,
            }}
            className="absolute border-2 border-dashed border-sky-300 bg-sky-400/20 pointer-events-none"
          />
        )}
        </div>
      </div>

      {/* Selected Regions List + Live Local Crop Preview + Privacy Statement */}
      <div className="ll-cmd-panel grid grid-cols-1 md:grid-cols-12 gap-3 items-center rounded-2xl p-3">
        <div className="md:col-span-8 space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
            <span>
              {regions.length > 0
                ? `${regions.filter(r => !r.is_paused).length} active highlighted region(s) cropped locally before upload.`
                : 'Monitoring full shared source (draw a box above to restrict to slide/board area only).'}
            </span>
          </div>
          {regions.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {regions.map((r, i) => (
                <div
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] cursor-pointer ${
                    r.id === selectedId
                      ? 'bg-cyan-500/20 border-cyan-400 text-white font-semibold'
                      : 'bg-slate-900/75 border-slate-700 text-slate-300'
                  }`}
                >
                  <span>#{i + 1} {Math.round(r.width * 100)}%×{Math.round(r.height * 100)}%</span>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); toggleRegionPause(r.id); }}
                    className="p-0.5 hover:text-amber-300"
                    title={r.is_paused ? 'Resume region' : 'Pause region'}
                  >
                    {r.is_paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeRegion(r.id); }}
                    className="p-0.5 hover:text-rose-400"
                    title="Delete region"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="md:col-span-4 flex flex-col items-end">
          <span className="text-[10px] font-bold text-cyan-300 uppercase mb-1">Cropped Region Preview</span>
          <canvas
            ref={previewCanvasRef}
            width={200}
            height={112}
            className="rounded-lg border border-cyan-500/35 bg-slate-950 w-[160px] h-[90px] object-contain"
          />
        </div>
      </div>
    </div>
  );
};
