import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Check, Copy, Sparkles } from 'lucide-react';
import {
  FROZEN_MODEL_IMAGE,
  getCalibratedToneProfile,
  getSkinToneById,
  LOOK_CATEGORIES,
  LookCategory,
  LookKey,
  MAKEUP_LOOKS,
  MODEL_SKIN_TONES,
  ModelSkinToneId,
} from '../data/looks';
import { renderHdStudioLook } from '../services/lumiereApi';
import { LookbookPortrait } from './LookbookPortrait';

interface HomeViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
  selectedSkinToneId: ModelSkinToneId;
  onSelectSkinTone: (id: ModelSkinToneId) => void;
  onEnterStudio: (lookKey?: LookKey) => void;
  onOpenVanityKit: () => void;
}

export function HomeView({
  selectedLookKey,
  onSelectLook,
  selectedSkinToneId,
  onSelectSkinTone,
  onEnterStudio,
  onOpenVanityKit,
}: HomeViewProps) {
  const [activeCategory, setActiveCategory] = useState<LookCategory>('all');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [backendCache, setBackendCache] = useState<Record<string, string>>({});
  const [loadingCacheKey, setLoadingCacheKey] = useState<string | null>(null);

  const blobPromiseRef = useRef<Promise<Blob> | null>(null);
  const inflightRef = useRef<Set<string>>(new Set());
  const cacheUrlsRef = useRef<string[]>([]);

  const selectedLook = MAKEUP_LOOKS.find((l) => l.key === selectedLookKey) || MAKEUP_LOOKS[0];
  const selectedSkinTone = getSkinToneById(selectedSkinToneId);
  const calibrated = getCalibratedToneProfile(selectedLook, selectedSkinTone.tier);

  const filteredLooks =
    activeCategory === 'all'
      ? MAKEUP_LOOKS
      : MAKEUP_LOOKS.filter((l) => l.category === activeCategory);

  const getFrozenBlob = useCallback(() => {
    if (!blobPromiseRef.current) {
      blobPromiseRef.current = fetch(FROZEN_MODEL_IMAGE).then((res) => {
        if (!res.ok) throw new Error('Failed to load base studio portrait');
        return res.blob();
      });
    }
    return blobPromiseRef.current;
  }, []);

  const cacheKey = `${selectedLook.backendLookKey}`;

  useEffect(() => {
    if (backendCache[cacheKey] || inflightRef.current.has(cacheKey)) return;

    inflightRef.current.add(cacheKey);
    setLoadingCacheKey(cacheKey);

    getFrozenBlob()
      .then((blob) => renderHdStudioLook(blob, selectedLook.key))
      .then((pngUrl) => {
        cacheUrlsRef.current.push(pngUrl);
        setBackendCache((prev) => ({ ...prev, [cacheKey]: pngUrl }));
      })
      .catch(() => {
        // Live 478-landmark calibrated mesh remains active
      })
      .finally(() => {
        inflightRef.current.delete(cacheKey);
        setLoadingCacheKey((curr) => (curr === cacheKey ? null : curr));
      });
  }, [cacheKey, selectedLook.key, backendCache, getFrozenBlob]);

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

  const scrollToLookbook = () => {
    const el = document.getElementById('home-lookbook');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const getCategoryCountLabel = (id: LookCategory): string => {
    if (id === 'all') return `All · ${MAKEUP_LOOKS.length}`;
    const count = MAKEUP_LOOKS.filter((l) => l.category === id).length;
    const cat = LOOK_CATEGORIES.find((c) => c.id === id);
    return `${cat?.label || id} · ${count}`;
  };

  return (
    <div className="w-full bg-[#FAF7F8]">
      {/* SECTION 1: FULL-VIEWPORT EDITORIAL HERO WITH 3-PILLAR ANCHOR */}
      <section className="min-h-[calc(100vh-4rem)] flex flex-col justify-between items-center text-center px-6 pt-20 pb-10 border-b border-[#EADCE0]">
        {/* Top Metadata Hairline Bar */}
        <div className="w-full max-w-4xl mx-auto pt-2 pb-4 border-b border-[#EADCE0]/80 flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[10px] sm:text-[11px] font-semibold tracking-[0.18em] uppercase text-[#665E61]">
          <span className="text-[#D16B8A]">BANGKOK &bull; REAL-TIME COMPUTER VISION STUDIO</span>
          <span>PRIVATE VIRTUAL VANITY &bull; 12 EDITORIAL LOOKS</span>
        </div>

        {/* Center Hero Statement */}
        <div className="flex-1 flex flex-col items-center justify-center max-w-3xl mx-auto py-8">
          <h1 className="font-bubble metallic-rose-chrome text-6xl sm:text-7xl md:text-8xl leading-[1.2] pt-4 overflow-visible tracking-tight select-none mb-5">
            LUMIÈRE
          </h1>

          <p className="text-sm sm:text-lg text-[#665E61] leading-relaxed max-w-2xl mx-auto mb-9">
            Preview 12 trending aesthetics—from bronzed Thai glam and spiky Douyin cluster lashes to cherry-cola lip combos—across four skin tones before stepping into the live mirror.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => onEnterStudio(selectedLook.key)}
              className="inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] text-white font-semibold text-xs sm:text-sm px-7 py-3.5 rounded-full transition-colors shadow-[0_12px_28px_rgba(209,107,138,0.28)] whitespace-nowrap shrink-0"
            >
              <span>Launch Live Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={scrollToLookbook}
              className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#F8EBEF] text-[#1E1B1C] border border-[#1E1B1C]/14 font-semibold text-xs sm:text-sm px-6 py-3.5 rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <span>Explore Lookbook</span>
              <ArrowDown className="w-4 h-4 text-[#D16B8A]" />
            </button>

            <button
              type="button"
              onClick={onOpenVanityKit}
              className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#F8EBEF] text-[#1E1B1C] border border-[#1E1B1C]/10 font-semibold text-xs sm:text-sm px-5 py-3.5 rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D16B8A]" />
              <span>Build Vanity Kit</span>
            </button>
          </div>
        </div>

        {/* Bottom 3-Pillar Capability Strip */}
        <div className="w-full max-w-4xl mx-auto border-t border-[#EADCE0] pt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8 text-center">
          <div>
            <p className="text-xs font-semibold text-[#1E1B1C] tracking-wide mb-0.5">
              468-Point Face Mesh
            </p>
            <p className="text-[11px] text-[#665E61]">Sub-millimeter landmark tracking</p>
          </div>
          <div className="sm:border-x sm:border-[#EADCE0]/80 sm:px-4">
            <p className="text-xs font-semibold text-[#1E1B1C] tracking-wide mb-0.5">
              CIELAB Undertone Engine
            </p>
            <p className="text-[11px] text-[#665E61]">Adaptive pigment &amp; lighting calibration</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#1E1B1C] tracking-wide mb-0.5">
              12+ Editorial &amp; AI Looks
            </p>
            <p className="text-[11px] text-[#665E61]">Custom 2-tone lip combos &amp; wispy lashes</p>
          </div>
        </div>
      </section>

      {/* SECTION 2: SPACIOUS INTERACTIVE 12-LOOK LOOKBOOK */}
      <section id="home-lookbook" className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* LEFT COLUMN: Single Frozen Model Portrait + 4-Swatch Skin Tone Selector */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-sm lg:max-w-none mx-auto">
              <LookbookPortrait
                look={selectedLook}
                skinToneId={selectedSkinToneId}
                backendRenderedUrl={selectedSkinToneId === 'light_medium_warm' ? backendCache[cacheKey] : undefined}
                isFetchingBackend={selectedSkinToneId === 'light_medium_warm' && loadingCacheKey === cacheKey}
              />

              {/* 4-Swatch Model Skin Tone Bar */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-white border border-[#1E1B1C]/8 shadow-xs">
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#665E61]">
                    Model Skin Tone
                  </span>
                  <span className="text-xs font-semibold text-[#1E1B1C]">
                    {selectedSkinTone.label}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  {MODEL_SKIN_TONES.map((tone) => {
                    const isSelected = tone.id === selectedSkinToneId;
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() => onSelectSkinTone(tone.id)}
                        title={tone.label}
                        aria-label={`Select ${tone.label} skin tone`}
                        aria-pressed={isSelected}
                        className={`w-7 h-7 rounded-full border-2 transition-transform ${
                          isSelected
                            ? 'border-[#D16B8A] scale-110 ring-2 ring-[#D16B8A]/30'
                            : 'border-white shadow-xs hover:scale-105'
                        }`}
                        style={{ backgroundColor: tone.swatchHex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Minimalist Underline Filter Bar + Soft Blush Lookbook Tray */}
          <div className="lg:col-span-7 flex flex-col">
            {/* Minimalist Flat Underline Filter Tabs (Distinct from Look Pills Below) */}
            <div
              role="tablist"
              aria-label="Makeup look categories"
              className="flex items-center gap-5 sm:gap-7 border-b border-[#EADCE0] overflow-x-auto no-scrollbar mb-5"
            >
              {LOOK_CATEGORIES.map((cat) => {
                const isActive = cat.id === activeCategory;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`pb-3 -mb-px text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                      isActive
                        ? 'border-[#D16B8A] text-[#1E1B1C] font-semibold'
                        : 'border-transparent text-[#665E61] hover:text-[#1E1B1C] font-medium'
                    }`}
                  >
                    {getCategoryCountLabel(cat.id)}
                  </button>
                );
              })}
            </div>

            {/* Soft Blush Lookbook Tray */}
            <div className="bg-[#F8EBEF] rounded-3xl border border-[#D16B8A]/22 p-5 sm:p-8 shadow-[0_18px_48px_rgba(209,107,138,0.08)]">
              {/* 12 Look Pills (Swipeable on Mobile, Crisp Wrap on Desktop) */}
              <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-2 sm:pb-0 mb-6 snap-x">
                {filteredLooks.map((item) => {
                  const isActive = item.key === selectedLook.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onSelectLook(item.key)}
                      aria-pressed={isActive}
                      className={`snap-start px-3.5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-[#D16B8A] text-white shadow-sm'
                          : 'bg-white/90 text-[#665E61] border border-[#1E1B1C]/8 hover:bg-white hover:text-[#1E1B1C]'
                      }`}
                    >
                      {item.shortName}
                    </button>
                  );
                })}
              </div>

              {/* Active Look Editorial Details Card */}
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#1E1B1C]/8 shadow-xs">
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

                {/* Skin-Calibrated 4 Clickable Shade Swatches + Lip Liner Preview */}
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#665E61]">
                    Calibrated Palette · {selectedSkinTone.shortLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#665E61]">
                    <span>Lip Liner:</span>
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15 inline-block"
                      style={{ backgroundColor: calibrated.lipLinerColor }}
                    />
                    <span className="font-mono-tabular">{calibrated.lipLinerColor}</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
                  {(
                    [
                      ['Blush', calibrated.blushColor],
                      ['Lip Melt', calibrated.lipColor],
                      ['Highlight', calibrated.highlightTint],
                      ['Contour', calibrated.contourColor],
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

                <div className="pt-4 border-t border-[#1E1B1C]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-xs text-[#665E61]">{selectedLook.placementSummary}</p>
                  <button
                    type="button"
                    onClick={() => onEnterStudio(selectedLook.key)}
                    className="inline-flex items-center justify-center gap-2 bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold px-5 py-3 rounded-full transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Try This Look in Live Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
