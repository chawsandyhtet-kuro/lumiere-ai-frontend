import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { ASSETS, LookKey, MAKEUP_LOOKS } from '../data/looks';
import { renderHdStudioLook } from '../services/lumiereApi';
import { LookbookPortrait } from './LookbookPortrait';

interface HomeViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
  onEnterStudio: (lookKey?: LookKey) => void;
}

export function HomeView({ selectedLookKey, onSelectLook, onEnterStudio }: HomeViewProps) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [backendCache, setBackendCache] = useState<Partial<Record<LookKey, string>>>({});
  const [loadingLookKey, setLoadingLookKey] = useState<LookKey | null>(null);

  const baseBlobPromiseRef = useRef<Promise<Blob> | null>(null);
  const inflightRef = useRef<Set<LookKey>>(new Set());
  const cacheUrlsRef = useRef<string[]>([]);

  const selectedLook = MAKEUP_LOOKS.find((l) => l.key === selectedLookKey) || MAKEUP_LOOKS[0];

  const getBasePortraitBlob = useCallback(() => {
    if (!baseBlobPromiseRef.current) {
      baseBlobPromiseRef.current = fetch(ASSETS.modelLookbook).then((res) => {
        if (!res.ok) throw new Error('Failed to load base studio portrait');
        return res.blob();
      });
    }
    return baseBlobPromiseRef.current;
  }, []);

  // Fetch & cache real OpenCV PNG from FastAPI `/apply-makeup?look=<key>` whenever a look is selected
  const fetchBackendLook = useCallback(
    async (lookKey: LookKey) => {
      if (backendCache[lookKey] || inflightRef.current.has(lookKey)) return;

      inflightRef.current.add(lookKey);
      setLoadingLookKey(lookKey);
      try {
        const blob = await getBasePortraitBlob();
        const pngUrl = await renderHdStudioLook(blob, lookKey);
        cacheUrlsRef.current.push(pngUrl);
        setBackendCache((prev) => ({ ...prev, [lookKey]: pngUrl }));
      } catch {
        // Fallback to the instant 468-landmark MediaPipe canvas overlay already visible
      } finally {
        inflightRef.current.delete(lookKey);
        setLoadingLookKey((curr) => (curr === lookKey ? null : curr));
      }
    },
    [backendCache, getBasePortraitBlob]
  );

  useEffect(() => {
    fetchBackendLook(selectedLookKey);
  }, [selectedLookKey, fetchBackendLook]);

  useEffect(() => {
    return () => {
      cacheUrlsRef.current.forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
    };
  }, []);

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
    } catch {
      // ignore clipboard permissions
    }
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex((curr) => (curr === hex ? null : curr)), 1600);
  };

  return (
    <div className="w-full bg-[#FAF7F8]">
      {/* CLEAN, AIRY SPLIT HERO + FROZEN-FACE 7-LOOK SHOWCASE */}
      <section className="max-w-6xl mx-auto px-6 py-12 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          {/* LEFT COLUMN: Spacious Metallic-Pink Hero */}
          <div className="lg:col-span-6 lg:sticky lg:top-28 pt-2 lg:pt-8">
            <p className="text-xs font-semibold tracking-[0.16em] uppercase text-[#D16B8A] mb-5">
              PRIVATE REAL-TIME VANITY • READY IN SECONDS
            </p>

            <h1
              className="font-bubble metallic-rose-chrome leading-[0.9] tracking-tight select-none mb-6"
              style={{ fontSize: 'clamp(4rem, 9.5vw, 6.5rem)' }}
            >
              LUMIÈRE
            </h1>

            <p className="text-base sm:text-lg text-[#665E61] leading-relaxed max-w-md mb-9">
              Preview all 7 signature aesthetics on a single studio model—then step into the live mirror for tailored facial proportion and seasonal shade guidance.
            </p>

            <button
              type="button"
              onClick={() => onEnterStudio(selectedLook.key)}
              className="inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] text-white font-semibold text-sm px-8 py-4 rounded-full transition-colors shadow-[0_12px_28px_rgba(209,107,138,0.28)] whitespace-nowrap shrink-0"
            >
              <span>LAUNCH LIVE STUDIO</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Compact Shade & Vibe Summary Card */}
            <div className="mt-12 bg-white rounded-3xl p-6 sm:p-7 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)]">
              <div className="flex items-start justify-between gap-4 mb-3">
                <div>
                  <p className="text-xs font-semibold text-[#D16B8A] mb-1">
                    {selectedLook.subtitle}
                  </p>
                  <h2 className="font-serif-editorial font-semibold text-2xl sm:text-3xl text-[#1E1B1C]">
                    {selectedLook.name}
                  </h2>
                </div>
                {copiedHex && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#BC5877] shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Copied {copiedHex}
                  </span>
                )}
              </div>

              <p className="text-sm text-[#665E61] leading-relaxed mb-5">
                {selectedLook.vibe}
              </p>

              {/* 4 Shade Swatches */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
                {(
                  [
                    ['Blush', selectedLook.swatches.blush],
                    ['Lip', selectedLook.swatches.lip],
                    ['Highlight', selectedLook.swatches.highlight],
                    ['Contour', selectedLook.swatches.contour],
                  ] as const
                ).map(([label, hex]) => {
                  const isCopied = copiedHex === hex;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleCopyHex(hex)}
                      className="group flex flex-col items-start p-2.5 rounded-2xl bg-[#FAF7F8] hover:bg-[#F8EBEF] border border-[#1E1B1C]/6 transition-colors text-left"
                    >
                      <div className="w-full flex items-center justify-between mb-2">
                        <span
                          className="w-6 h-6 rounded-full border border-black/10"
                          style={{ backgroundColor: hex }}
                        />
                        {isCopied ? (
                          <Check className="w-3 h-3 text-[#BC5877]" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#665E61]/50 group-hover:text-[#1E1B1C]" />
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[#1E1B1C]">{label}</span>
                      <span className="font-mono-tabular text-[11px] text-[#665E61]">{hex}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#1E1B1C]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#665E61]">{selectedLook.placementSummary}</p>
                <button
                  type="button"
                  onClick={() => onEnterStudio(selectedLook.key)}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#D16B8A] hover:text-[#BC5877] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Try This Look Live in Studio</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Single Locked Portrait Frame + 7-Look Pill Selector Bar */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-[460px]">
              <LookbookPortrait
                look={selectedLook}
                backendRenderedUrl={backendCache[selectedLook.key]}
                isFetchingBackend={loadingLookKey === selectedLook.key}
              />

              {/* Clean 7-Look Pill Selector Bar */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                {MAKEUP_LOOKS.map((item) => {
                  const isActive = item.key === selectedLook.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onSelectLook(item.key)}
                      aria-pressed={isActive}
                      className={`px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-[#D16B8A] text-white shadow-sm'
                          : 'bg-white text-[#665E61] border border-[#1E1B1C]/10 hover:bg-[#F8EBEF] hover:text-[#1E1B1C]'
                      }`}
                    >
                      {item.shortName}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
