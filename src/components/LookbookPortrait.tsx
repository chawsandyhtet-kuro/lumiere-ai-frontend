import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Download, SlidersHorizontal } from 'lucide-react';
import {
  getSkinToneById,
  MakeupLook,
  ModelSkinToneId,
} from '../data/looks';
import type { CustomAiLook } from '../services/lumiereApi';
import { renderMakeupOnCanvas } from '../utils/arMakeupRenderer';
import { DEMO_PORTRAIT_FALLBACK_LANDMARKS } from '../utils/demoFallbackLandmarks';
import { getSharedImageFaceLandmarker } from '../utils/faceLandmarker';

const portraitLandmarksCache = new Map<string, NormalizedLandmark[]>();

interface LookbookPortraitProps {
  look: MakeupLook;
  skinToneId: ModelSkinToneId;
  customLook?: CustomAiLook | null;
  intensity?: number;
  backendRenderedUrl?: string;
  isFetchingBackend?: boolean;
  hideControls?: boolean;
  mirrorFrame?: boolean;
  className?: string;
}

/**
 * Renders the active real studio-lit portrait (`skinTone.imageUrl`) for Fair Ivory, Light Medium,
 * Golden Olive / Tan, or Rich Deep, runs MediaPipe FaceLandmarker (`IMAGE`) per portrait with
 * calibrated fallback landmarks, and draws the DPR-synced TikTok AR makeup canvas directly on top.
 */
export function LookbookPortrait({
  look,
  skinToneId,
  customLook = null,
  intensity = 92,
  backendRenderedUrl,
  isFetchingBackend = false,
  hideControls = false,
  mirrorFrame = false,
  className = '',
}: LookbookPortraitProps) {
  const skinTone = getSkinToneById(skinToneId);
  const portraitSrc = skinTone.imageUrl;

  const [splitActive, setSplitActive] = useState(false);
  const [splitPercent, setSplitPercent] = useState(48);
  const [viewMode, setViewMode] = useState<'mesh' | 'server'>('mesh');
  const [landmarksBySrc, setLandmarksBySrc] = useState<Record<string, NormalizedLandmark[]>>({});
  const [imgVersion, setImgVersion] = useState(0);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const makeupCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeLandmarks =
    landmarksBySrc[portraitSrc] ||
    portraitLandmarksCache.get(portraitSrc) ||
    DEMO_PORTRAIT_FALLBACK_LANDMARKS;

  const detectPortraitLandmarks = useCallback(
    async (img: HTMLImageElement, src: string) => {
      setImgVersion((v) => v + 1);
      const cached = portraitLandmarksCache.get(src);
      if (cached) {
        setLandmarksBySrc((prev) => (prev[src] ? prev : { ...prev, [src]: cached }));
        return;
      }
      const runDetect = async (forceCpu: boolean) => {
        const landmarker = await getSharedImageFaceLandmarker(forceCpu);
        const result = landmarker.detect(img);
        return result.faceLandmarks?.[0] || null;
      };
      try {
        let lm = await runDetect(false);
        if (!lm) lm = await runDetect(true);
        if (lm) {
          portraitLandmarksCache.set(src, lm);
          setLandmarksBySrc((prev) => ({ ...prev, [src]: lm }));
        }
      } catch {
        try {
          const lmCpu = await runDetect(true);
          if (lmCpu) {
            portraitLandmarksCache.set(src, lmCpu);
            setLandmarksBySrc((prev) => ({ ...prev, [src]: lmCpu }));
          }
        } catch {
          // Fallback anatomical landmarks keep makeup visible immediately even offline
        }
      }
    },
    []
  );

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      detectPortraitLandmarks(img, portraitSrc);
    }
  }, [portraitSrc, detectPortraitLandmarks]);

  // Keep canvas crisp at devicePixelRatio when container resizes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      setLayoutVersion((v) => v + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset to live mesh canvas whenever user picks a preset look, skin tone, or custom AI look
  useEffect(() => {
    setViewMode('mesh');
  }, [look.key, customLook, skinToneId]);

  // Draw DPR-synced skin-tone-calibrated makeup overlay directly over the portrait
  useEffect(() => {
    const canvas = makeupCanvasRef.current;
    const img = imgRef.current;
    const container = containerRef.current;
    if (!canvas) return;

    const rect = container?.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const natW = img && img.naturalWidth > 0 ? img.naturalWidth : 900;
    const natH = img && img.naturalHeight > 0 ? img.naturalHeight : 1200;
    const targetW =
      rect && rect.width > 20
        ? Math.max(natW, Math.min(1800, Math.round(rect.width * dpr)))
        : natW;
    const targetH = Math.round((targetW * natH) / Math.max(1, natW));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, targetW, targetH);

    renderMakeupOnCanvas(ctx, activeLandmarks, look, intensity, targetW, targetH, {
      skinToneId,
      customLook,
      splitPercent: splitActive ? splitPercent : undefined,
    });
  }, [
    look,
    customLook,
    skinToneId,
    portraitSrc,
    activeLandmarks,
    splitActive,
    splitPercent,
    intensity,
    imgVersion,
    layoutVersion,
  ]);

  const updateSplitFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPercent(Math.max(8, Math.min(92, Math.round(pct))));
  };

  const showingServerPng = Boolean(
    !customLook && backendRenderedUrl && viewMode === 'server' && !splitActive
  );

  const handleSaveSnapshot = () => {
    const img = imgRef.current;
    const overlay = makeupCanvasRef.current;
    if (!img || !img.complete) return;

    const w = img.naturalWidth || 900;
    const h = img.naturalHeight || 1200;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(img, 0, 0, w, h);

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
    triggerDownload(
      out,
      `lumiere-${customLook ? 'custom-ai' : look.key}-${skinTone.id}.png`
    );
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        if (!splitActive || hideControls) return;
        setIsDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        updateSplitFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!isDragging || !splitActive || hideControls) return;
        updateSplitFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (isDragging) {
          setIsDragging(false);
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className={`relative aspect-[3/4] w-full overflow-hidden bg-[#F4F2F0] select-none ${
        mirrorFrame
          ? 'rounded-t-full rounded-b-[2.5rem] shadow-[0_28px_70px_rgba(24,21,23,0.12)] border border-[#181517]/8'
          : 'rounded-3xl shadow-[0_24px_60px_rgba(30,27,28,0.08)] border border-black/5'
      } ${splitActive && !hideControls ? 'cursor-ew-resize touch-none' : ''} ${className}`}
    >
      {/* Active Real Studio Model Portrait (Fair Ivory / Light Medium / Golden Olive / Rich Deep) */}
      <img
        ref={imgRef}
        src={portraitSrc}
        crossOrigin="anonymous"
        alt={`${skinTone.label} studio model portrait`}
        referrerPolicy="no-referrer"
        onLoad={(e) => detectPortraitLandmarks(e.currentTarget, portraitSrc)}
        className="w-full h-full object-cover object-top"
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
      {splitActive && !hideControls && (
        <div
          style={{ left: `${splitPercent}%` }}
          className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(30,27,28,0.45)] pointer-events-none z-20"
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-[#1E1B1C] shadow-md border border-black/10 flex items-center justify-center">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#BE2E5B]" />
          </div>
          <span className="absolute bottom-4 -left-16 bg-[#181517]/85 text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
            Before
          </span>
          <span className="absolute bottom-4 left-2.5 bg-[#BE2E5B] text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
            After
          </span>
        </div>
      )}

      {/* Top Corner Controls */}
      {!hideControls && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 z-30"
        >
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-white/90 backdrop-blur-md text-[11px] font-medium text-[#181517] shadow-xs">
              {customLook
                ? `Custom AI · ${customLook.name}`
                : showingServerPng
                ? `${look.shortName} · Server HD`
                : `${look.shortName}`}
            </span>

            {!customLook && backendRenderedUrl && !splitActive && (
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === 'mesh' ? 'server' : 'mesh'))}
                className="px-2.5 py-1 rounded-full bg-white/90 hover:bg-white backdrop-blur-md text-[10px] font-semibold text-[#BE2E5B] shadow-xs transition-colors whitespace-nowrap shrink-0"
              >
                {viewMode === 'mesh' ? 'View HD' : 'View Live Mesh'}
              </button>
            )}
            {!customLook && !backendRenderedUrl && isFetchingBackend && !splitActive && (
              <span className="px-2.5 py-1 rounded-full bg-white/80 backdrop-blur-md text-[10px] text-[#665E61]">
                Syncing HD...
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSplitActive((v) => !v)}
              className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                splitActive
                  ? 'bg-[#BE2E5B] text-white'
                  : 'bg-[#181517]/85 hover:bg-[#181517] text-white'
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
              className="inline-flex items-center justify-center w-11 h-11 sm:w-8 sm:h-8 rounded-full bg-white/90 hover:bg-white text-[#181517] shadow-sm transition-colors shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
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
