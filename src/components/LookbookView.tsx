import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, MessageSquareHeart, Send, ShoppingBag, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import {
  getCalibratedToneProfile,
  getSkinToneById,
  LOOK_CATEGORIES,
  LookCategory,
  LookKey,
  MAKEUP_LOOKS,
  MODEL_SKIN_TONES,
  ModelSkinToneId,
} from '../data/looks';
import {
  askLumiereStylist,
  CustomAiLook,
  FaceAnalysisResponse,
  renderHdStudioLook,
} from '../services/lumiereApi';
import { LookbookPortrait } from './LookbookPortrait';

interface LookbookViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
  selectedSkinToneId: ModelSkinToneId;
  onSelectSkinTone: (id: ModelSkinToneId) => void;
  activeCustomLook: CustomAiLook | null;
  onSelectCustomLook: (look: CustomAiLook | null) => void;
  analysis: FaceAnalysisResponse | null;
  onEnterStudio: (lookKey?: LookKey) => void;
  onOpenVanityKit: () => void;
}

const LOOKBOOK_AI_CHIPS = [
  '90s Supermodel espresso lip',
  'Icy Douyin sugarplum shimmer',
  'Sunlit Thai coral-bronze glam',
];

export function LookbookView({
  selectedLookKey,
  onSelectLook,
  selectedSkinToneId,
  onSelectSkinTone,
  activeCustomLook,
  onSelectCustomLook,
  analysis,
  onEnterStudio,
  onOpenVanityKit,
}: LookbookViewProps) {
  const [activeCategory, setActiveCategory] = useState<LookCategory>('all');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [backendCache, setBackendCache] = useState<Record<string, string>>({});
  const [loadingCacheKey, setLoadingCacheKey] = useState<string | null>(null);

  // AI Stylist Custom Look Generator state
  const [stylistPrompt, setStylistPrompt] = useState('');
  const [stylistLoading, setStylistLoading] = useState(false);
  const [stylistError, setStylistError] = useState<string | null>(null);
  const [stylistReply, setStylistReply] = useState<string | null>(null);
  const [stylistTip, setStylistTip] = useState<string | null>(null);
  const [generatedCustomLook, setGeneratedCustomLook] = useState<CustomAiLook | null>(
    activeCustomLook
  );
  const [recommendedFallbackKey, setRecommendedFallbackKey] = useState<LookKey | null>(null);

  const blobCacheRef = useRef<Map<string, Promise<Blob>>>(new Map());
  const inflightRef = useRef<Set<string>>(new Set());
  const cacheUrlsRef = useRef<string[]>([]);

  const selectedLook = MAKEUP_LOOKS.find((l) => l.key === selectedLookKey) || MAKEUP_LOOKS[0];
  const selectedSkinTone = getSkinToneById(selectedSkinToneId);
  const calibrated = getCalibratedToneProfile(selectedLook, selectedSkinTone.tier);

  const filteredLooks =
    activeCategory === 'all'
      ? MAKEUP_LOOKS
      : MAKEUP_LOOKS.filter((l) => l.category === activeCategory);

  const getPortraitBlob = useCallback((url: string) => {
    const existing = blobCacheRef.current.get(url);
    if (existing) return existing;
    const p = fetch(url).then((res) => {
      if (!res.ok) throw new Error('Failed to load base studio portrait');
      return res.blob();
    });
    blobCacheRef.current.set(url, p);
    return p;
  }, []);

  const cacheKey = `${selectedLook.backendLookKey}::${selectedSkinTone.id}`;

  useEffect(() => {
    if (backendCache[cacheKey] || inflightRef.current.has(cacheKey)) return;

    inflightRef.current.add(cacheKey);
    setLoadingCacheKey(cacheKey);

    getPortraitBlob(selectedSkinTone.imageUrl)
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
  }, [cacheKey, selectedLook.key, selectedSkinTone.imageUrl, backendCache, getPortraitBlob]);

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
      // ignore
    }
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex((curr) => (curr === hex ? null : curr)), 1600);
  };

  const getCategoryCountLabel = (id: LookCategory): string => {
    if (id === 'all') return `All · ${MAKEUP_LOOKS.length}`;
    const count = MAKEUP_LOOKS.filter((l) => l.category === id).length;
    const cat = LOOK_CATEGORIES.find((c) => c.id === id);
    return `${cat?.label || id} · ${count}`;
  };

  const handleGenerateCustomLook = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || stylistLoading) return;
    setStylistError(null);
    setStylistLoading(true);
    try {
      const resp = await askLumiereStylist({
        message: q,
        history: [],
        activeLook: selectedLook.key,
        scanContext: {
          faceShape: analysis?.geometry?.face_shape,
          undertone: analysis?.color_profile?.undertone || selectedSkinTone.defaultUndertone,
          colorSeason: analysis?.color_profile?.color_season || selectedSkinTone.defaultSeason,
          skinToneLabel: selectedSkinTone.label,
          detectedSkinHex: analysis?.color_profile?.detected_skin_hex,
        },
      });
      setStylistReply(resp.reply);
      setStylistTip(resp.placementTip || null);
      setRecommendedFallbackKey(resp.recommendedLookKey);
      if (resp.isCustomLook && resp.customLook) {
        setGeneratedCustomLook(resp.customLook);
        onSelectCustomLook(resp.customLook);
      } else if (resp.recommendedLookKey) {
        setGeneratedCustomLook(null);
        onSelectCustomLook(null);
        onSelectLook(resp.recommendedLookKey);
      }
      setStylistPrompt('');
    } catch (err) {
      setStylistError(
        err instanceof Error ? err.message : 'Unable to generate custom look right now.'
      );
    } finally {
      setStylistLoading(false);
    }
  };

  const displaySwatches: ReadonlyArray<[string, string]> = activeCustomLook
    ? [
        ['Blush', activeCustomLook.blushHex],
        ['Lip Melt', activeCustomLook.lipFillHex],
        ['Bronzer', activeCustomLook.bronzerHex],
        ['Eyeshadow', activeCustomLook.shadowHex],
      ]
    : [
        ['Blush', calibrated.blushColor],
        ['Lip Melt', calibrated.lipColor],
        ['Highlight', calibrated.highlightTint],
        ['Contour', calibrated.contourColor],
      ];

  const activeLipLinerHex = activeCustomLook
    ? activeCustomLook.lipLinerHex
    : calibrated.lipLinerColor;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-8 md:pb-20">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7 sm:mb-9">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-[#BE2E5B] mb-1.5">
            Curated Editorial Shade Guide · 4 Skin Depths
          </p>
          <h1 className="font-serif-editorial font-semibold text-3xl sm:text-5xl text-[#181517] tracking-tight leading-none">
            Preview All 12 Editorial Shades
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-[#665E61] max-w-md">
          Tap any preset look or generate a bespoke AI shade palette below to preview calibrated blush, contour, lashes, and 2-tone lip combos live on the model.
        </p>
      </div>

      {/* Main Lookbook Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start mb-10">
        {/* LEFT COLUMN: Interactive Portrait + Before/After Toggle + 4-Swatch Skin Tone Bar */}
        <div className="lg:col-span-5 flex flex-col items-center">
          <div className="w-full max-w-sm lg:max-w-none mx-auto">
            <LookbookPortrait
              look={selectedLook}
              skinToneId={selectedSkinToneId}
              customLook={activeCustomLook}
              backendRenderedUrl={backendCache[cacheKey]}
              isFetchingBackend={loadingCacheKey === cacheKey}
            />

            {/* 4-Swatch Model Skin Tone Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-white border border-[#181517]/8 shadow-xs">
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#665E61]">
                  Model Skin Tone
                </span>
                <span className="text-xs font-semibold text-[#181517]">
                  {selectedSkinTone.label}
                </span>
              </div>
              <div className="flex items-center gap-0.5 sm:gap-1.5">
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
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full cursor-pointer"
                    >
                      <span
                        className={`w-7 h-7 rounded-full border-2 transition-transform block ${
                          isSelected
                            ? 'border-[#BE2E5B] scale-110 ring-2 ring-[#BE2E5B]/25'
                            : 'border-white shadow-xs hover:scale-105'
                        }`}
                        style={{ backgroundColor: tone.swatchHex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Category Filter Tabs, 12 Look Pills, Calibrated Hex Swatches & Studio CTA */}
        <div className="lg:col-span-7 flex flex-col">
          {/* Underline Category Tabs */}
          <div
            role="tablist"
            aria-label="Makeup look categories"
            className="flex items-center gap-5 sm:gap-7 border-b border-[#181517]/12 overflow-x-auto no-scrollbar mb-5"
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
                  className={`min-h-[44px] md:min-h-0 pb-3 -mb-px text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    isActive
                      ? 'border-[#BE2E5B] text-[#181517] font-semibold'
                      : 'border-transparent text-[#665E61] hover:text-[#181517] font-medium'
                  }`}
                >
                  {getCategoryCountLabel(cat.id)}
                </button>
              );
            })}
          </div>

          <div className="glass-silk-frame rounded-3xl p-5 sm:p-8">
            {/* 12 Look Pills */}
            <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-2 sm:pb-0 mb-6 snap-x">
              {filteredLooks.map((item) => {
                const isActive = !activeCustomLook && item.key === selectedLook.key;
                return (
                  <motion.button
                    key={item.key}
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => {
                      onSelectCustomLook(null);
                      onSelectLook(item.key);
                    }}
                    aria-pressed={isActive}
                    className={`snap-start min-h-[44px] md:min-h-0 px-3.5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#BE2E5B] text-white shadow-sm'
                        : 'bg-white text-[#665E61] border border-[#181517]/8 hover:text-[#181517]'
                    }`}
                  >
                    {item.shortName}
                  </motion.button>
                );
              })}
            </div>

            {/* Active Look Editorial Details Card */}
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#181517]/6 shadow-xs">
              <div className="flex items-start justify-between gap-4 mb-3">
                <div>
                  <p className="text-xs font-semibold text-[#BE2E5B] mb-1">
                    {activeCustomLook
                      ? `Custom AI Look · ${activeCustomLook.lipFinish} lip · ${activeCustomLook.lashStyle}`
                      : selectedLook.subtitle}
                  </p>
                  <h2 className="font-serif-editorial font-semibold text-2xl sm:text-3xl text-[#181517]">
                    {activeCustomLook ? activeCustomLook.name : selectedLook.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activeCustomLook && (
                    <button
                      type="button"
                      onClick={() => onSelectCustomLook(null)}
                      className="text-[11px] font-semibold text-[#665E61] hover:text-[#181517] underline"
                    >
                      Reset to Preset
                    </button>
                  )}
                  {copiedHex && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#BE2E5B]">
                      <Check className="w-3.5 h-3.5" />
                      Copied {copiedHex}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm text-[#665E61] leading-relaxed mb-5">
                {activeCustomLook
                  ? stylistReply ||
                    `Custom AI-calibrated aesthetic featuring ${activeCustomLook.blushPlacement} blush placement, ${activeCustomLook.lashStyle} lashes, and a ${activeCustomLook.lipFinish} 2-tone lip combo.`
                  : selectedLook.vibe}
              </p>

              {/* Skin-Calibrated 4 Clickable Shade Swatches + Lip Liner Preview */}
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#665E61]">
                  {activeCustomLook
                    ? 'Custom AI Shade Palette'
                    : `Calibrated Palette · ${selectedSkinTone.shortLabel}`}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#665E61]">
                  <span>Lip Liner:</span>
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15 inline-block"
                    style={{ backgroundColor: activeLipLinerHex }}
                  />
                  <span className="font-mono-tabular">{activeLipLinerHex}</span>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
                {displaySwatches.map(([label, hex]) => {
                  const isCopied = copiedHex === hex;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleCopyHex(hex)}
                      className="group flex flex-col items-start p-2.5 rounded-2xl bg-[#FAF7F5] hover:bg-[#F8EBEF] border border-[#181517]/6 transition-colors text-left"
                    >
                      <div className="w-full flex items-center justify-between mb-2">
                        <span
                          className="w-6 h-6 rounded-full border border-black/10"
                          style={{ backgroundColor: hex }}
                        />
                        {isCopied ? (
                          <Check className="w-3 h-3 text-[#BE2E5B]" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#665E61]/50 group-hover:text-[#181517]" />
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[#181517]">{label}</span>
                      <span className="font-mono-tabular text-[11px] text-[#665E61]">{hex}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#181517]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-xs text-[#665E61]">
                  {activeCustomLook
                    ? stylistTip || 'Synced live with Studio mirror & 8-Step Vanity Kit.'
                    : selectedLook.placementSummary}
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenVanityKit}
                    className="inline-flex items-center justify-center gap-1.5 bg-[#FAF7F5] hover:bg-[#F8EBEF] border border-[#181517]/12 text-[#181517] text-xs font-semibold px-4 py-3 rounded-full transition-colors whitespace-nowrap"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-[#BE2E5B]" />
                    <span>8-Step Kit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterStudio(activeCustomLook ? undefined : selectedLook.key)}
                    className="inline-flex items-center justify-center gap-2 bg-[#BE2E5B] hover:bg-[#A4244C] text-white text-xs font-semibold px-5 py-3 rounded-full transition-colors whitespace-nowrap"
                  >
                    <span>Try This Look in Live Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* AI STYLIST CUSTOM LOOK GENERATOR */}
      <section className="rounded-3xl bg-white border border-[#181517]/8 shadow-[0_14px_40px_rgba(24,21,23,0.05)] p-5 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 mb-2.5">
              <div className="w-8 h-8 rounded-full bg-[#F8EBEF] flex items-center justify-center">
                <MessageSquareHeart className="w-4 h-4 text-[#BE2E5B]" />
              </div>
              <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#BE2E5B]">
                AI Stylist Custom Look Generator
              </span>
            </div>
            <h2 className="font-serif-editorial font-semibold text-2xl sm:text-3xl text-[#181517] mb-2">
              Describe Any Shade or Vibe
            </h2>
            <p className="text-xs sm:text-sm text-[#665E61] leading-relaxed">
              Ask for an editorial aesthetic—like a 90s mocha supermodel lip, icy Douyin sugarplum shimmer, or Bangkok rooftop glam—and try the generated custom hex shades live on the Lookbook portrait.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-3.5">
            {/* Quick Vibe Chips */}
            <div className="flex flex-wrap gap-2">
              {LOOKBOOK_AI_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={stylistLoading}
                  onClick={() => handleGenerateCustomLook(chip)}
                  className="min-h-[44px] md:min-h-0 px-3.5 py-1.5 rounded-full bg-[#FAF7F5] hover:bg-[#F8EBEF] border border-[#181517]/10 text-xs font-medium text-[#181517] transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Prompt Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGenerateCustomLook(stylistPrompt);
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
            >
              <input
                type="text"
                value={stylistPrompt}
                onChange={(e) => setStylistPrompt(e.target.value)}
                placeholder="e.g. Give me a glossy brown-berry 90s supermodel lip..."
                className="flex-1 min-w-0 px-4 py-3 rounded-full bg-[#FAF7F5] border border-[#181517]/12 text-xs sm:text-sm text-[#181517] placeholder:text-[#665E61]/70 focus:outline-none focus:border-[#BE2E5B]"
              />
              <button
                type="submit"
                disabled={stylistLoading || !stylistPrompt.trim()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#BE2E5B] hover:bg-[#A4244C] disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{stylistLoading ? 'Generating...' : 'Generate Custom Look'}</span>
              </button>
            </form>

            {stylistError && (
              <p className="text-xs text-[#BE2E5B] font-medium">{stylistError}</p>
            )}

            {/* Generated Custom Look Preview Banner */}
            {(generatedCustomLook || stylistReply) && !stylistLoading && (
              <div className="rounded-2xl bg-[#FAF7F5] border border-[#181517]/8 p-4 space-y-3">
                {stylistReply && (
                  <p className="text-xs text-[#181517] leading-relaxed">{stylistReply}</p>
                )}
                {generatedCustomLook && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#181517]/8">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#181517]">
                        {generatedCustomLook.name}
                      </span>
                      <div className="flex items-center gap-1">
                        {[
                          generatedCustomLook.lipLinerHex,
                          generatedCustomLook.lipFillHex,
                          generatedCustomLook.blushHex,
                          generatedCustomLook.shadowHex,
                        ].map((hex, i) => (
                          <span
                            key={`${hex}-${i}`}
                            className="w-3.5 h-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCustomLook(generatedCustomLook)}
                        className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#181517] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-[#F5B8CB]" />
                        <span>Apply on Model</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (recommendedFallbackKey) onSelectLook(recommendedFallbackKey);
                          onSelectCustomLook(generatedCustomLook);
                          onEnterStudio();
                        }}
                        className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#BE2E5B] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <span>Open in Live Studio →</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
