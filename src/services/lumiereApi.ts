import { getLookByKey, LookKey, MAKEUP_LOOKS } from '../data/looks';

export const LUMIERE_BACKEND_URL = 'https://lumiere-ai-backend.onrender.com';

export interface FaceAnalysisResponse {
  geometry?: {
    face_shape?: string;
    ratios?: {
      height_to_width?: number;
      jaw_to_cheek?: number;
      [key: string]: number | undefined;
    };
    dos?: string[];
    donts?: string[];
  };
  color_profile?: {
    undertone?: string;
    color_season?: string;
    detected_skin_hex?: string;
    lab?: {
      L?: number;
      a?: number;
      b?: number;
      l?: number;
    };
    l_star?: number;
    a_star?: number;
    b_star?: number;
    L?: number;
    a?: number;
    b?: number;
    recommended_palette?: {
      blush?: string;
      lip?: string;
      highlight?: string;
      contour?: string;
      [key: string]: string | undefined;
    };
  };
  makeup_recommendation?: {
    top_match?: {
      key?: string;
      look?: string;
      name?: string;
      reason?: string;
    };
    runner_up?: {
      key?: string;
      look?: string;
      name?: string;
    };
    reason?: string;
  };
}

/**
 * Maps a backend look key or display name safely to one of our 12 LookKeys.
 */
export function resolveLookKey(candidate?: string): LookKey {
  if (!candidate) return 'clean_girl';
  const normalized = candidate.toLowerCase().trim();
  const direct = MAKEUP_LOOKS.find((l) => l.key === normalized);
  if (direct) return direct.key;

  const byName = MAKEUP_LOOKS.find(
    (l) =>
      l.name.toLowerCase() === normalized ||
      l.shortName.toLowerCase() === normalized ||
      normalized.includes(l.key.replace('_', ' ')) ||
      normalized.includes(l.shortName.toLowerCase())
  );
  if (byName) return byName.key;

  if (normalized.includes('thai')) return 'thai_glam';
  if (normalized.includes('cherry')) return 'cherry_cola';
  if (normalized.includes('frost') && normalized.includes('y2k')) return 'y2k_frost';
  if (normalized.includes('first') || normalized.includes('icy')) return 'first_frost';
  if (normalized.includes('romantic') || normalized.includes('goth')) return 'dark_romantic';
  if (normalized.includes('igari')) return 'igari_blush';
  if (normalized.includes('fox') || normalized.includes('siren') || normalized.includes('dark')) {
    return 'siren';
  }
  if (normalized.includes('classic') || normalized.includes('ruby') || normalized.includes('velvet')) {
    return 'cherry_cola';
  }
  if (normalized.includes('strawberry') || normalized.includes('berry') || normalized.includes('sunlit')) {
    return 'strawberry';
  }
  if (normalized.includes('latte') || normalized.includes('espresso')) return 'latte';
  if (normalized.includes('soft')) return 'soft_glam';
  if (normalized.includes('douyin')) return 'douyin';
  return 'clean_girl';
}

export async function analyzeFaceWithBackend(fileBlob: Blob): Promise<FaceAnalysisResponse> {
  const formData = new FormData();
  formData.append('file', fileBlob, 'capture.jpg');

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 75000);

  try {
    const res = await fetch(`${LUMIERE_BACKEND_URL}/analyze-face`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = `Studio engine returned status ${res.status}. Please try again in a moment.`;
      try {
        const errJson = await res.json();
        if (typeof errJson?.detail === 'string' && !errJson.detail.trim().startsWith('{')) {
          detail = errJson.detail;
        }
      } catch {
        // ignore JSON parse error
      }
      throw new Error(detail);
    }

    const data = (await res.json()) as FaceAnalysisResponse;
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'The studio engine took longer than 75 seconds to wake up. Please tap Capture & Analyze again now that the server is warm.'
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function renderHdStudioLook(fileBlob: Blob, lookKey: LookKey): Promise<string> {
  const look = getLookByKey(lookKey);
  const backendKey = look.backendLookKey;
  const formData = new FormData();
  formData.append('file', fileBlob, 'photo.jpg');

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 75000);

  try {
    const res = await fetch(
      `${LUMIERE_BACKEND_URL}/apply-makeup?look=${encodeURIComponent(backendKey)}`,
      {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      let detail = `HD render returned status ${res.status}. Please try again in a moment.`;
      try {
        const errJson = await res.json();
        if (typeof errJson?.detail === 'string' && !errJson.detail.trim().startsWith('{')) {
          detail = errJson.detail;
        }
      } catch {
        // ignore
      }
      throw new Error(detail);
    }

    const blob = await res.blob();
    return URL.createObjectURL(blob);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'HD studio render timed out while waking the server. Please try again now that the studio engine is active.'
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export interface CustomAiLook {
  name: string;
  lipLinerHex: string;
  lipFillHex: string;
  lipFinish: 'glossy' | 'velvet';
  blushHex: string;
  blushPlacement: 'cheekbones' | 'under-eye-igari' | 'sun-kissed-nose';
  bronzerHex: string;
  shadowHex: string;
  lashStyle: 'wispy' | 'douyin-spikes' | 'siren-wing';
}

export interface StylistChatResponse {
  reply: string;
  recommendedLookKey: LookKey;
  recommendedLookName: string;
  placementTip: string;
  isCustomLook?: boolean;
  customLook?: CustomAiLook | null;
}

function sanitizeHexColor(candidate: unknown, fallback: string): string {
  const s = typeof candidate === 'string' ? candidate.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function normalizeCustomLook(raw: unknown): CustomAiLook | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Custom AI Editorial';
  const lipFinish: CustomAiLook['lipFinish'] = obj.lipFinish === 'velvet' ? 'velvet' : 'glossy';
  const blushPlacement: CustomAiLook['blushPlacement'] =
    obj.blushPlacement === 'under-eye-igari' || obj.blushPlacement === 'sun-kissed-nose'
      ? obj.blushPlacement
      : 'cheekbones';
  const lashStyle: CustomAiLook['lashStyle'] =
    obj.lashStyle === 'douyin-spikes' || obj.lashStyle === 'siren-wing' ? obj.lashStyle : 'wispy';

  return {
    name,
    lipLinerHex: sanitizeHexColor(obj.lipLinerHex, '#592A22'),
    lipFillHex: sanitizeHexColor(obj.lipFillHex, '#B86A5B'),
    lipFinish,
    blushHex: sanitizeHexColor(obj.blushHex, '#D67C6E'),
    blushPlacement,
    bronzerHex: sanitizeHexColor(obj.bronzerHex, '#8F5638'),
    shadowHex: sanitizeHexColor(obj.shadowHex, '#7A4F3E'),
    lashStyle,
  };
}

function buildClientLocalStylistFallback(
  message: string,
  scanContext: { faceShape?: string; undertone?: string; skinToneLabel?: string }
): StylistChatResponse {
  const q = message.toLowerCase();
  const faceNote = scanContext.faceShape ? ` for your ${scanContext.faceShape} proportions` : '';
  const toneNote = scanContext.undertone ? ` and ${scanContext.undertone} undertone` : '';
  const wantsMatte = /\b(matte|velvet|blur|blurred|suede|powder)\b/.test(q);
  const wantsGloss = /\b(gloss|glossy|jelly|glass|dewy|balm|oil|shiny|wet)\b/.test(q);
  const lipFinish: CustomAiLook['lipFinish'] = wantsMatte && !wantsGloss ? 'velvet' : 'glossy';

  if (/\b(burmese|myanmar|thanaka|yangon|mandalay)\b/.test(q)) {
    return {
      reply: `Warm golden-tan thanaka radiance pairs effortlessly${faceNote}${toneNote} with terracotta-rose blush, espresso tightline lashes, and a glossy brick-berry lip combo.`,
      recommendedLookKey: 'thai_glam',
      recommendedLookName: 'Burmese Thanaka Sunlit Glam',
      placementTip: 'Warm golden-tan bronze high on the cheekbones with brick-berry tint blurred into the center seam.',
      isCustomLook: true,
      customLook: {
        name: 'Burmese Thanaka Sunlit Glam',
        lipLinerHex: '#5E2421',
        lipFillHex: '#9C383B',
        lipFinish: wantsMatte ? 'velvet' : 'glossy',
        blushHex: '#C95D5B',
        blushPlacement: 'cheekbones',
        bronzerHex: '#A66A38',
        shadowHex: '#B87A42',
        lashStyle: 'wispy',
      },
    };
  }
  if (/\b(thai|bangkok|bkk|bridal)\b/.test(q)) {
    return {
      reply: `A lifted Thai editorial palette${faceNote}${toneNote} sculpts cheekbones with toasted terracotta warmth, wispy flare lashes, and sunset coral lips.`,
      recommendedLookKey: 'thai_glam',
      recommendedLookName: 'Bangkok Editorial Sunset',
      placementTip: 'Sweep terracotta bronzer upward toward the temples and press toasted coral gloss at the center.',
      isCustomLook: true,
      customLook: {
        name: 'Bangkok Editorial Sunset',
        lipLinerHex: '#63291F',
        lipFillHex: '#BE5B4F',
        lipFinish,
        blushHex: '#D46E5A',
        blushPlacement: 'cheekbones',
        bronzerHex: '#9B5B35',
        shadowHex: '#844F34',
        lashStyle: 'wispy',
      },
    };
  }
  if (/\b(douyin|manga|sugarplum|aegyo)\b/.test(q)) {
    return {
      reply: `A luminous Douyin finish${faceNote} lifts under-eye cheeks with watercolor petal blush, spiky manga clusters, and a bitten rose-berry jelly lip.`,
      recommendedLookKey: 'douyin',
      recommendedLookName: 'Douyin Petal Shimmer',
      placementTip: 'Keep blush concentrated under the orbital bone and deepen the inner lip center.',
      isCustomLook: true,
      customLook: {
        name: 'Douyin Petal Shimmer',
        lipLinerHex: '#6E273B',
        lipFillHex: '#C75873',
        lipFinish: 'glossy',
        blushHex: '#E06E8B',
        blushPlacement: 'under-eye-igari',
        bronzerHex: '#946251',
        shadowHex: '#C98A99',
        lashStyle: 'douyin-spikes',
      },
    };
  }
  if (/\b(90s|supermodel|mocha|espresso|brown)\b/.test(q)) {
    return {
      reply: `Channeling 90s runway glam${faceNote}${toneNote}, this palette pairs sculpted cocoa contour with a soft-blurred mocha lip combo.`,
      recommendedLookKey: 'latte',
      recommendedLookName: '90s Supermodel Mocha',
      placementTip: 'Blur espresso lip liner gently inward at the mouth corners for dimensional fullness.',
      isCustomLook: true,
      customLook: {
        name: '90s Supermodel Mocha',
        lipLinerHex: '#422019',
        lipFillHex: '#A06253',
        lipFinish: wantsGloss ? 'glossy' : 'velvet',
        blushHex: '#C27462',
        blushPlacement: 'cheekbones',
        bronzerHex: '#8A5236',
        shadowHex: '#684336',
        lashStyle: 'wispy',
      },
    };
  }
  if (/\b(cherry|cola|oxblood|wine|burgundy|bitten)\b/.test(q)) {
    return {
      reply: `A Cherry Cola glaze${faceNote}${toneNote} blends soft espresso liner into translucent oxblood-cherry pigment and wet glass gloss.`,
      recommendedLookKey: 'cherry_cola',
      recommendedLookName: 'Cherry Cola Vinyl',
      placementTip: 'Keep lashes tightlined cleanly so the stained cherry-berry lip leads the look.',
      isCustomLook: true,
      customLook: {
        name: 'Cherry Cola Vinyl',
        lipLinerHex: '#3D1519',
        lipFillHex: '#871F31',
        lipFinish,
        blushHex: '#C2515E',
        blushPlacement: 'cheekbones',
        bronzerHex: '#8E5338',
        shadowHex: '#6B3B3A',
        lashStyle: 'wispy',
      },
    };
  }
  if (/\b(siren|fox|cat|office|night|smoky|goth|dark|vampy)\b/.test(q)) {
    return {
      reply: `Sleek siren-wing lashes and smoky espresso outer shading elongate your eyes${faceNote}, balanced with cool taupe contour and deep plum-berry lips.`,
      recommendedLookKey: 'siren',
      recommendedLookName: 'Smoky Fox Siren',
      placementTip: 'Angle outer-corner shadow horizontally toward the temple for a lifted fox-eye silhouette.',
      isCustomLook: true,
      customLook: {
        name: 'Smoky Fox Siren',
        lipLinerHex: '#381520',
        lipFillHex: '#7A273B',
        lipFinish: wantsGloss ? 'glossy' : 'velvet',
        blushHex: '#B85C6E',
        blushPlacement: 'cheekbones',
        bronzerHex: '#7F5243',
        shadowHex: '#4D3639',
        lashStyle: 'siren-wing',
      },
    };
  }
  if (/\b(clean|minimal|natural|everyday|dewy|glass)\b/.test(q)) {
    return {
      reply: `An effortless everyday glass-skin glow${faceNote}${toneNote} with sheer peach-rose lip oil, sunlit bronzer, and whisper-soft wispy lashes.`,
      recommendedLookKey: 'clean_girl',
      recommendedLookName: 'Glass Skin Dewy Glow',
      placementTip: 'Keep cheek pigment high on the cheekbone and sheer out the center lip gloss.',
      isCustomLook: true,
      customLook: {
        name: 'Glass Skin Dewy Glow',
        lipLinerHex: '#7B4C43',
        lipFillHex: '#C98578',
        lipFinish: 'glossy',
        blushHex: '#DE8885',
        blushPlacement: 'cheekbones',
        bronzerHex: '#9C694B',
        shadowHex: '#A67C68',
        lashStyle: 'wispy',
      },
    };
  }
  if (/\b(latte|caramel|toffee|gold|golden|bronze|warm)\b/.test(q)) {
    return {
      reply: `Sunlit golden-bronze and caramel tones${faceNote}${toneNote} warm the eyelids, cheek apples, and toasted terracotta lips.`,
      recommendedLookKey: 'latte',
      recommendedLookName: 'Golden Honey Latte',
      placementTip: 'Sweep golden bronze softly over the upper cheekbones and center nose bridge.',
      isCustomLook: true,
      customLook: {
        name: 'Golden Honey Latte',
        lipLinerHex: '#592B1E',
        lipFillHex: '#B8694C',
        lipFinish,
        blushHex: '#D1765A',
        blushPlacement: 'sun-kissed-nose',
        bronzerHex: '#9B5D36',
        shadowHex: '#A16C3F',
        lashStyle: 'wispy',
      },
    };
  }
  if (/\b(berry|strawberry|igari|flush|peach|coral|rose|pink)\b/.test(q)) {
    const isBerry = /\b(berry|strawberry)\b/.test(q);
    return {
      reply: `A fresh watercolor berry-rose flush${faceNote}${toneNote} warms the upper cheeks and nose bridge with juicy ${lipFinish} lips.`,
      recommendedLookKey: q.includes('igari') ? 'igari_blush' : 'strawberry',
      recommendedLookName: isBerry ? 'Sunlit Berry Flush' : 'Soft Rosewater Flush',
      placementTip: 'Place blush slightly higher along the upper cheek pad and carry a whisper across the nose.',
      isCustomLook: true,
      customLook: {
        name: isBerry ? 'Sunlit Berry Flush' : 'Soft Rosewater Flush',
        lipLinerHex: isBerry ? '#682236' : '#733845',
        lipFillHex: isBerry ? '#BE4766' : '#D17386',
        lipFinish,
        blushHex: isBerry ? '#D45672' : '#E37C8E',
        blushPlacement: q.includes('igari') ? 'under-eye-igari' : 'sun-kissed-nose',
        bronzerHex: '#966248',
        shadowHex: '#AD6F7A',
        lashStyle: q.includes('igari') ? 'douyin-spikes' : 'wispy',
      },
    };
  }

  return {
    reply: `I curated a tailored editorial look${faceNote}${toneNote} featuring diffused rosewood blush, espresso tightline lashes, and a blended lip combo.`,
    recommendedLookKey: 'soft_glam',
    recommendedLookName: 'Bespoke Editorial Glow',
    placementTip: 'Sweep blush diagonally toward the temple and softly blur the center lip tint.',
    isCustomLook: true,
    customLook: {
      name: 'Bespoke Editorial Glow',
      lipLinerHex: '#592A22',
      lipFillHex: '#B6635E',
      lipFinish,
      blushHex: '#D87279',
      blushPlacement: 'cheekbones',
      bronzerHex: '#945B3B',
      shadowHex: '#7A4F3E',
      lashStyle: 'wispy',
    },
  };
}

export async function askLumiereStylist(payload: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  activeLook: LookKey;
  scanContext: {
    faceShape?: string;
    undertone?: string;
    colorSeason?: string;
    skinToneLabel?: string;
    detectedSkinHex?: string;
  };
}): Promise<StylistChatResponse> {
  try {
    const res = await fetch('/api/stylist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return buildClientLocalStylistFallback(payload.message, payload.scanContext);
    }

    const data = await res.json();
    if (!data || data.error) {
      return buildClientLocalStylistFallback(payload.message, payload.scanContext);
    }

    return {
      reply: data.reply || 'Here is a bespoke editorial pairing for your features.',
      recommendedLookKey: resolveLookKey(data.recommendedLookKey),
      recommendedLookName: data.recommendedLookName || getLookByKey(data.recommendedLookKey).name,
      placementTip: data.placementTip || '',
      isCustomLook: Boolean(data.isCustomLook),
      customLook: normalizeCustomLook(data.customLook),
    };
  } catch {
    return buildClientLocalStylistFallback(payload.message, payload.scanContext);
  }
}

export type RetailerName = 'Konvy' | 'Eveandboy' | 'Sephora Thailand';
export type BeautyStore = 'Any Store (Best Match)' | RetailerName;
export type BudgetTier = 'budget' | 'mid' | 'luxury';

export interface VanityStepItem {
  stepNumber: number;
  stepTitle: string;
  brandAndProduct: string;
  shade: string;
  estimatedThb: number;
  priceDisplay: string;
  placementTip: string;
  optionalShadeMatch?: string;
  searchQuery: string;
  recommendedStore?: RetailerName;
  isOwned?: boolean;
}

export interface VanityKitResponse {
  summary: string;
  ownedTip: string;
  totalEstimatedThb: number;
  steps: VanityStepItem[];
}

export async function fetchVanityKit(payload: {
  lookKey: LookKey;
  lookName: string;
  lookVibe: string;
  skinToneLabel: string;
  undertone: string;
  colorSeason: string;
  store: BeautyStore;
  budgetTier: BudgetTier;
  ownedProducts: string;
  customLookSummary?: string;
}): Promise<VanityKitResponse> {
  const res = await fetch('/api/vanity-kit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not generate Vanity Kit right now.');
  }
  return data as VanityKitResponse;
}

export async function swapVanityStep(payload: {
  stepNumber: number;
  stepTitle: string;
  currentBrandAndProduct: string;
  lookKey: LookKey;
  lookName: string;
  lookVibe: string;
  skinToneLabel: string;
  undertone: string;
  colorSeason: string;
  store: BeautyStore;
  budgetTier: BudgetTier;
  ownedProducts: string;
}): Promise<VanityStepItem> {
  const res = await fetch('/api/vanity-kit/swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not swap item right now.');
  }
  return data as VanityStepItem;
}

export function getStoreSearchUrl(store: BeautyStore, query: string): string {
  const q = encodeURIComponent(query.trim());
  if (store === 'Eveandboy') {
    return `https://www.eveandboy.com/search?q=${q}`;
  }
  if (store === 'Sephora Thailand') {
    return `https://www.sephora.co.th/search?q=${q}`;
  }
  return `https://www.konvy.com/list/?q=${q}`;
}
