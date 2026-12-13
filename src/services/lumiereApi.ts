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
      let detail = `Studio engine returned status ${res.status}.`;
      try {
        const errJson = await res.json();
        if (errJson?.detail) {
          detail = typeof errJson.detail === 'string' ? errJson.detail : JSON.stringify(errJson.detail);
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
      let detail = `HD render returned status ${res.status}.`;
      try {
        const errJson = await res.json();
        if (errJson?.detail) {
          detail = typeof errJson.detail === 'string' ? errJson.detail : JSON.stringify(errJson.detail);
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
  const res = await fetch('/api/stylist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not reach LUMIÈRE Stylist.');
  }
  return {
    reply: data.reply,
    recommendedLookKey: resolveLookKey(data.recommendedLookKey),
    recommendedLookName: data.recommendedLookName || getLookByKey(data.recommendedLookKey).name,
    placementTip: data.placementTip || '',
    isCustomLook: Boolean(data.isCustomLook),
    customLook: normalizeCustomLook(data.customLook),
  };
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
