import React, { useState } from 'react';
import { ArrowRight, Cpu, Layers, Lock, ScanFace, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { motion } from 'motion/react';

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
    index: '01 • 468-Landmark Facial Geometry',
    icon: ScanFace,
    title: 'Real-Time Browser Mesh Tracking',
    description:
      'Maps lid creases, lip borders, zygomatic cheek planes, and lash roots directly in the browser so every liner wing and lip border locks smoothly to live movement.',
  },
  {
    index: '02 • CIELAB Undertone & Luminance Engine',
    icon: Cpu,
    title: 'Adaptive Skin-Space Calibration',
    description:
      'Color-space sampling on FastAPI calibrates pigment opacity, saturation, and warmth across skin depths to prevent grey or chalky casting on tan and deep skin.',
  },
  {
    index: '03 • Smart Retail Concierge',
    icon: Layers,
    title: 'Curated Routines & Bag Deduplication',
    description:
      'Pairs look recommendations with an 8-step shoppable THB routine matched to your skin tone, deduplicating items you already own with tailored application tips.',
  },
];

export function AboutView({ onLaunchStudio }: AboutViewProps) {
  const [activeZone, setActiveZone] = useState<PlacementZone>(PLACEMENT_ZONES[0]);

  return (
    <div className="w-full relative overflow-hidden">
      {/* Ambient Radial Silk Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[520px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(245, 184, 203, 0.36) 0%, rgba(248, 235, 239, 0.14) 55%, transparent 78%)',
        }}
      />

      {/* BENTO BLOCK 1 — THE VISION + INTERACTIVE PLACEMENT MESH */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pb-12 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-stretch">
          {/* Left Bento Card: The Vision */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 rounded-[2rem] bg-white/55 backdrop-blur-xl border border-white/80 shadow-[0_18px_50px_rgba(209,107,138,0.09)] p-7 sm:p-9 flex flex-col justify-between"
          >
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#BE2E5B] mb-3.5">
                The Vision
              </p>
              <h1
                className="font-serif-editorial font-semibold text-[#181517] tracking-tight leading-[1.08] mb-5"
                style={{
                  fontSize: 'clamp(2rem, 3.6vw, 3.15rem)',
                  textWrap: 'balance',
                }}
              >
                Precision Facial Geometry Meets Undertone-Calibrated Artistry.
              </h1>
              <p className="text-sm sm:text-base text-[#5C5356] leading-relaxed mb-4">
                LUMIÈRE.AI replaces heavy beauty filters and guesswork shopping with sub-millimeter facial mapping and true color science. Every lip liner, blush sweep, and lash cluster adapts cleanly to bone structure and ambient lighting before you commit to a single product.
              </p>
              <p className="text-sm text-[#665E61] leading-relaxed mb-7">
                Preview Thai Editorial Glam, spiky Douyin cluster lashes, and layered 2-tone lip combos across four skin depths with natural skin texture preserved underneath.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-[#181517]/10">
              <button
                type="button"
                onClick={onLaunchStudio}
                className="inline-flex items-center justify-center gap-2 bg-[#BE2E5B] hover:bg-[#A4244C] text-white font-semibold text-xs sm:text-sm px-6 py-3 rounded-full transition-colors shadow-[0_10px_24px_rgba(190,46,91,0.25)] whitespace-nowrap shrink-0"
              >
                <span>Launch Live Studio</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs font-medium text-[#665E61]">
                468 Landmarks · CIELAB Calibration · 12+ Looks
              </span>
            </div>
          </motion.div>

          {/* Right Bento Card: Interactive Placement Blueprint */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.45 }}
            className="lg:col-span-6 rounded-[2rem] bg-white/55 backdrop-blur-xl border border-white/80 shadow-[0_18px_50px_rgba(209,107,138,0.09)] p-6 sm:p-8 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-semibold text-[#D16B8A]">Geometry Blueprint</p>
                <h2 className="font-serif-editorial font-semibold text-xl text-[#1E1B1C]">
                  Interactive Placement Mesh
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#665E61]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#D16B8A]" />
                <span>Tap a zone</span>
              </span>
            </div>

            <div className="relative w-full aspect-[4/3] rounded-2xl bg-[#FDF7F9]/90 border border-[#D16B8A]/12 overflow-hidden">
              <svg
                viewBox="0 0 400 300"
                fill="none"
                className="w-full h-full"
                aria-label="Stylized facial geometry and cosmetic placement blueprint"
              >
                <line x1="200" y1="22" x2="200" y2="278" stroke="#D16B8A" strokeOpacity="0.22" strokeDasharray="4 4" />
                <line x1="100" y1="118" x2="300" y2="118" stroke="#D16B8A" strokeOpacity="0.18" strokeDasharray="4 4" />
                <path
                  d="M200 36 C252 36 286 78 286 142 C286 206 250 264 200 268 C150 264 114 206 114 142 C114 78 148 36 200 36 Z"
                  fill="#FFFFFF"
                  stroke="#1E1B1C"
                  strokeOpacity="0.14"
                  strokeWidth="1.5"
                />
                <path d="M138 104 Q160 95 182 103" stroke="#1E1B1C" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M262 104 Q240 95 218 103" stroke="#1E1B1C" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M144 120 Q162 113 180 120 Q162 126 144 120 Z" stroke="#1E1B1C" strokeOpacity="0.6" strokeWidth="1.4" />
                <path d="M256 120 Q238 113 220 120 Q238 126 256 120 Z" stroke="#1E1B1C" strokeOpacity="0.6" strokeWidth="1.4" />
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
                    className={`min-h-[44px] sm:min-h-0 absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all whitespace-nowrap shadow-xs cursor-pointer ${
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

            <div className="mt-4 pt-4 border-t border-[#D16B8A]/15">
              <p className="text-xs font-semibold text-[#1E1B1C] mb-1">{activeZone.label}</p>
              <p className="text-xs text-[#665E61] leading-relaxed">{activeZone.detail}</p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* BENTO BLOCK 2 — CORE TECHNOLOGY (3 FROSTED GLASSMORPHISM CARDS) */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8 lg:py-12">
        <div className="mb-7 sm:mb-9">
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-2">
            Core Technology
          </p>
          <h2 className="font-serif-editorial font-semibold text-2xl sm:text-4xl text-[#1E1B1C] tracking-tight">
            Inside the Studio Engine
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PIPELINE_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.article
                key={card.index}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: idx * 0.08, duration: 0.45 }}
                whileHover={{ y: -3 }}
                className="rounded-3xl bg-white/55 backdrop-blur-xl border border-white/80 shadow-[0_14px_40px_rgba(209,107,138,0.08)] p-7 sm:p-8 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#D16B8A]">
                      {card.index}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-white/90 border border-[#D16B8A]/18 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[#D16B8A]" />
                    </div>
                  </div>
                  <h3 className="font-serif-editorial font-semibold text-2xl text-[#1E1B1C] leading-snug mb-3">
                    {card.title}
                  </h3>
                  <p className="text-sm text-[#665E61] leading-relaxed">{card.description}</p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* BENTO BLOCK 3 — PRIVACY & STUDIO CTA BANNER */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-8 md:pb-24">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45 }}
          className="rounded-[2rem] bg-gradient-to-br from-[#F8E4EC]/90 via-white/80 to-[#F4D8E2]/80 backdrop-blur-2xl border border-[#181517]/8 shadow-[0_22px_60px_rgba(24,21,23,0.08)] p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8"
        >
          <div className="space-y-4 max-w-2xl">
            <h2 className="font-serif-editorial font-semibold text-2xl sm:text-4xl text-[#181517] tracking-tight">
              Step into the Private Real-Time Vanity
            </h2>
            <p className="text-sm text-[#5C5356] leading-relaxed">
              Every live camera frame is processed privately in your browser memory for real-time landmark lock and only captured on demand when you request an undertone analysis.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/85 border border-[#181517]/10 text-xs font-semibold text-[#181517]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#BE2E5B]" />
                <span>100% In-Browser Face Tracking</span>
              </span>
              <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/85 border border-[#181517]/10 text-xs font-semibold text-[#181517]">
                <Lock className="w-3.5 h-3.5 text-[#BE2E5B]" />
                <span>Zero Video Storage</span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLaunchStudio}
            className="inline-flex items-center justify-center gap-2.5 bg-[#BE2E5B] hover:bg-[#A4244C] text-white font-semibold text-sm px-7 py-4 rounded-full transition-colors shadow-[0_12px_28px_rgba(190,46,91,0.28)] whitespace-nowrap shrink-0 self-start lg:self-center"
          >
            <span>Launch Live Studio</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      </section>
    </div>
  );
}
