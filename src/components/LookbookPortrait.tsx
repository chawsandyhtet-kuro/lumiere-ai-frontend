import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Download, SlidersHorizontal } from 'lucide-react';
import {
  FROZEN_MODEL_IMAGE,
  getSkinToneById,
  MakeupLook,
  ModelSkinToneId,
} from '../data/looks';
import { renderMakeupOnCanvas } from '../utils/arMakeupRenderer';
import { getSharedImageFaceLandmarker } from '../utils/faceLandmarker';
import { getRecoloredModelCanvas } from '../utils/skinRecolor';

let frozenModelLandmarks: NormalizedLandmark[] | null = null;

interface LookbookPortraitProps {
  look: MakeupLook;
  skinToneId: ModelSkinToneId;
  backendRenderedUrl?: string;
  isFetchingBackend?: boolean;
  className?: string;
}

/**
 * Single locked symmetrical portrait (`FROZEN_MODEL_IMAGE`).
 * Switching skin tones recolors ONLY masked skin/neck pixels via `getRecoloredModelCanvas`
 * so the model's face, hair, eyes, and pose remain 100% identical across all tones & looks.
 */
export function LookbookPortrait({
  look,
  skinToneId,
  backendRenderedUrl,
  isFetchingBackend = false,
  className = '',
}: LookbookPortraitProps) {
  const [splitActive, setSplitActive] = useState(false);
  const [splitPercent, setSplitPercent] = useState(48);
  const [viewMode, setViewMode] = useState<'mesh' | 'server'>('mesh');
  const [landmarks, setLandmarks] = useState<NormalizedLandmark[] | null>(frozenModelLandmarks);
  const [isDragging, setIsDragging] = useState(false);

  const skinTone = getSkinToneById(skinToneId);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const skinCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const makeupCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const detectBaseLandmarks = useCallback(async (img: HTMLImageElement) => {
    if (frozenModelLandmarks) {
      setLandmarks(frozenModelLandmarks);
      return;
    }
    try {
      const landmarker = await getSharedImageFaceLandmarker();
      const result = landmarker.detect(img);
      const lm = result.faceLandmarks?.[0];
      if (lm) {
        frozenModelLandmarks = lm;
        setLandmarks(lm);
      }
    } catch {
      // Fail gracefully if offline
    }
  }, []);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && !landmarks) {
      detectBaseLandmarks(img);
    }
  }, [landmarks, detectBaseLandmarks]);

  // Draw recolored bare-skin canvas (100% locked face/hair/pose)
  useEffect(() => {
    const img = imgRef.current;
    const skinCanvas = skinCanvasRef.current;
    if (!img || !img.complete || img.naturalWidth === 0 || !skinCanvas || !landmarks) return;

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (skinCanvas.width !== w || skinCanvas.height !== h) {
      skinCanvas.width = w;
      skinCanvas.height = h;
    }

    const sctx = skinCanvas.getContext('2d');
    if (!sctx) return;

    const recolored = getRecoloredModelCanvas(img, landmarks, skinToneId);
    sctx.clearRect(0, 0, w, h);
    if (recolored) {
      sctx.drawImage(recolored, 0, 0, w, h);
    } else {
      sctx.drawImage(img, 0, 0, w, h);
    }
  }, [skinToneId, landmarks]);

  // Draw skin-tone-calibrated makeup overlay
  useEffect(() => {
    const canvas = makeupCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    const w = img.naturalWidth || 900;
    const h = img.naturalHeight || 1200;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    if (landmarks) {
      renderMakeupOnCanvas(ctx, landmarks, look, 90, w, h, {
        skinToneId,
        splitPercent: splitActive ? splitPercent : undefined,
      });
    }
  }, [look, skinToneId, landmarks, splitActive, splitPercent]);

  const updateSplitFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPercent(Math.max(8, Math.min(92, Math.round(pct))));
  };

  const handleSaveSnapshot = () => {
    const img = imgRef.current;
    const skinCanvas = skinCanvasRef.current;
    const overlay = makeupCanvasRef.current;
    if (!img || !img.complete) return;

    const w = img.naturalWidth || 900;
    const h = img.naturalHeight || 1200;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    if (skinCanvas && skinCanvas.width > 0) {
      ctx.drawImage(skinCanvas, 0, 0, w, h);
    } else {
      ctx.drawImage(img, 0, 0, w, h);
    }

    if (showingServerPng && backendRenderedUrl) {
      const hdImg = new Image();
      hdImg.crossOrigin = 'anonymous';
      hdImg.onload = () => {
        ctx.drawImage(hdImg, 0, 0, w, h);
        triggerDownload(out, `lumiere-${look.key}-${skinTone.id}.png`);
      };
      hdImg.src = backendRenderedUrl;
      return;
    }

    if (overlay && overlay.width > 0) {
      ctx.drawImage(overlay, 0, 0, w, h);
    }
    triggerDownload(out, `lumiere-${look.key}-${skinTone.id}.png`);
  };

  const showingServerPng = Boolean(backendRenderedUrl && viewMode === 'server' && !splitActive);

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        if (!splitActive) return;
        setIsDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        updateSplitFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!isDragging || !splitActive) return;
        updateSplitFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (isDragging) {
          setIsDragging(false);
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className={`relative aspect-[3/4] w-full rounded-3xl overflow-hidden bg-[#F8EBEF] shadow-[0_24px_60px_rgba(30,27,28,0.08)] border border-black/5 select-none ${
        splitActive ? 'cursor-ew-resize touch-none' : ''
      } ${className}`}
    >
      {/* Hidden/Base Frozen Bare-Skin Source Image */}
      <img
        ref={imgRef}
        src={FROZEN_MODEL_IMAGE}
        crossOrigin="anonymous"
        alt="Studio model bare-skin base portrait"
        referrerPolicy="no-referrer"
        onLoad={(e) => detectBaseLandmarks(e.currentTarget)}
        className="w-full h-full object-cover object-top"
      />

      {/* Pixel-Locked Recolored Skin & Neck Canvas */}
      <canvas
        ref={skinCanvasRef}
        className="absolute inset-0 w-full h-full object-cover object-top pointer-events-none"
      />

      {/* 478-Landmark Calibrated Makeup Canvas Overlay */}
      <canvas
        ref={makeupCanvasRef}
        className={`absolute inset-0 w-full h-full object-cover object-top pointer-events-none transition-opacity duration-200 ${
          showingServerPng ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Cached FastAPI OpenCV Rendered PNG Overlay */}
      {showingServerPng && backendRenderedUrl && (
        <img
          src={backendRenderedUrl}
          alt={`${look.name} server HD render`}
          className="absolute inset-0 w-full h-full object-cover object-top pointer-events-none"
        />
      )}

      {/* Interactive Before/After Drag Divider */}
      {splitActive && (
        <div
          style={{ left: `${splitPercent}%` }}
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(30,27,28,0.45)] pointer-events-none z-20"
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-[#1E1B1C] shadow-md border border-black/10 flex items-center justify-center">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#D16B8A]" />
          </div>
          <span className="absolute bottom-4 -left-16 bg-[#1E1B1C]/85 text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
            Before
          </span>
          <span className="absolute bottom-4 left-2.5 bg-[#D16B8A] text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
            After
          </span>
        </div>
      )}

      {/* Top Corner Controls */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 z-30"
      >
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <span className="px-3 py-1 rounded-full bg-white/90 backdrop-blur-md text-[11px] font-medium text-[#1E1B1C] shadow-xs">
            {showingServerPng ? `${look.shortName} · Server HD` : `${look.shortName}`}
          </span>

          {backendRenderedUrl && !splitActive && (
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'mesh' ? 'server' : 'mesh'))}
              className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-white backdrop-blur-md text-[10px] font-semibold text-[#D16B8A] shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              {viewMode === 'mesh' ? 'View HD' : 'View Live Mesh'}
            </button>
          )}
          {!backendRenderedUrl && isFetchingBackend && !splitActive && (
            <span className="px-2.5 py-1 rounded-full bg-white/80 backdrop-blur-md text-[10px] text-[#665E61]">
              Syncing HD...
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSplitActive((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 ${
              splitActive
                ? 'bg-[#D16B8A] text-white'
                : 'bg-[#1E1B1C]/85 hover:bg-[#1E1B1C] text-white'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{splitActive ? 'Split On' : 'Before / After'}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveSnapshot}
            title="Save Look Snapshot"
            aria-label="Save Look Snapshot"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#1E1B1C] shadow-sm transition-colors shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string) {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
