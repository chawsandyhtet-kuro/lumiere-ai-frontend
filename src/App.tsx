import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AboutView } from './components/AboutView';
import { HomeView } from './components/HomeView';
import { StudioView } from './components/StudioView';
import { LookKey } from './data/looks';

type ActiveTab = 'home' | 'studio' | 'about';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedLookKey, setSelectedLookKey] = useState<LookKey>('clean_girl');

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
      {/* Minimal 3-Zone Top Bar: Bold Wordmark Left, 3 Centered Tabs, Pill CTA Right */}
      <header className="sticky top-0 z-40 w-full bg-[#FAF7F8]/92 backdrop-blur-md border-b border-[#1E1B1C]/8">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          {/* Left: High-Fashion Editorial Serif Wordmark + Metallic Sparkle + STUDIO Tag */}
          <button
            type="button"
            onClick={() => handleTabChange('home')}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 group"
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
            <span className="font-serif-editorial font-semibold text-xl sm:text-2xl tracking-tight text-[#1E1B1C]">
              Lumière
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#D16B8A] text-white text-[10px] font-semibold tracking-wider uppercase">
              STUDIO
            </span>
          </button>

          {/* Center: 3 Clean Tabs */}
          <nav aria-label="Primary Navigation" className="flex items-center gap-5 sm:gap-8">
            {(
              [
                ['home', 'Home'],
                ['studio', 'Studio'],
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
                  className={`relative py-1 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#1E1B1C]'
                      : 'text-[#665E61] hover:text-[#1E1B1C]'
                  }`}
                >
                  <span>{label}</span>
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#D16B8A] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Pill CTA Button */}
          <button
            type="button"
            onClick={() => navigateToStudio()}
            className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span>Launch Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'home' && (
          <HomeView
            selectedLookKey={selectedLookKey}
            onSelectLook={setSelectedLookKey}
            onEnterStudio={navigateToStudio}
          />
        )}
        {activeTab === 'studio' && (
          <StudioView
            selectedLookKey={selectedLookKey}
            onSelectLook={setSelectedLookKey}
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
