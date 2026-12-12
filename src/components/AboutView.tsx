import React, { useState } from 'react';
import { ArrowRight, Check, Compass, Copy, Palette, Sparkles } from 'lucide-react';

interface AboutViewProps {
  onLaunchStudio: () => void;
}

interface PlacementZone {
  id: 'cheekbone' | 'eye_wing' | 'bridge' | 'jawline';
  label: string;
  xPercent: number;
  yPercent: number;
  detail: string;
}

const PLACEMENT_ZONES: PlacementZone[] = [
  {
    id: 'eye_wing',
    label: 'Eye-Wing Angle',
    xPercent: 74,
    yPercent: 39,
    detail: 'Matches outer-canthus tilt: upward razor wings lift hooded lids, while soft puppy wings elongate round eye sets.',
  },
  {
    id: 'bridge',
    label: 'Bridge Highlight',
    xPercent: 50,
    yPercent: 49,
    detail: 'Parallel cool-taupe bridge shading paired with pinpoint center sheen refines mid-face proportions naturally.',
  },
  {
    id: 'cheekbone',
    label: 'Cheekbone Lift Zone',
    xPercent: 25,
    yPercent: 55,
    detail: 'Blush swept toward the upper temple elevates longer faces; under-eye horizontal sweeps soften sharp cheekbones.',
  },
  {
    id: 'jawline',
    label: 'Jawline Sculpt',
    xPercent: 73,
    yPercent: 76,
    detail: 'Airbrushed contour hugging the mandibular edge frames the lower third without harsh streaks.',
  },
];

interface UndertoneSeason {
  id: 'cool' | 'warm' | 'neutral';
  label: string;
  description: string;
  swatches: Array<{
    role: string;
    name: string;
    hex: string;
  }>;
}

const SEASONAL_UNDERTONES: UndertoneSeason[] = [
  {
    id: 'cool',
    label: 'Cool / Jewel',
    description: 'Blue-pink, plum, and crisp slate-taupe tones that brighten cool rosy undertones without turning orange.',
    swatches: [
      { role: 'Blush', name: 'Petal Rose', hex: '#E87A96' },
      { role: 'Shadow', name: 'Charcoal Plum', hex: '#3D323A' },
      { role: 'Contour', name: 'Cool Ash Taupe', hex: '#6E5C5B' },
      { role: 'Lip', name: 'Cherry Velvet', hex: '#8F1D3A' },
    ],
  },
  {
    id: 'warm',
    label: 'Warm / Golden',
    description: 'Sun-baked espresso, peach-terracotta, and toasted caramel pigments that amplify golden olive warmth.',
    swatches: [
      { role: 'Blush', name: 'Spiced Terracotta', hex: '#C96D51' },
      { role: 'Shadow', name: 'Roasted Espresso', hex: '#4A281C' },
      { role: 'Contour', name: 'Warm Bronze', hex: '#7A482F' },
      { role: 'Lip', name: 'Caramel Suede', hex: '#9E543B' },
    ],
  },
  {
    id: 'neutral',
    label: 'Neutral / Olive',
    description: 'Balanced rosewood, champagne-bronze, and muted mauve shades that harmonize effortlessly across lighting.',
    swatches: [
      { role: 'Blush', name: 'Dusty Rosewood', hex: '#C6737D' },
      { role: 'Shadow', name: 'Champagne Bronze', hex: '#9E795B' },
      { role: 'Contour', name: 'Balanced Mink', hex: '#755D54' },
      { role: 'Lip', name: 'Toasted Mauve', hex: '#A6525E' },
    ],
  },
];

const FEATURE_CARDS = [
  {
    icon: Compass,
    number: '01.',
    title: 'Proportion-First Placement',
    description:
      'Discover where blush, contour, and wing geometry sit best for your natural facial ratios and bone structure.',
  },
  {
    icon: Palette,
    number: '02.',
    title: 'True Undertone Harmony',
    description:
      'Uncover warm, cool, or neutral seasonal palettes so every lip, cheek, and shadow tone melts seamlessly into your skin.',
  },
  {
    icon: Sparkles,
    number: '03.',
    title: 'Risk-Free Vanity Preview',
    description:
      'Compare 7 distinct editorial aesthetics live in the studio mirror before applying a single brush stroke.',
  },
];

export function AboutView({ onLaunchStudio }: AboutViewProps) {
  const [activeZone, setActiveZone] = useState<PlacementZone>(PLACEMENT_ZONES[0]);
  const [activeSeasonId, setActiveSeasonId] = useState<'cool' | 'warm' | 'neutral'>('cool');
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const activeSeason =
    SEASONAL_UNDERTONES.find((s) => s.id === activeSeasonId) || SEASONAL_UNDERTONES[0];

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
    } catch {
      // ignore
    }
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex((curr) => (curr === hex ? null : curr)), 1600);
  };

  return (
    <div className="w-full bg-[#FAF7F8]">
      {/* 1. SPLIT HERO + INTERACTIVE PLACEMENT BLUEPRINT CARD */}
      <section className="max-w-6xl mx-auto px-6 pt-12 pb-14 lg:pt-20 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left: Editorial Headline & Story */}
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-4">
              Lumière Studio Philosophy · Tailored Artistry
            </p>
            <h1
              className="font-serif-editorial font-semibold text-[#1E1B1C] tracking-tight leading-[1.06] mb-6"
              style={{
                fontSize: 'clamp(2.35rem, 4.2vw, 3.75rem)',
                textWrap: 'balance',
              }}
            >
              Beauty Tailored to Your Proportions &amp; Undertone.
            </h1>
            <p className="text-base sm:text-lg text-[#665E61] leading-relaxed mb-8 max-w-xl">
              Great editorial makeup isn&apos;t copied from a single chart—it&apos;s mapped to your bone structure, eye angle, and skin temperature. Explore how targeted contour, shadow depth, and seasonal pigment harmony work together.
            </p>
            <button
              type="button"
              onClick={onLaunchStudio}
              className="inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] text-white font-semibold text-sm px-7 py-3.5 rounded-full transition-colors shadow-[0_10px_26px_rgba(209,107,138,0.25)] whitespace-nowrap shrink-0"
            >
              <span>Launch Live Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Right: Interactive Facial Proportion & Placement Diagram Card */}
          <div className="lg:col-span-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#1E1B1C]/8 shadow-[0_20px_55px_rgba(30,27,28,0.06)]">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <p className="text-xs font-semibold text-[#D16B8A]">Interactive Blueprint</p>
                  <h2 className="font-serif-editorial font-semibold text-xl text-[#1E1B1C]">
                    Facial Proportion &amp; Placement Map
                  </h2>
                </div>
                <span className="text-[11px] text-[#665E61]">Tap any zone</span>
              </div>

              {/* Stylized Face Contour Diagram */}
              <div className="relative w-full aspect-[4/3] rounded-2xl bg-[#FAF7F8] border border-[#1E1B1C]/6 overflow-hidden">
                <svg
                  viewBox="0 0 400 300"
                  fill="none"
                  className="w-full h-full"
                  aria-label="Stylized facial proportion and makeup placement blueprint"
                >
                  {/* Soft symmetry guidelines */}
                  <line x1="200" y1="22" x2="200" y2="278" stroke="#D16B8A" strokeOpacity="0.2" strokeDasharray="4 4" />
                  <line x1="100" y1="118" x2="300" y2="118" stroke="#D16B8A" strokeOpacity="0.16" strokeDasharray="4 4" />

                  {/* Stylized Face Silhouette */}
                  <path
                    d="M200 36 C252 36 286 78 286 142 C286 206 250 264 200 268 C150 264 114 206 114 142 C114 78 148 36 200 36 Z"
                    fill="#FFFFFF"
                    stroke="#1E1B1C"
                    strokeOpacity="0.14"
                    strokeWidth="1.5"
                  />

                  {/* Brows */}
                  <path d="M138 104 Q160 95 182 103" stroke="#1E1B1C" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M262 104 Q240 95 218 103" stroke="#1E1B1C" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />

                  {/* Eyes + Wing Angle */}
                  <path d="M144 120 Q162 113 180 120 Q162 126 144 120 Z" stroke="#1E1B1C" strokeOpacity="0.6" strokeWidth="1.4" />
                  <path d="M256 120 Q238 113 220 120 Q238 126 256 120 Z" stroke="#1E1B1C" strokeOpacity="0.6" strokeWidth="1.4" />
                  <path
                    d="M256 120 L272 112"
                    stroke={activeZone.id === 'eye_wing' ? '#D16B8A' : '#1E1B1C'}
                    strokeWidth={activeZone.id === 'eye_wing' ? 2.6 : 1.5}
                    strokeLinecap="round"
                  />

                  {/* Nose Bridge Highlight */}
                  <line
                    x1="200"
                    y1="114"
                    x2="200"
                    y2="174"
                    stroke={activeZone.id === 'bridge' ? '#D16B8A' : '#C6B4B8'}
                    strokeWidth={activeZone.id === 'bridge' ? 5 : 3}
                    strokeLinecap="round"
                  />

                  {/* Cheekbone Lift Zones */}
                  <ellipse
                    cx="144"
                    cy="160"
                    rx="20"
                    ry="10"
                    transform="rotate(-24 144 160)"
                    fill="#D16B8A"
                    fillOpacity={activeZone.id === 'cheekbone' ? 0.34 : 0.14}
                  />
                  <ellipse
                    cx="256"
                    cy="160"
                    rx="20"
                    ry="10"
                    transform="rotate(24 256 160)"
                    fill="#D16B8A"
                    fillOpacity={activeZone.id === 'cheekbone' ? 0.34 : 0.14}
                  />

                  {/* Jawline Sculpt Curves */}
                  <path
                    d="M126 184 Q142 234 176 254"
                    stroke={activeZone.id === 'jawline' ? '#D16B8A' : '#8C6E69'}
                    strokeOpacity={activeZone.id === 'jawline' ? 0.85 : 0.25}
                    strokeWidth={activeZone.id === 'jawline' ? 4 : 2.5}
                    strokeLinecap="round"
                  />
                  <path
                    d="M274 184 Q258 234 224 254"
                    stroke={activeZone.id === 'jawline' ? '#D16B8A' : '#8C6E69'}
                    strokeOpacity={activeZone.id === 'jawline' ? 0.85 : 0.25}
                    strokeWidth={activeZone.id === 'jawline' ? 4 : 2.5}
                    strokeLinecap="round"
                  />

                  {/* Lips */}
                  <path
                    d="M174 214 Q188 206 200 211 Q212 206 226 214 Q200 227 174 214 Z"
                    fill="#D16B8A"
                    fillOpacity="0.28"
                    stroke="#1E1B1C"
                    strokeOpacity="0.35"
                    strokeWidth="1.1"
                  />
                </svg>

                {/* Callout Badges */}
                {PLACEMENT_ZONES.map((zone) => {
                  const isActive = activeZone.id === zone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => setActiveZone(zone)}
                      style={{ left: `${zone.xPercent}%`, top: `${zone.yPercent}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all whitespace-nowrap shadow-sm ${
                        isActive
                          ? 'bg-[#D16B8A] text-white scale-105'
                          : 'bg-white/95 text-[#1E1B1C] border border-[#1E1B1C]/12 hover:border-[#D16B8A]'
                      }`}
                    >
                      {zone.label}
                    </button>
                  );
                })}
              </div>

              {/* Selected Zone Explanation */}
              <div className="mt-4 rounded-2xl bg-[#F8EBEF]/70 p-4 border border-[#D16B8A]/15">
                <p className="text-xs font-semibold text-[#1E1B1C] mb-1">{activeZone.label}</p>
                <p className="text-xs text-[#665E61] leading-relaxed">{activeZone.detail}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE SEASONAL UNDERTONE SWATCH EXPLORER */}
      <section className="max-w-6xl mx-auto px-6 py-10 lg:py-14">
        <div className="bg-white rounded-3xl p-7 sm:p-10 border border-[#1E1B1C]/8 shadow-[0_16px_45px_rgba(30,27,28,0.04)]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-2">
                Seasonal Undertone Swatch Explorer
              </p>
              <h2 className="font-serif-editorial font-semibold text-2xl sm:text-4xl text-[#1E1B1C]">
                Explore Your Temperature Harmony
              </h2>
            </div>

            {/* 3-Tab Undertone Switcher */}
            <div className="inline-flex items-center p-1 bg-[#FAF7F8] rounded-full border border-[#1E1B1C]/10 self-start md:self-auto">
              {SEASONAL_UNDERTONES.map((season) => {
                const active = season.id === activeSeasonId;
                return (
                  <button
                    key={season.id}
                    type="button"
                    onClick={() => setActiveSeasonId(season.id)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D16B8A] text-white'
                        : 'text-[#665E61] hover:text-[#1E1B1C]'
                    }`}
                  >
                    {season.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <p className="text-sm text-[#665E61] max-w-xl">{activeSeason.description}</p>
            {copiedHex && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#BC5877] shrink-0">
                <Check className="w-3.5 h-3.5" />
                Copied {copiedHex}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {activeSeason.swatches.map((sw) => {
              const isCopied = copiedHex === sw.hex;
              return (
                <button
                  key={sw.role}
                  type="button"
                  onClick={() => handleCopyHex(sw.hex)}
                  className="group rounded-2xl p-4 bg-[#FAF7F8] hover:bg-[#F8EBEF] border border-[#1E1B1C]/6 transition-colors text-left"
                >
                  <div
                    className="w-full h-16 rounded-xl mb-3 border border-black/8 shadow-inner"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D16B8A]">
                      {sw.role}
                    </span>
                    {isCopied ? (
                      <Check className="w-3.5 h-3.5 text-[#BC5877]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#665E61]/50 group-hover:text-[#1E1B1C]" />
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#1E1B1C] mt-0.5">{sw.name}</p>
                  <p className="font-mono-tabular text-xs text-[#665E61]">{sw.hex}</p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. THREE ELEVATED EDITORIAL FEATURE CARDS */}
      <section className="max-w-6xl mx-auto px-6 py-10 lg:py-14">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.number}
                className="bg-white rounded-3xl p-8 border border-[#D16B8A]/18 shadow-[0_14px_38px_rgba(30,27,28,0.04)] flex flex-col justify-between"
              >
                <div>
                  <div className="w-10 h-10 rounded-2xl bg-[#F8EBEF] flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5 text-[#D16B8A]" />
                  </div>
                  <p className="text-xs font-mono-tabular font-semibold text-[#D16B8A] mb-1.5">
                    {card.number}
                  </p>
                  <h3 className="font-serif-editorial font-semibold text-2xl text-[#1E1B1C] mb-3">
                    {card.title}
                  </h3>
                  <p className="text-sm text-[#665E61] leading-relaxed">
                    {card.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 4. BOTTOM INVITATION BANNER */}
      <section className="max-w-6xl mx-auto px-6 pt-6 pb-20 lg:pb-28">
        <div className="rounded-3xl bg-[#F8EBEF] p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border border-[#D16B8A]/22">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D16B8A] mb-2">
              Private Real-Time Vanity
            </p>
            <h3 className="font-serif-editorial font-semibold text-2xl sm:text-3xl text-[#1E1B1C]">
              Test all 7 contoured editorial aesthetics on your own face.
            </h3>
          </div>
          <button
            type="button"
            onClick={onLaunchStudio}
            className="inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] text-white font-semibold text-sm px-7 py-3.5 rounded-full transition-colors shadow-sm whitespace-nowrap shrink-0"
          >
            <span>Enter Live Studio</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
}
