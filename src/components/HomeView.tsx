import React from 'react';
import { ArrowRight, ShoppingBag, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import {
  getCalibratedToneProfile,
  getSkinToneById,
  LookKey,
  MAKEUP_LOOKS,
  ModelSkinToneId,
} from '../data/looks';
import { LookbookPortrait } from './LookbookPortrait';

interface HomeViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
  selectedSkinToneId: ModelSkinToneId;
  onEnterStudio: (lookKey?: LookKey) => void;
  onOpenLookbook: () => void;
  onOpenVanityKit: () => void;
}

const HERO_PRESET_PILLS: Array<{
  key: LookKey;
  pillLabel: string;
  floatingTag: string;
  mobileTag: string;
  kitEst: string;
}> = [
  {
    key: 'douyin',
    pillLabel: 'Douyin Siren',
    floatingTag: 'Douyin Siren • 2-Tone Cherry Gloss',
    mobileTag: 'Douyin Siren • Live AR',
    kitEst: '8-Step Kit • Est. ฿890 Total',
  },
  {
    key: 'thai_glam',
    pillLabel: 'Thai Glam',
    floatingTag: 'Thai Glam • Toasted Coral Lip',
    mobileTag: 'Thai Glam • Live AR',
    kitEst: '8-Step Kit • Est. ฿1,190 Total',
  },
  {
    key: 'clean_girl',
    pillLabel: 'Clean Girl',
    floatingTag: 'Clean Girl • 2-Tone Nude Lip Oil',
    mobileTag: 'Clean Girl • Live AR',
    kitEst: '8-Step Kit • Est. ฿890 Total',
  },
  {
    key: 'cherry_cola',
    pillLabel: 'Cherry Cola',
    floatingTag: 'Cherry Cola • Oxblood Cherry Melt',
    mobileTag: 'Cherry Cola • Live AR',
    kitEst: '8-Step Kit • Est. ฿980 Total',
  },
  {
    key: 'latte',
    pillLabel: 'Espresso Latte',
    floatingTag: 'Espresso Latte • Caramel Satin',
    mobileTag: 'Espresso Latte • Live AR',
    kitEst: '8-Step Kit • Est. ฿1,050 Total',
  },
  {
    key: 'siren',
    pillLabel: 'Dark Siren',
    floatingTag: 'Dark Siren • Deep Plum Velvet',
    mobileTag: 'Dark Siren • Live AR',
    kitEst: '8-Step Kit • Est. ฿1,120 Total',
  },
];

const MARQUEE_TEXT =
  'LUMIÈRE. STUDIO • 468-POINT FACE MESH • 2-TONE GLOSSY LIP COMBOS • WISPY CLUSTER LASHES • CUSTOM AI STYLIST • THB VANITY KIT • ';

export function HomeView({
  selectedLookKey,
  onSelectLook,
  selectedSkinToneId,
  onEnterStudio,
  onOpenLookbook,
  onOpenVanityKit,
}: HomeViewProps) {
  const selectedLook = MAKEUP_LOOKS.find((l) => l.key === selectedLookKey) || MAKEUP_LOOKS[0];

  const activeHeroMeta = HERO_PRESET_PILLS.find((p) => p.key === selectedLook.key) || {
    key: selectedLook.key,
    pillLabel: selectedLook.shortName,
    floatingTag: `${selectedLook.shortName} • Calibrated Shade`,
    mobileTag: `${selectedLook.shortName} • Live AR`,
    kitEst: '8-Step Kit • Est. ฿890 Total',
  };

  const selectedSkinTone = getSkinToneById(selectedSkinToneId);

  const FEATURED_PREVIEW_CARDS: Array<{
    key: LookKey;
    badge: string;
    title: string;
    note: string;
  }> = [
    {
      key: 'douyin',
      badge: '01 · Viral Cluster Lashes',
      title: 'Douyin Siren',
      note: 'Diffused under-eye blush, spiky wispy clusters, and a 2-tone cherry gloss melt.',
    },
    {
      key: 'thai_glam',
      badge: '02 · Bangkok Sunset Sculpt',
      title: 'Thai Editorial Glam',
      note: 'Sculpted terracotta cheeks, smoky bronze crease, and toasted coral lip combo.',
    },
    {
      key: 'cherry_cola',
      badge: '03 · 90s Glossy Vinyl',
      title: 'Cherry Cola',
      note: 'Feathered espresso lip liner melted into translucent oxblood cherry glass shine.',
    },
  ];

  const THREE_STUDIO_STEPS = [
    {
      index: '01',
      label: '01 • Live AR Mirror',
      title: 'Sub-mm Landmark Tracking',
      description:
        'Try live camera, selfie upload, or studio model with automatic lighting calibration and before/after split.',
      cta: 'Open Studio →',
      onClick: () => onEnterStudio(selectedLook.key),
    },
    {
      index: '02',
      label: '02 • 12-Shade Lookbook',
      title: 'Calibrated Shades & AI Stylist',
      description:
        'Explore all 12 Douyin, Thai glam, and editorial looks across four skin depths or generate custom AI shades.',
      cta: 'Explore Lookbook →',
      onClick: onOpenLookbook,
    },
    {
      index: '03',
      label: '03 • 8-Step THB Kit',
      title: 'Thai Retail Bag Concierge',
      description:
        'Match exact Konvy, Eveandboy, and Sephora Thailand picks while ticking off products you already own.',
      cta: 'Build Vanity Kit →',
      onClick: onOpenVanityKit,
    },
  ];

  return (
    <div className="w-full relative overflow-hidden bg-[#FAF7F5]">
      {/* SECTION 1: FULL-VIEWPORT EDITORIAL SPLIT HERO (100dvh) + PINNED BOTTOM MARQUEE */}
      <section className="relative min-h-[calc(100dvh-56px)] md:min-h-[calc(100dvh-72px)] flex flex-col justify-between editorial-dot-grid overflow-hidden">
        {/* Soft Rose-Berry & Warm Champagne Radial Ambient Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 76% 42%, rgba(200, 62, 107, 0.10) 0%, rgba(230, 184, 156, 0.15) 36%, transparent 68%), radial-gradient(circle at 18% 72%, rgba(230, 184, 156, 0.12) 0%, transparent 52%)',
          }}
        />

        {/* Hero Main Content Area */}
        <div className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 pb-5 md:py-8 flex-1 flex flex-col justify-center">
          {/* MOBILE HERO (< 768px): Centered 220px Arched Vanity Mirror ABOVE Centered Headline + 1+2 CTA Grid */}
          <div className="md:hidden flex flex-col items-center text-center">
            <div className="relative w-[220px] mb-4">
              <div className="p-1.5 rounded-t-full rounded-b-[2rem] bg-white/80 border border-[#181517]/10 shadow-[0_18px_45px_rgba(24,21,23,0.1)]">
                <LookbookPortrait
                  look={selectedLook}
                  skinToneId={selectedSkinToneId}
                  hideControls
                  mirrorFrame
                />
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/92 backdrop-blur-md border border-[#181517]/8 shadow-xs text-[11px] font-semibold text-[#181517] whitespace-nowrap">
                <span>{activeHeroMeta.mobileTag}</span>
              </div>
            </div>

            {/* Quick Interactive Look Pills on Mobile Hero */}
            <div className="w-full flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-3">
              {HERO_PRESET_PILLS.map((preset) => {
                const isSelected = selectedLook.key === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => onSelectLook(preset.key)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#181517] text-white'
                        : 'bg-white/85 text-[#665E61] border border-[#181517]/10'
                    }`}
                  >
                    {preset.pillLabel}
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#665E61] mb-2">
              REAL-TIME AR BEAUTY • AI STYLIST • THB VANITY KIT
            </p>

            <h1
              className="font-serif-editorial font-semibold text-3xl leading-[1.1] tracking-tight text-[#181517] mb-2.5 max-w-sm"
              style={{ textWrap: 'balance' }}
            >
              Test Every Look, Zero Guesswork,{' '}
              <span className="text-[#BE2E5B] italic">Exact Shades.</span>
            </h1>

            <p className="text-xs text-[#665E61] leading-relaxed max-w-xs mb-4">
              Preview 12 trending Douyin, Thai glam, and glass-skin looks on live camera—or generate custom AI looks matched to real Thai beauty prices.
            </p>

            {/* Clean 1 + 2 Mobile CTA Grid */}
            <div className="w-full max-w-sm space-y-2">
              <button
                type="button"
                onClick={() => onEnterStudio(selectedLook.key)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#BE2E5B] hover:bg-[#A4244C] text-white text-xs font-semibold px-5 py-3 shadow-[0_10px_24px_rgba(190,46,91,0.25)] transition-colors"
              >
                <span>Launch Live Studio</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenLookbook}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#181517]/12 text-[#181517] text-xs font-semibold px-4 py-2.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#BE2E5B]" />
                  <span>Lookbook</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenVanityKit}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#181517]/12 text-[#181517] text-xs font-semibold px-4 py-2.5 transition-colors"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#BE2E5B]" />
                  <span>Vanity Kit</span>
                </button>
              </div>
            </div>

            {/* Compact 3-Stat Strip on Mobile */}
            <div className="w-full max-w-sm grid grid-cols-3 gap-2 pt-4 mt-4 border-t border-[#181517]/10 text-left">
              <div>
                <span className="block text-[11px] font-bold text-[#181517]">468-Point Mesh</span>
                <span className="block text-[10px] text-[#665E61]">Sub-mm tracking</span>
              </div>
              <div>
                <span className="block text-[11px] font-bold text-[#181517]">12+ AI Looks</span>
                <span className="block text-[10px] text-[#665E61]">2-tone lips &amp; lashes</span>
              </div>
              <div>
                <span className="block text-[11px] font-bold text-[#181517]">THB Kit</span>
                <span className="block text-[10px] text-[#665E61]">Thai retail prices</span>
              </div>
            </div>
          </div>

          {/* DESKTOP SPLIT HERO (>= 768px) */}
          <div className="hidden md:grid grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* LEFT COLUMN: Editorial Copy, 3-Button Row & 3-Stat Strip */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="col-span-7 flex flex-col items-start text-left"
            >
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#665E61] mb-4">
                REAL-TIME AR BEAUTY • AI STYLIST • THB VANITY KIT
              </p>

              <h1
                className="font-serif-editorial font-semibold text-[#181517] tracking-tight leading-[1.06] mb-5 max-w-2xl"
                style={{
                  fontSize: 'clamp(2.55rem, 4.35vw, 4.05rem)',
                  textWrap: 'balance',
                }}
              >
                Test Every Look, Zero Guesswork,{' '}
                <span className="text-[#BE2E5B] italic">Exact Shades.</span>
              </h1>

              <p className="text-base lg:text-[17px] text-[#5C5356] leading-relaxed max-w-xl mb-7">
                Preview 12 trending Douyin, Thai glam, and glass-skin looks on live camera—or generate custom AI looks matched to real Thai beauty prices.
              </p>

              {/* Clean 3-Button Row */}
              <div className="flex flex-wrap items-center gap-3 mb-9">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => onEnterStudio(selectedLook.key)}
                  className="inline-flex items-center justify-center gap-2 bg-[#BE2E5B] hover:bg-[#A4244C] text-white font-semibold text-xs lg:text-sm px-6 py-3.5 rounded-full transition-colors shadow-[0_14px_30px_rgba(190,46,91,0.28)] whitespace-nowrap shrink-0"
                >
                  <span>Launch Live Studio</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>

                <button
                  type="button"
                  onClick={onOpenLookbook}
                  className="inline-flex items-center justify-center gap-1.5 bg-white/85 hover:bg-white text-[#181517] border border-[#181517]/12 font-semibold text-xs lg:text-sm px-5 py-3.5 rounded-full transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Explore Lookbook</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenVanityKit}
                  className="inline-flex items-center justify-center gap-1.5 bg-white/60 hover:bg-white text-[#181517] border border-[#181517]/12 font-semibold text-xs lg:text-sm px-5 py-3.5 rounded-full transition-colors whitespace-nowrap shrink-0"
                >
                  <span>8-Step Vanity Kit</span>
                </button>
              </div>

              {/* Bottom 3-Stat Strip */}
              <div className="w-full max-w-xl grid grid-cols-3 gap-6 pt-5 border-t border-[#181517]/10">
                <div>
                  <span className="block text-sm font-bold text-[#181517] mb-0.5">
                    468-Point Mesh
                  </span>
                  <span className="block text-xs text-[#665E61]">Sub-mm tracking</span>
                </div>
                <div>
                  <span className="block text-sm font-bold text-[#181517] mb-0.5">
                    12+ AI Looks
                  </span>
                  <span className="block text-xs text-[#665E61]">2-tone lips &amp; wispy lashes</span>
                </div>
                <div>
                  <span className="block text-sm font-bold text-[#181517] mb-0.5">
                    THB Kit
                  </span>
                  <span className="block text-xs text-[#665E61]">Real Thai retail prices</span>
                </div>
              </div>
            </motion.div>

            {/* RIGHT COLUMN: Framed Arched Vanity Mirror + Floating Frosted Pills + Live Preset Switcher */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="col-span-5 flex flex-col items-center"
            >
              <div className="relative w-full max-w-[330px] lg:max-w-[360px]">
                {/* Top-Left Floating Frosted Beauty Pill */}
                <div className="hidden lg:inline-flex items-center gap-2 absolute -left-8 top-10 z-20 px-3.5 py-2 rounded-full bg-white/88 backdrop-blur-xl border border-[#181517]/8 shadow-[0_12px_30px_rgba(24,21,23,0.08)] text-xs font-semibold text-[#181517] whitespace-nowrap">
                  <span>{activeHeroMeta.floatingTag}</span>
                </div>

                {/* Arched Luxury Vanity Mirror Frame */}
                <div className="p-2.5 rounded-t-full rounded-b-[2.85rem] bg-white/75 backdrop-blur-xl border border-[#181517]/10 shadow-[0_28px_72px_rgba(24,21,23,0.11)]">
                  <LookbookPortrait
                    look={selectedLook}
                    skinToneId={selectedSkinToneId}
                    hideControls
                    mirrorFrame
                  />
                </div>

                {/* Bottom-Right Floating Frosted Kit Pill */}
                <button
                  type="button"
                  onClick={onOpenVanityKit}
                  className="absolute -right-3 lg:-right-6 bottom-6 z-20 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/92 hover:bg-white backdrop-blur-xl border border-[#181517]/10 shadow-[0_12px_30px_rgba(24,21,23,0.1)] text-xs font-semibold text-[#181517] transition-transform hover:-translate-y-0.5 whitespace-nowrap"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#BE2E5B]" />
                  <span className="font-mono-tabular">{activeHeroMeta.kitEst}</span>
                </button>
              </div>

              {/* Interactive Live Preset Pills Below Arched Mirror */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 max-w-md">
                {HERO_PRESET_PILLS.map((preset) => {
                  const isSelected = selectedLook.key === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => onSelectLook(preset.key)}
                      aria-pressed={isSelected}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#181517] text-white shadow-xs'
                          : 'bg-white/85 text-[#665E61] border border-[#181517]/10 hover:text-[#181517] hover:bg-white'
                      }`}
                    >
                      {preset.pillLabel}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </div>

        {/* PINNED BOTTOM EDGE DARK ESPRESSO-CHARCOAL MARQUEE */}
        <div className="relative z-10 w-full bg-[#181517] text-[#FAF7F5] py-3 overflow-hidden border-t border-white/10">
          <div className="animate-lumiere-marquee text-[11px] font-semibold tracking-[0.18em] uppercase whitespace-nowrap">
            <span className="pr-2">{MARQUEE_TEXT}</span>
            <span className="pr-2">{MARQUEE_TEXT}</span>
            <span className="pr-2" aria-hidden="true">
              {MARQUEE_TEXT}
            </span>
          </div>
        </div>
      </section>

      {/* SECTION 2: FEATURED 3-LOOK LIVE PREVIEW STRIP */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7 sm:mb-9">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#BE2E5B] mb-1.5">
              Curated Trending Edits · Calibrated for {selectedSkinTone.shortLabel}
            </p>
            <h2 className="font-serif-editorial font-semibold text-3xl sm:text-4xl text-[#181517] tracking-tight">
              Three Signature Studio Looks
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenLookbook}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#181517] hover:text-[#BE2E5B] transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            <span>Explore All 12 Looks</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          {FEATURED_PREVIEW_CARDS.map((card) => {
            const look = MAKEUP_LOOKS.find((l) => l.key === card.key) || MAKEUP_LOOKS[0];
            const palette = getCalibratedToneProfile(look, selectedSkinTone.tier);
            const isHeroActive = selectedLook.key === look.key;

            const swatches: Array<[string, string]> = [
              ['Blush', palette.blushColor],
              ['Liner', palette.lipLinerColor],
              ['Lip', palette.lipColor],
              ['Lid', palette.eyeshadowCreaseColor],
            ];

            return (
              <div
                key={card.key}
                className={`group rounded-3xl p-6 transition-all flex flex-col justify-between border ${
                  isHeroActive
                    ? 'bg-white border-[#BE2E5B]/35 shadow-[0_18px_42px_rgba(190,46,91,0.09)]'
                    : 'bg-white/90 hover:bg-white border-[#181517]/8 shadow-[0_12px_32px_rgba(24,21,23,0.04)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[#BE2E5B]">
                      {card.badge}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLook(card.key);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`min-h-[44px] md:min-h-0 text-[11px] font-semibold px-3 py-1 rounded-full transition-colors cursor-pointer ${
                        isHeroActive
                          ? 'bg-[#F8EBEF] text-[#BE2E5B]'
                          : 'bg-[#FAF7F5] text-[#665E61] hover:text-[#181517]'
                      }`}
                    >
                      {isHeroActive ? 'On Mirror' : 'Preview'}
                    </button>
                  </div>

                  <h3 className="font-serif-editorial font-semibold text-2xl text-[#181517] mb-2">
                    {card.title}
                  </h3>

                  <p className="text-xs text-[#665E61] leading-relaxed mb-5">
                    {card.note}
                  </p>

                  {/* 4 Calibrated Pigment Swatches */}
                  <div className="grid grid-cols-4 gap-2 mb-6 pt-4 border-t border-[#181517]/8">
                    {swatches.map(([label, hex]) => (
                      <div key={label} className="flex flex-col items-start">
                        <span
                          className="w-7 h-7 rounded-full border border-black/10 shadow-xs mb-1.5"
                          style={{ backgroundColor: hex }}
                          title={`${label}: ${hex}`}
                        />
                        <span className="text-[10px] font-semibold text-[#181517]">{label}</span>
                        <span className="font-mono-tabular text-[9px] text-[#665E61]">{hex}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onEnterStudio(card.key)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#181517] group-hover:bg-[#BE2E5B] text-white text-xs font-semibold px-5 py-3 transition-colors cursor-pointer"
                >
                  <span>Try Look →</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: DEEP CHARCOAL (#181517) 3-STEP STUDIO BAND */}
      <section className="relative w-full bg-[#181517] text-[#FAF7F5] py-14 sm:py-18 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 82% 20%, rgba(190, 46, 91, 0.18) 0%, transparent 50%), radial-gradient(circle at 12% 85%, rgba(230, 184, 156, 0.10) 0%, transparent 45%)',
          }}
        />
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#F284A5] mb-2">
                From Live Mirror To Vanity Bag
              </p>
              <h2 className="font-serif-editorial font-semibold text-3xl sm:text-4xl text-white tracking-tight">
                Three Seamless Studio Steps
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#C7BFC2] max-w-md leading-relaxed">
              Calibrate undertones on your camera, explore all 12 curated aesthetics, and export a real Thai beauty shopping checklist in THB.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {THREE_STUDIO_STEPS.map((item) => (
              <button
                key={item.index}
                type="button"
                onClick={item.onClick}
                className="group text-left rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 hover:border-[#F284A5]/45 p-6 transition-all flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono-tabular text-[11px] font-bold tracking-wider uppercase text-[#F284A5] block mb-2.5">
                    {item.label}
                  </span>
                  <h3 className="font-serif-editorial font-semibold text-2xl text-white mb-2">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#C7BFC2] leading-relaxed mb-5">
                    {item.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white group-hover:text-[#F284A5] transition-colors">
                  <span>{item.cta}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
