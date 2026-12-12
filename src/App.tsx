import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AboutView } from './components/AboutView';
import { HomeView } from './components/HomeView';
import { StudioView } from './components/StudioView';
import { VanityKitView } from './components/VanityKitView';
import { LookKey, ModelSkinToneId } from './data/looks';
import { FaceAnalysisResponse } from './services/lumiereApi';

type ActiveTab = 'home' | 'studio' | 'vanity' | 'about';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedLookKey, setSelectedLookKey] = useState<LookKey>('clean_girl');
  const [selectedSkinToneId, setSelectedSkinToneId] = useState<ModelSkinToneId>('light_medium_warm');
  const [analysis, setAnalysis] = useState<FaceAnalysisResponse | null>(null);

  const navigateToStudio = (lookKey?: LookKey) => {
    if (lookKey) {
      setSelectedLookKey(lookKey);
    }
    setActiveTab('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F8] text-[#1E1B1C]">
      {/* Fixed 3-Zone h-16 Top Navbar — zero wrapping on mobile */}
      <header className="fixed top-0 left-0 right-0 z-40 h-16 w-full bg-[#FAF7F8]/92 backdrop-blur-md border-b border-[#1E1B1C]/8">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-full flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Refined Serif Wordmark + Dusty-Rose Sparkle */}
          <button
            type="button"
            onClick={() => handleTabChange('home')}
            className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 group"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110"
            >
              <defs>
                <linearGradient id="navRoseSparkle" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F5B8CB" />
                  <stop offset="45%" stopColor="#D16B8A" />
                  <stop offset="100%" stopColor="#9E3356" />
                </linearGradient>
              </defs>
              <path
                d="M12 1.5C12.9 7.8 16.2 11.1 22.5 12C16.2 12.9 12.9 16.2 12 22.5C11.1 16.2 7.8 12.9 1.5 12C7.8 11.1 11.1 7.8 12 1.5Z"
                fill="url(#navRoseSparkle)"
              />
            </svg>
            <span className="font-serif-editorial font-semibold text-lg sm:text-2xl tracking-tight text-[#1E1B1C]">
              Lumière
            </span>
          </button>

          {/* Center: 4-Tab Switcher (Compact single pill bar on mobile < 768px) */}
          <nav
            aria-label="Primary Navigation"
            className="inline-flex items-center gap-0.5 md:gap-2 p-1 rounded-full bg-white/90 md:bg-transparent border border-[#1E1B1C]/8 md:border-transparent"
          >
            {(
              [
                ['home', 'Home'],
                ['studio', 'Studio'],
                ['vanity', 'Vanity Kit'],
                ['about', 'About'],
              ] as const
            ).map(([id, label]) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative text-xs md:text-sm font-semibold px-2.5 py-1.5 md:px-3.5 md:py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#D16B8A] text-white md:bg-transparent md:text-[#1E1B1C]'
                      : 'text-[#665E61] hover:text-[#1E1B1C]'
                  }`}
                >
                  <span>{label}</span>
                  {isActive && (
                    <span className="hidden md:block absolute left-3 right-3 -bottom-0.5 h-0.5 bg-[#D16B8A] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Desktop-only Launch Studio CTA */}
          <button
            type="button"
            onClick={() => navigateToStudio()}
            className="hidden md:inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span>Launch Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content with clearance below h-16 navbar */}
      <main className={`flex-1 ${activeTab === 'home' ? 'pt-16' : 'pt-24 md:pt-28'}`}>
        {activeTab === 'home' && (
          <HomeView
            selectedLookKey={selectedLookKey}
            onSelectLook={setSelectedLookKey}
            selectedSkinToneId={selectedSkinToneId}
            onSelectSkinTone={setSelectedSkinToneId}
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
            onOpenVanityKit={() => handleTabChange('vanity')}
          />
        )}
        {activeTab === 'vanity' && (
          <VanityKitView
            selectedLookKey={selectedLookKey}
            onSelectLook={setSelectedLookKey}
            selectedSkinToneId={selectedSkinToneId}
            onSelectSkinTone={setSelectedSkinToneId}
            analysis={analysis}
            onLaunchStudio={() => navigateToStudio()}
          />
        )}
        {activeTab === 'about' && (
          <AboutView onLaunchStudio={() => navigateToStudio()} />
        )}
      </main>

      {/* Clean Beauty-House Footer */}
      <footer className="w-full border-t border-[#1E1B1C]/8 bg-[#FAF7F8]">
        <div className="max-w-6xl mx-auto px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#665E61]">
          <p className="text-center sm:text-left">
            © 2026 LUMIÈRE.AI Beauty Studio <span aria-hidden="true">•</span> Camera frames are analyzed privately in real time and never stored.
          </p>
          <button
            type="button"
            onClick={() => navigateToStudio()}
            className="inline-flex items-center gap-1.5 font-semibold text-[#D16B8A] hover:text-[#BC5877] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Launch Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
