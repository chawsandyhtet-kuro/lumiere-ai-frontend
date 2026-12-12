import React, { useState } from 'react';
import { ArrowRight, Cpu, Layers, ScanFace, SlidersHorizontal } from 'lucide-react';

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
    detail:
      'Outer-canthus tilt determines whether an upward siren wing or a soft elongated puppy liner harmonizes with lid fold geometry.',
  },
  {
    id: 'bridge',
    label: 'Bridge Plane',
    xPercent: 50,
    yPercent: 49,
    detail:
      'Sub-millimeter nasal-bridge landmarks anchor soft contour shadows and pinpoint highlight placement cleanly.',
  },
  {
    id: 'cheekbone',
    label: 'Zygomatic Lift',
    xPercent: 25,
    yPercent: 55,
    detail:
      'Blush vectors shift automatically between lifted temple sweeps, under-eye Igari watercolor, and sun-kissed nose bridges.',
  },
  {
    id: 'jawline',
    label: 'Jawline Contour',
    xPercent: 73,
    yPercent: 76,
    detail:
      'Mandibular boundary tracking keeps diffused bronzer and contour tucked cleanly along the lower third with zero edge bleed.',
  },
];

const PIPELINE_CARDS = [
  {
    index: '01 · 468-Landmark Facial Geometry',
    icon: ScanFace,
    title: 'Real-Time Browser Mesh Tracking',
    description:
      'Maps lid creases, lip borders, zygomatic cheek planes, and lash roots at 60fps directly in the browser so every liner wing and lip border locks smoothly to live motion.',
  },
  {
    index: '02 · CIELAB Undertone & Luminance Engine',
    icon: Cpu,
    title: 'Adaptive Skin-Space Calibration',
    description:
      'Color-space sampling on FastAPI using scikit-learn K-Means and OpenCV calibrates pigment opacity, saturation, and warmth to prevent grey or ashy casting on deep skin.',
  },
  {
    index: '03 · Concierge Routine & Bag Sync',
    icon: Layers,
    title: 'Retail Matching & Bag Deduplication',
    description:
      'Generative beauty styling paired with live Thai retail matching across Konvy, Eveandboy, and Sephora Thailand, deduplicating products you already own with formula-aware tips.',
  },
];

const STACK_BADGES = [
  'Next.js',
  'TypeScript',
  'MediaPipe',
  'FastAPI',
  'OpenCV',
  'Gemini AI',
];

export function AboutView({ onLaunchStudio }: AboutViewProps) {
  const [activeZone, setActiveZone] = useState<PlacementZone>(PLACEMENT_ZONES[0]);

  return (
    <div className="w-full bg-[#FAF7F8]">
      {/* SECTION 1 — EDITORIAL VISION SPLIT HEADER */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left: Editorial Vision Statement */}
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-4">
                Editorial Vision · Architecture &amp; Craft
              </p>
              <h1
                className="font-serif-editorial font-semibold text-[#1E1B1C] tracking-tight leading-[1.06] mb-6"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.6rem)',
                  textWrap: 'balance',
                }}
              >
                Real-Time Computer Vision Meets Undertone-Calibrated Artistry.
              </h1>
              <p className="text-base sm:text-[17px] text-[#665E61] leading-relaxed mb-5 max-w-xl">
                LUMIÈRE.AI was built to replace generic beauty filters and guesswork shopping with precision facial geometry and true color science. Every shade, wing angle, and blush placement adapts dynamically to bone structure and skin luminance before you buy a single product.
              </p>
              <p className="text-sm sm:text-base text-[#665E61] leading-relaxed mb-8 max-w-xl">
                Whether previewing Thai Editorial Glam, spiky Douyin cluster lashes, or an Espresso-lined Cherry Cola lip across four distinct skin depths, pigments blend seamlessly without masking natural texture.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-[#1E1B1C]/10">
              <button
                type="button"
                onClick={onLaunchStudio}
                className="inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] text-white font-semibold text-sm px-7 py-3.5 rounded-full transition-colors shadow-[0_10px_26px_rgba(209,107,138,0.24)] whitespace-nowrap shrink-0"
              >
                <span>Launch Live Studio</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-xs text-[#665E61]">
                <span>468 Landmarks</span>
                <span aria-hidden="true">·</span>
                <span>CIELAB Color Science</span>
                <span aria-hidden="true">·</span>
                <span>12+ Looks</span>
              </div>
            </div>
          </div>

          {/* Right: Interactive Facial Geometry Blueprint */}
          <div className="lg:col-span-6 flex">
            <div className="w-full bg-white rounded-3xl p-6 sm:p-8 border border-[#1E1B1C]/8 shadow-[0_18px_48px_rgba(30,27,28,0.05)] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <p className="text-xs font-semibold text-[#D16B8A]">Geometry Blueprint</p>
                  <h2 className="font-serif-editorial font-semibold text-xl text-[#1E1B1C]">
                    Interactive Placement Mesh
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#665E61]">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#D16B8A]" />
                  <span>Select a zone</span>
                </span>
              </div>

              <div className="relative w-full aspect-[4/3] rounded-2xl bg-[#FAF7F8] border border-[#1E1B1C]/6 overflow-hidden">
                <svg
                  viewBox="0 0 400 300"
                  fill="none"
                  className="w-full h-full"
                  aria-label="Stylized facial geometry and cosmetic placement blueprint"
                >
                  <line
                    x1="200"
                    y1="22"
                    x2="200"
                    y2="278"
                    stroke="#D16B8A"
                    strokeOpacity="0.2"
                    strokeDasharray="4 4"
                  />
                  <line
                    x1="100"
                    y1="118"
                    x2="300"
                    y2="118"
                    stroke="#D16B8A"
                    strokeOpacity="0.16"
                    strokeDasharray="4 4"
                  />

                  <path
                    d="M200 36 C252 36 286 78 286 142 C286 206 250 264 200 268 C150 264 114 206 114 142 C114 78 148 36 200 36 Z"
                    fill="#FFFFFF"
                    stroke="#1E1B1C"
                    strokeOpacity="0.14"
                    strokeWidth="1.5"
                  />

                  <path
                    d="M138 104 Q160 95 182 103"
                    stroke="#1E1B1C"
                    strokeOpacity="0.55"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M262 104 Q240 95 218 103"
                    stroke="#1E1B1C"
                    strokeOpacity="0.55"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  <path
                    d="M144 120 Q162 113 180 120 Q162 126 144 120 Z"
                    stroke="#1E1B1C"
                    strokeOpacity="0.6"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M256 120 Q238 113 220 120 Q238 126 256 120 Z"
                    stroke="#1E1B1C"
                    strokeOpacity="0.6"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M256 120 L272 112"
                    stroke={activeZone.id === 'eye_wing' ? '#D16B8A' : '#1E1B1C'}
                    strokeWidth={activeZone.id === 'eye_wing' ? 2.6 : 1.5}
                    strokeLinecap="round"
                  />

                  <line
                    x1="200"
                    y1="114"
                    x2="200"
                    y2="174"
                    stroke={activeZone.id === 'bridge' ? '#D16B8A' : '#C6B4B8'}
                    strokeWidth={activeZone.id === 'bridge' ? 5 : 3}
                    strokeLinecap="round"
                  />

                  <ellipse
                    cx="144"
                    cy="160"
                    rx="20"
                    ry="10"
                    transform="rotate(-24 144 160)"
                    fill="#D16B8A"
                    fillOpacity={activeZone.id === 'cheekbone' ? 0.36 : 0.14}
                  />
                  <ellipse
                    cx="256"
                    cy="160"
                    rx="20"
                    ry="10"
                    transform="rotate(24 256 160)"
                    fill="#D16B8A"
                    fillOpacity={activeZone.id === 'cheekbone' ? 0.36 : 0.14}
                  />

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

                  <path
                    d="M174 214 Q188 206 200 211 Q212 206 226 214 Q200 227 174 214 Z"
                    fill="#D16B8A"
                    fillOpacity="0.28"
                    stroke="#1E1B1C"
                    strokeOpacity="0.35"
                    strokeWidth="1.1"
                  />
                </svg>

                {PLACEMENT_ZONES.map((zone) => {
                  const isActive = activeZone.id === zone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => setActiveZone(zone)}
                      style={{ left: `${zone.xPercent}%`, top: `${zone.yPercent}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all whitespace-nowrap shadow-xs ${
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

              <div className="mt-4 pt-4 border-t border-[#1E1B1C]/8">
                <p className="text-xs font-semibold text-[#1E1B1C] mb-1">{activeZone.label}</p>
                <p className="text-xs text-[#665E61] leading-relaxed">{activeZone.detail}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2 — HOW THE PIPELINE WORKS (3 TECHNICAL CARDS) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14 border-t border-[#1E1B1C]/8">
        <div className="mb-8 sm:mb-10">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-2">
            System Architecture
          </p>
          <h2 className="font-serif-editorial font-semibold text-2xl sm:text-4xl text-[#1E1B1C] tracking-tight">
            How the Pipeline Works
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {PIPELINE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.index}
                className="bg-white rounded-3xl p-7 sm:p-8 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <span className="font-mono-tabular text-xs font-semibold text-[#D16B8A]">
                      {card.index}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-[#F8EBEF] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#D16B8A]" />
                    </div>
                  </div>
                  <h3 className="font-serif-editorial font-semibold text-2xl text-[#1E1B1C] leading-snug mb-3">
                    {card.title}
                  </h3>
                  <p className="text-sm text-[#665E61] leading-relaxed">{card.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* SECTION 3 — CREATOR & STACK FOOTER CARD */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-20 lg:pb-24">
        <div className="bg-white rounded-3xl p-7 sm:p-10 border border-[#1E1B1C]/10 shadow-[0_16px_44px_rgba(30,27,28,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#D16B8A] mb-1.5">
                Designed &amp; Engineered By
              </p>
              <h2 className="font-serif-editorial font-semibold text-2xl sm:text-3xl text-[#1E1B1C]">
                Chaw Sandy Htet (Kuro)
              </h2>
              <p className="text-sm text-[#665E61] mt-1">
                Computer Science &amp; Digital Innovation
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {STACK_BADGES.map((tech) => (
                <span
                  key={tech}
                  className="px-3 py-1.5 rounded-lg bg-[#FAF7F8] border border-[#1E1B1C]/10 text-xs font-medium text-[#1E1B1C] whitespace-nowrap"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onLaunchStudio}
            className="inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] text-white font-semibold text-sm px-7 py-3.5 rounded-full transition-colors shadow-[0_10px_26px_rgba(209,107,138,0.24)] whitespace-nowrap shrink-0 self-start lg:self-center"
          >
            <span>Launch Live Studio →</span>
          </button>
        </div>
      </section>
    </div>
  );
}
