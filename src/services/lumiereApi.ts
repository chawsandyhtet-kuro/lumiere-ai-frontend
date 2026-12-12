import { LookKey, MAKEUP_LOOKS } from '../data/looks';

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
 * Maps a backend look key or display name safely to one of our 7 LookKeys.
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

  if (normalized.includes('fox') || normalized.includes('siren') || normalized.includes('dark')) {
    return 'siren';
  }
  if (
    normalized.includes('velvet') ||
    normalized.includes('ruby') ||
    normalized.includes('noir') ||
    normalized.includes('classic') ||
    normalized.includes('coquette')
  ) {
    return 'classic_glam';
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
  const formData = new FormData();
  formData.append('file', fileBlob, 'photo.jpg');

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 75000);

  try {
    const res = await fetch(
      `${LUMIERE_BACKEND_URL}/apply-makeup?look=${encodeURIComponent(lookKey)}`,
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
