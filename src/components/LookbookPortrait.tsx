import React, { useEffect, useRef, useState } from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Eye, EyeOff } from 'lucide-react';
import { ASSETS, MakeupLook } from '../data/looks';
import { renderMakeupOnCanvas } from '../utils/arMakeupRenderer';
import { getSharedImageFaceLandmarker } from '../utils/faceLandmarker';

interface LookbookPortraitProps {
  look: MakeupLook;
  backendRenderedUrl?: string;
  isFetchingBackend?: boolean;
  className?: string;
}

/**
 * Single locked vertical portrait frame (`ASSETS.modelLookbook`).
 * Never changes image URL, pose, crop, zoom, or skin tone across the 7 looks.
 * Displays the real-time 468-landmark sculpted makeup canvas immediately,
 * with a crisp toggle to inspect the cached FastAPI OpenCV HD render once synced.
 */
export function LookbookPortrait({
  look,
  backendRenderedUrl,
  isFetchingBackend = false,
  className = '',
}: LookbookPortraitProps) {
  const [showBefore, setShowBefore] = useState(false);
  const [viewMode, setViewMode] = useState<'mesh' | 'server'>('mesh');
  const [landmarks, setLandmarks] = useState<NormalizedLandmark[] | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleBaseImageLoad = async (img: HTMLImageElement) => {
    if (landmarks) return;
    try {
      const landmarker = await getSharedImageFaceLandmarker();
      const result = landmarker.detect(img);
      const lm = result.faceLandmarks?.[0];
      if (lm) {
        setLandmarks(lm);
      }
    } catch {
      // Fallback gracefully if offline
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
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

    if (!showBefore && landmarks) {
      renderMakeupOnCanvas(ctx, landmarks, look, 85, w, h);
    }
  }, [look, landmarks, showBefore]);

  const showingServerPng = Boolean(backendRenderedUrl && viewMode === 'server' && !showBefore);

  return (
    <div
      className={`relative aspect-[3/4] w-full rounded-3xl overflow-hidden bg-[#F8EBEF] shadow-[0_24px_60px_rgba(30,27,28,0.08)] border border-black/5 select-none ${className}`}
    >
      {/* Frozen Base Bare-Faced Portrait */}
      <img
        ref={imgRef}
        src={ASSETS.modelLookbook}
        crossOrigin="anonymous"
        alt="Studio model bare-skin base portrait"
        referrerPolicy="no-referrer"
        onLoad={(e) => handleBaseImageLoad(e.currentTarget)}
        className="w-full h-full object-cover object-top"
      />

      {/* 468-Landmark Sculpted Makeup Canvas Overlay */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full object-cover object-top pointer-events-none transition-opacity duration-200 ${
          showBefore || showingServerPng ? 'opacity-0' : 'opacity-100'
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

      {/* Top Corner Controls (Clear of Model Face) */}
      <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-1.5">
          <span className="px-3 py-1 rounded-full bg-white/88 backdrop-blur-md text-[11px] font-medium text-[#1E1B1C] shadow-xs">
            {showBefore
              ? 'Before · Bare Skin'
              : showingServerPng
              ? `${look.shortName} · Server HD`
              : `${look.shortName} · Editorial Mesh`}
          </span>

          {backendRenderedUrl && !showBefore && (
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'mesh' ? 'server' : 'mesh'))}
              className="px-2.5 py-1 rounded-full bg-white/88 hover:bg-white backdrop-blur-md text-[10px] font-semibold text-[#D16B8A] shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              {viewMode === 'mesh' ? 'View Server HD' : 'View Editorial Mesh'}
            </button>
          )}
          {!backendRenderedUrl && isFetchingBackend && !showBefore && (
            <span className="px-2.5 py-1 rounded-full bg-white/80 backdrop-blur-md text-[10px] text-[#665E61]">
              Syncing HD...
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowBefore((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1E1B1C]/88 hover:bg-[#1E1B1C] text-white text-[11px] font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
        >
          {showBefore ? (
            <>
              <Eye className="w-3.5 h-3.5" />
              <span>After</span>
            </>
          ) : (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              <span>Before / After</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
