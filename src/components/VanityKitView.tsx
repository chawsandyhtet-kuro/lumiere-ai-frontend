import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import {
  getLookByKey,
  getSkinToneById,
  LookKey,
  MAKEUP_LOOKS,
  MODEL_SKIN_TONES,
  ModelSkinToneId,
} from '../data/looks';
import {
  BeautyStore,
  BudgetTier,
  FaceAnalysisResponse,
  fetchVanityKit,
  getStoreSearchUrl,
  RetailerName,
  swapVanityStep,
  VanityKitResponse,
  VanityStepItem,
} from '../services/lumiereApi';

interface VanityKitViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
  selectedSkinToneId: ModelSkinToneId;
  onSelectSkinTone: (id: ModelSkinToneId) => void;
  analysis: FaceAnalysisResponse | null;
  onLaunchStudio: () => void;
}

const OWNED_BAG_STORAGE_KEY = 'lumiere_owned_makeup_bag_v1';

const STORES: BeautyStore[] = [
  'Any Store (Best Match)',
  'Konvy',
  'Eveandboy',
  'Sephora Thailand',
];

const BUDGET_TIERS: Array<{ id: BudgetTier; label: string; range: string }> = [
  { id: 'budget', label: 'Drugstore / Budget', range: 'Under ฿1,500' },
  { id: 'mid', label: 'Mid-Range Studio', range: '฿1,500 – ฿3,500' },
  { id: 'luxury', label: 'Luxury Editorial', range: '฿3,500+' },
];

const UNDERTONE_OPTIONS = ['Warm', 'Cool', 'Neutral', 'Warm Olive'] as const;

export function VanityKitView({
  selectedLookKey,
  onSelectLook,
  selectedSkinToneId,
  onSelectSkinTone,
  analysis,
  onLaunchStudio,
}: VanityKitViewProps) {
  const skinTone = getSkinToneById(selectedSkinToneId);
  const detectedUndertone = analysis?.color_profile?.undertone;
  const detectedSeason = analysis?.color_profile?.color_season;

  const [store, setStore] = useState<BeautyStore>('Any Store (Best Match)');
  const [budgetTier, setBudgetTier] = useState<BudgetTier>('mid');
  const [undertone, setUndertone] = useState<string>(
    detectedUndertone || skinTone.defaultUndertone
  );
  const [ownedProducts, setOwnedProducts] = useState<string>(() => {
    try {
      return window.localStorage.getItem(OWNED_BAG_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [kit, setKit] = useState<VanityKitResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [swappingStep, setSwappingStep] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedList, setCopiedList] = useState(false);
  const [selectedBuySteps, setSelectedBuySteps] = useState<Record<number, boolean>>({});

  const activeLook = getLookByKey(selectedLookKey);

  useEffect(() => {
    if (detectedUndertone) {
      setUndertone(detectedUndertone);
    } else {
      setUndertone(skinTone.defaultUndertone);
    }
  }, [detectedUndertone, skinTone.defaultUndertone]);

  const generateKit = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await fetchVanityKit({
        lookKey: activeLook.key,
        lookName: activeLook.name,
        lookVibe: activeLook.vibe,
        skinToneLabel: skinTone.label,
        undertone,
        colorSeason: detectedSeason || skinTone.defaultSeason,
        store,
        budgetTier,
        ownedProducts,
      });
      setKit(result);
      const initialBuySelection: Record<number, boolean> = {};
      result.steps.forEach((s) => {
        const owned = Boolean(s.isOwned || s.estimatedThb === 0);
        initialBuySelection[s.stepNumber] = !owned;
      });
      setSelectedBuySteps(initialBuySelection);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to curate your 8-step kit right now.');
    } finally {
      setLoading(false);
    }
  }, [
    activeLook.key,
    activeLook.name,
    activeLook.vibe,
    skinTone.label,
    skinTone.defaultSeason,
    undertone,
    detectedSeason,
    store,
    budgetTier,
    ownedProducts,
  ]);

  useEffect(() => {
    try {
      window.localStorage.setItem(OWNED_BAG_STORAGE_KEY, ownedProducts);
    } catch {
      // ignore storage quota errors
    }
  }, [ownedProducts]);

  const handleSwapStep = async (step: VanityStepItem) => {
    if (swappingStep !== null || loading) return;
    setError(null);
    setSwappingStep(step.stepNumber);
    try {
      const replacement = await swapVanityStep({
        stepNumber: step.stepNumber,
        stepTitle: step.stepTitle,
        currentBrandAndProduct: step.brandAndProduct,
        lookKey: activeLook.key,
        lookName: activeLook.name,
        lookVibe: activeLook.vibe,
        skinToneLabel: skinTone.label,
        undertone,
        colorSeason: detectedSeason || skinTone.defaultSeason,
        store,
        budgetTier,
        ownedProducts,
      });
      setKit((prev) => {
        if (!prev) return prev;
        const nextSteps = prev.steps.map((s) =>
          s.stepNumber === step.stepNumber ? replacement : s
        );
        const nextTotal = nextSteps.reduce(
          (sum, s) => sum + (s.isOwned ? 0 : Number(s.estimatedThb) || 0),
          0
        );
        return {
          ...prev,
          steps: nextSteps,
          totalEstimatedThb: nextTotal,
        };
      });
      setSelectedBuySteps((prev) => ({
        ...prev,
        [step.stepNumber]: true,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to swap this step right now.');
    } finally {
      setSwappingStep(null);
    }
  };

  const toggleBuyStep = (stepNumber: number) => {
    setSelectedBuySteps((prev) => ({
      ...prev,
      [stepNumber]: !prev[stepNumber],
    }));
  };

  const basketTotalThb = kit
    ? kit.steps.reduce((sum, s) => {
        if (!selectedBuySteps[s.stepNumber]) return sum;
        if (s.isOwned || s.estimatedThb === 0) return sum;
        return sum + (Number(s.estimatedThb) || 0);
      }, 0)
    : 0;

  const basketSelectedCount = kit
    ? kit.steps.filter((s) => Boolean(selectedBuySteps[s.stepNumber]) && !s.isOwned && s.estimatedThb > 0).length
    : 0;

  const handleCopyShoppingList = async () => {
    if (!kit) return;
    const buySteps = kit.steps.filter(
      (s) => Boolean(selectedBuySteps[s.stepNumber]) && !s.isOwned && s.estimatedThb > 0
    );
    const ownedSteps = kit.steps.filter((s) => Boolean(s.isOwned || s.estimatedThb === 0));
    const lines = [
      `LUMIÈRE.AI Buy List — ${activeLook.name} (${store})`,
      `Complexion: ${skinTone.label} · ${undertone} Undertone`,
      '',
      ...(buySteps.length > 0
        ? buySteps.map((s) => {
            const stepStore: RetailerName =
              s.recommendedStore || (store === 'Any Store (Best Match)' ? 'Konvy' : store);
            return `${s.stepNumber}. ${s.stepTitle} [${stepStore}]: ${s.brandAndProduct} — Shade: ${s.shade} (${s.priceDisplay})`;
          })
        : ['No items currently checked in your buy list.']),
      ...(ownedSteps.length > 0
        ? [
            '',
            'Already in Your Bag (฿0):',
            ...ownedSteps.map((s) => `- ${s.stepTitle}: ${s.brandAndProduct}`),
          ]
        : []),
      '',
      `Estimated Basket Total (${buySteps.length} selected): ~฿${basketTotalThb.toLocaleString()} THB`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // ignore
    }
    setCopiedList(true);
    setTimeout(() => setCopiedList(false), 1800);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-2">
            8-Step Shoppable Routine · Thailand Retail &amp; THB Estimates
          </p>
          <h1 className="font-serif-editorial font-semibold text-3xl sm:text-5xl text-[#1E1B1C] tracking-tight leading-none">
            Curated Vanity Kit
          </h1>
        </div>

        <button
          type="button"
          onClick={onLaunchStudio}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#F8EBEF] border border-[#1E1B1C]/12 text-xs font-semibold text-[#1E1B1C] transition-colors self-start md:self-auto whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#D16B8A]" />
          <span>Preview Look in Live Studio</span>
        </button>
      </div>

      {/* Synced Controls Panel */}
      <section className="bg-white rounded-3xl p-5 sm:p-7 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)] mb-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
          {/* Look Picker */}
          <div>
            <label htmlFor="kit-look-select" className="block text-xs font-semibold text-[#1E1B1C] mb-2">
              Active Studio Look
            </label>
            <select
              id="kit-look-select"
              value={selectedLookKey}
              onChange={(e) => onSelectLook(e.target.value as LookKey)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F8] border border-[#1E1B1C]/12 text-xs font-semibold text-[#1E1B1C] focus:outline-none focus:border-[#D16B8A]"
            >
              {MAKEUP_LOOKS.map((l) => (
                <option key={l.key} value={l.key}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {/* Skin Tone Swatch Picker */}
          <div>
            <p className="text-xs font-semibold text-[#1E1B1C] mb-2">
              Skin Tone Depth: <span className="text-[#D16B8A]">{skinTone.label}</span>
            </p>
            <div className="flex items-center gap-2.5 pt-1">
              {MODEL_SKIN_TONES.map((tone) => {
                const isActive = tone.id === selectedSkinToneId;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => onSelectSkinTone(tone.id)}
                    title={tone.label}
                    aria-label={`Select ${tone.label}`}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      isActive
                        ? 'border-[#D16B8A] scale-110 ring-2 ring-[#D16B8A]/30'
                        : 'border-white shadow-xs hover:scale-105'
                    }`}
                    style={{ backgroundColor: tone.swatchHex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Undertone Override / Sync Badge */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="kit-undertone-select" className="text-xs font-semibold text-[#1E1B1C]">
                Undertone
              </label>
              {detectedUndertone && (
                <span className="text-[10px] font-semibold text-[#D16B8A] bg-[#F8EBEF] px-2 py-0.5 rounded-full">
                  Synced from Scan
                </span>
              )}
            </div>
            <select
              id="kit-undertone-select"
              value={undertone}
              onChange={(e) => setUndertone(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-[#FAF7F8] border border-[#1E1B1C]/12 text-xs font-semibold text-[#1E1B1C] focus:outline-none focus:border-[#D16B8A]"
            >
              {detectedUndertone && !UNDERTONE_OPTIONS.includes(detectedUndertone as (typeof UNDERTONE_OPTIONS)[number]) && (
                <option value={detectedUndertone}>{detectedUndertone}</option>
              )}
              {UNDERTONE_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Store Selector Pills + Budget Tier Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-5 border-t border-[#1E1B1C]/8">
          <div>
            <p className="text-xs font-semibold text-[#1E1B1C] mb-2.5">Select Retailer</p>
            <div className="flex flex-wrap gap-2">
              {STORES.map((s) => {
                const active = s === store;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStore(s)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#D16B8A] text-white shadow-xs'
                        : 'bg-[#FAF7F8] text-[#665E61] hover:bg-[#F8EBEF] hover:text-[#1E1B1C]'
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#1E1B1C] mb-2.5">Budget Tier (THB)</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {BUDGET_TIERS.map((tier) => {
                const active = tier.id === budgetTier;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setBudgetTier(tier.id)}
                    className={`px-3.5 py-2 rounded-2xl text-left transition-colors border ${
                      active
                        ? 'bg-[#F8EBEF] border-[#D16B8A] text-[#1E1B1C]'
                        : 'bg-[#FAF7F8] border-transparent text-[#665E61] hover:text-[#1E1B1C]'
                    }`}
                  >
                    <span className="block text-xs font-semibold">{tier.label}</span>
                    <span className="block font-mono-tabular text-[11px] text-[#D16B8A]">
                      {tier.range}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Optional Products I Already Own + Prominent Primary Generate CTA */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            generateKit();
          }}
          className="mt-5 pt-5 border-t border-[#1E1B1C]/8 space-y-5"
        >
          <div>
            <label htmlFor="owned-products" className="block text-xs font-semibold text-[#1E1B1C] mb-1.5">
              Products I Already Own{' '}
              <span className="font-normal text-[#665E61]">
                (Saved automatically — matching steps switch to ฿0 with tailored tips)
              </span>
            </label>
            <input
              id="owned-products"
              type="text"
              value={ownedProducts}
              onChange={(e) => setOwnedProducts(e.target.value)}
              placeholder="e.g. Dior Foundation, 4U2 blush, Rom&nd Juicy Tint..."
              className="w-full px-4 py-3 rounded-full bg-[#FAF7F8] border border-[#1E1B1C]/12 text-xs text-[#1E1B1C] placeholder:text-[#665E61]/65 focus:outline-none focus:border-[#D16B8A]"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#665E61]">
              {kit
                ? 'Adjust any setting above and regenerate whenever you want a fresh curation.'
                : 'Configure your look, skin tone, store, budget, and owned bag items, then generate your 8-step kit.'}
            </p>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors shadow-[0_10px_26px_rgba(209,107,138,0.24)] whitespace-nowrap shrink-0"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {loading
                  ? 'Curating 8-Step Kit...'
                  : kit
                  ? '✨ Update My 8-Step Vanity Kit'
                  : '✨ Generate My 8-Step Vanity Kit'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Error State */}
      {error && !loading && (
        <div className="mb-8 rounded-3xl bg-white p-6 border border-[#D16B8A]/40 text-xs text-[#1E1B1C] flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={generateKit}
            className="px-4 py-2 rounded-full bg-[#D16B8A] text-white font-semibold"
          >
            Retry Kit Generation
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div
              key={n}
              className="bg-white rounded-3xl p-6 border border-[#1E1B1C]/8 animate-pulse space-y-3"
            >
              <div className="h-4 w-24 bg-[#F8EBEF] rounded-full" />
              <div className="h-6 w-3/4 bg-[#FAF7F8] rounded-xl" />
              <div className="h-4 w-1/2 bg-[#FAF7F8] rounded-lg" />
              <div className="h-12 w-full bg-[#FAF7F8] rounded-xl" />
            </div>
          ))}
        </div>
      )}

      {/* POPULATED 8-STEP KIT */}
      {kit && !loading && (
        <>
          {/* Summary & Dynamic Basket Total THB Bar */}
          <div className="rounded-3xl bg-[#F8EBEF] p-6 sm:p-7 border border-[#D16B8A]/25 mb-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#D16B8A] mb-1">
                {activeLook.name} · {store} Edit
              </p>
              <p className="text-sm text-[#1E1B1C] leading-relaxed">{kit.summary}</p>
              {kit.ownedTip && (
                <p className="mt-2.5 text-xs text-[#665E61] bg-white/75 rounded-2xl px-4 py-2.5 border border-[#D16B8A]/15">
                  <strong className="text-[#1E1B1C]">From Your Bag:</strong> {kit.ownedTip}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
              <div className="md:text-right">
                <span className="block text-[11px] font-medium text-[#665E61]">
                  Estimated Basket Total ({basketSelectedCount} selected)
                </span>
                <span className="font-mono-tabular text-2xl sm:text-3xl font-bold text-[#1E1B1C]">
                  ~฿{basketTotalThb.toLocaleString()}
                </span>
                <span className="block text-[10px] text-[#665E61]">
                  {kit.steps.some((s) => s.isOwned || s.estimatedThb === 0)
                    ? 'Excludes ฿0 owned bag items & unchecked steps'
                    : 'Tick or untick items below to customize your buy list'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopyShoppingList}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {copiedList ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedList ? 'Copied Buy List' : 'Copy Shopping List'}</span>
              </button>
            </div>
          </div>

          {/* 8-Step Itemized Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {kit.steps.map((step) => {
              const isOwnedStep = Boolean(step.isOwned || step.estimatedThb === 0);
              const isIncludedInBuyList = Boolean(selectedBuySteps[step.stepNumber]);
              const stepStore: RetailerName =
                step.recommendedStore ||
                (store === 'Any Store (Best Match)' ? 'Konvy' : store);
              const storeUrl = getStoreSearchUrl(
                stepStore,
                step.searchQuery || step.brandAndProduct
              );
              const isSwappingThis = swappingStep === step.stepNumber;
              return (
                <article
                  key={step.stepNumber}
                  className={`rounded-3xl p-6 border shadow-[0_12px_34px_rgba(30,27,28,0.04)] flex flex-col justify-between transition-opacity ${
                    isOwnedStep
                      ? 'bg-[#FAFDFB] border-emerald-600/25'
                      : isIncludedInBuyList
                      ? 'bg-white border-[#1E1B1C]/8'
                      : 'bg-white/75 border-[#1E1B1C]/8 opacity-75'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-3 py-1 rounded-full bg-[#F8EBEF] text-[#BC5877] text-[11px] font-semibold">
                          Step 0{step.stepNumber}
                        </span>
                        {isOwnedStep ? (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-600/20 text-emerald-700 text-[10px] font-semibold">
                            Already in Your Bag • ฿0
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-[#FAF7F8] border border-[#1E1B1C]/8 text-[#1E1B1C] text-[10px] font-semibold">
                            {stepStore}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-[#1E1B1C] bg-[#FAF7F8] px-2.5 py-1 rounded-full shrink-0">
                        {isOwnedStep ? '฿0' : `${step.priceDisplay || `~฿${step.estimatedThb}`} · est.`}
                      </span>
                    </div>

                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#665E61] mb-1">
                      {step.stepTitle}
                    </p>
                    <h2 className="font-serif-editorial font-semibold text-xl text-[#1E1B1C] leading-snug mb-2">
                      {step.brandAndProduct}
                    </h2>

                    <p className="text-xs text-[#1E1B1C] mb-3">
                      <span className="text-[#665E61]">{isOwnedStep ? 'Status:' : 'Shade:'}</span>{' '}
                      <strong className={isOwnedStep ? 'text-emerald-700' : 'text-[#D16B8A]'}>
                        {isOwnedStep ? 'In Your Vanity Bag' : step.shade}
                      </strong>
                    </p>

                    <p className="text-xs text-[#665E61] leading-relaxed mb-3">
                      {step.placementTip}
                    </p>

                    {isOwnedStep && step.optionalShadeMatch && (
                      <p className="text-[11px] text-[#665E61] bg-white rounded-xl px-3 py-2 border border-emerald-600/15 mb-4">
                        <strong className="text-[#1E1B1C]">Optional Shade-Match Pick:</strong>{' '}
                        {step.optionalShadeMatch.replace(/^Optional Shade-Match Pick:\s*/i, '')}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 space-y-3">
                    {!isOwnedStep && (
                      <label className="flex items-center gap-2 text-xs font-medium text-[#1E1B1C] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isIncludedInBuyList}
                          onChange={() => toggleBuyStep(step.stepNumber)}
                          className="w-4 h-4 rounded accent-[#D16B8A] cursor-pointer"
                        />
                        <span>Include in Buy List</span>
                      </label>
                    )}

                    <div className="flex items-center gap-2">
                      {isOwnedStep ? (
                        <span className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-600/15 text-xs font-semibold whitespace-nowrap">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Using Your Own Item</span>
                        </span>
                      ) : (
                        <a
                          href={storeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FAF7F8] hover:bg-[#1E1B1C] text-[#1E1B1C] hover:text-white border border-[#1E1B1C]/10 text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Search on {stepStore}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSwapStep(step)}
                        disabled={swappingStep !== null || loading}
                        title="Swap this item for another pick"
                        className="inline-flex items-center gap-1 px-3 py-2.5 rounded-full bg-white hover:bg-[#F8EBEF] border border-[#1E1B1C]/10 text-[11px] font-semibold text-[#665E61] hover:text-[#BC5877] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className={`w-3 h-3 ${isSwappingThis ? 'animate-spin text-[#D16B8A]' : ''}`} />
                        <span>{isSwappingThis ? 'Swapping' : 'Swap Item'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
