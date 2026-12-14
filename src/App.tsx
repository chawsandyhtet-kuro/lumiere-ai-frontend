import React, { useState } from 'react';
import { ArrowRight, Camera, Grid, Home, Info, ShoppingBag } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AboutView } from './components/AboutView';
import { HomeView } from './components/HomeView';
import { LookbookView } from './components/LookbookView';
import { StudioView } from './components/StudioView';
import { VanityKitView } from './components/VanityKitView';
import { LookKey, ModelSkinToneId } from './data/looks';
import { CustomAiLook, FaceAnalysisResponse } from './services/lumiereApi';

type ActiveTab = 'home' | 'lookbook' | 'studio' | 'vanity' | 'about';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedLookKey, setSelectedLookKey] = useState<LookKey>('douyin');
  const [selectedSkinToneId, setSelectedSkinToneId] = useState<ModelSkinToneId>('light_medium_warm');
  const [analysis, setAnalysis] = useState<FaceAnalysisResponse | null>(null);
  const [activeCustomLook, setActiveCustomLook] = useState<CustomAiLook | null>(null);

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo(0, 0);
  };

  const navigateToStudio = (lookKey?: LookKey) => {
    if (lookKey) {
      setActiveCustomLook(null);
      setSelectedLookKey(lookKey);
    }
    handleTabChange('studio');
  };

  const handleSelectPresetLook = (lookKey: LookKey) => {
    setActiveCustomLook(null);
    setSelectedLookKey(lookKey);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh] flex flex-col bg-[#FAF7F5] text-[#181517]">
        {/* Top Navbar: Mobile (LUMIÈRE. + Studio pill), Desktop 3-Zone Editorial Bar */}
        <header className="fixed top-0 left-0 right-0 z-40 h-14 md:h-[72px] w-full bg-[#FAF7F5]/85 backdrop-blur-xl border-b border-[#181517]/8">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4 md:gap-8">
            {/* Zone 1: Refined Editorial Serif Wordmark */}
            <button
              type="button"
              onClick={() => handleTabChange('home')}
              className="inline-flex items-baseline whitespace-nowrap shrink-0 group"
            >
              <span className="font-serif-editorial font-bold text-xl md:text-2xl tracking-tight text-[#181517]">
                LUMIÈRE<span className="text-[#BE2E5B]">.</span>
              </span>
            </button>

            {/* Zone 2: Desktop Single-Line Typography Nav Links */}
            <nav
              aria-label="Primary Navigation"
              className="hidden md:flex items-center gap-7"
            >
              {(
                [
                  { id: 'home', label: 'Home' },
                  { id: 'studio', label: 'Studio' },
                  { id: 'lookbook', label: 'Lookbook' },
                  { id: 'vanity', label: 'Vanity Kit' },
                  { id: 'about', label: 'About' },
                ] as const
              ).map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabChange(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative py-1 text-sm transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'font-semibold text-[#181517]'
                        : 'font-medium text-[#665E61] hover:text-[#181517]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isActive && (
                      <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#BE2E5B] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Desktop Launch Studio CTA + Mobile Compact Studio Quick-Launch Pill */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => navigateToStudio()}
                className="hidden md:inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#BE2E5B] hover:bg-[#A4244C] text-white text-xs font-semibold transition-colors shadow-[0_8px_20px_rgba(190,46,91,0.24)] whitespace-nowrap shrink-0"
              >
                <span>Launch Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => navigateToStudio()}
                className="md:hidden min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#BE2E5B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content with clearance below fixed top bar + safe-area mobile bottom clearance */}
        <main
          className={`flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0 ${
            activeTab === 'home'
              ? 'pt-14 md:pt-[72px]'
              : activeTab === 'studio'
              ? 'pt-16 md:pt-28'
              : 'pt-20 md:pt-28'
          }`}
        >
          {activeTab === 'home' && (
            <HomeView
              selectedLookKey={selectedLookKey}
              onSelectLook={handleSelectPresetLook}
              selectedSkinToneId={selectedSkinToneId}
              onEnterStudio={navigateToStudio}
              onOpenLookbook={() => handleTabChange('lookbook')}
              onOpenVanityKit={() => handleTabChange('vanity')}
            />
          )}
          {activeTab === 'lookbook' && (
            <LookbookView
              selectedLookKey={selectedLookKey}
              onSelectLook={handleSelectPresetLook}
              selectedSkinToneId={selectedSkinToneId}
              onSelectSkinTone={setSelectedSkinToneId}
              activeCustomLook={activeCustomLook}
              onSelectCustomLook={setActiveCustomLook}
              analysis={analysis}
              onEnterStudio={navigateToStudio}
              onOpenVanityKit={() => handleTabChange('vanity')}
            />
          )}
          {activeTab === 'studio' && (
            <StudioView
              selectedLookKey={selectedLookKey}
              onSelectLook={setSelectedLookKey}
              selectedSkinToneId={selectedSkinToneId}
              onSelectSkinTone={setSelectedSkinToneId}
              analysis={analysis}
              onAnalysisComplete={setAnalysis}
              activeCustomLook={activeCustomLook}
              onSelectCustomLook={setActiveCustomLook}
              onOpenVanityKit={() => handleTabChange('vanity')}
            />
          )}
          {activeTab === 'vanity' && (
            <VanityKitView
              selectedLookKey={selectedLookKey}
              onSelectLook={handleSelectPresetLook}
              selectedSkinToneId={selectedSkinToneId}
              onSelectSkinTone={setSelectedSkinToneId}
              analysis={analysis}
              activeCustomLook={activeCustomLook}
              onClearCustomLook={() => setActiveCustomLook(null)}
              onLaunchStudio={() => navigateToStudio()}
            />
          )}
          {activeTab === 'about' && (
            <AboutView onLaunchStudio={() => navigateToStudio()} />
          )}
        </main>

        {/* Clean Beauty-House Footer (padded clear on mobile above bottom dock) */}
        <footer className="w-full border-t border-[#181517]/8 bg-white/60 backdrop-blur-md pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
          <div className="max-w-6xl mx-auto px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#665E61]">
            <p className="text-center sm:text-left">
              © 2026 LUMIÈRE.AI Beauty Studio <span aria-hidden="true">•</span> Camera frames are analyzed privately in real time and never stored.
            </p>
            <button
              type="button"
              onClick={() => navigateToStudio()}
              className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 font-semibold text-[#BE2E5B] hover:text-[#A4244C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Launch Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>

        {/* MOBILE FROSTED-GLASS BOTTOM APP DOCK (< 768px) */}
        <nav
          aria-label="Mobile Bottom Navigation"
          className="md:hidden fixed bottom-[calc(0.5rem+env(safe-area-inset-bottom))] inset-x-3 z-50 rounded-full bg-white/90 backdrop-blur-xl shadow-lg border border-black/5 px-1.5 py-1"
        >
          <div className="grid grid-cols-5 items-center">
            {(
              [
                { id: 'home', label: 'Home', Icon: Home },
                { id: 'studio', label: 'Studio', Icon: Camera },
                { id: 'lookbook', label: 'Lookbook', Icon: Grid },
                { id: 'vanity', label: 'Kit', Icon: ShoppingBag },
                { id: 'about', label: 'About', Icon: Info },
              ] as const
            ).map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-colors px-1 ${
                    isActive
                      ? 'text-[#BE2E5B] bg-[#F8EBEF]/80'
                      : 'text-[#665E61] hover:text-[#181517]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </MotionConfig>
  );
}
