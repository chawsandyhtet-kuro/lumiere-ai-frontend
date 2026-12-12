import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { ModelSkinToneId } from '../data/looks';

const LEFT_EYE_APERTURE = [
  133, 173, 157, 158, 159, 160, 161, 246, 33, 7, 163, 144, 145, 153, 154, 155,
];
const RIGHT_EYE_APERTURE = [
  362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382,
];
const LIPS_OUTER = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];
const LIPS_INNER = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

const recoloredCache = new Map<string, HTMLCanvasElement>();

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function traceLandmarkLoop(
  ctx: CanvasRenderingContext2D,
  lm: NormalizedLandmark[],
  indices: number[],
  w: number,
  h: number
) {
  if (indices.length < 3) return;
  ctx.beginPath();
  const p0 = lm[indices[0]];
  ctx.moveTo(p0.x * w, p0.y * h);
  for (let i = 1; i < indices.length; i++) {
    const p = lm[indices[i]];
    ctx.lineTo(p.x * w, p.y * h);
  }
  ctx.closePath();
}

/**
 * Recolors ONLY masked skin & neck pixels of the single frozen studio model portrait
 * using a per-pixel luminance-preserving warmth/depth curve — NO eyebrow polygon cutouts.
 * Dark hairs, brows, and lashes (L < 78) are preserved at 100% original values and
 * smoothly feathered across L = 78..115 so zero white/grey halos appear on any skin tone.
 */
export function getRecoloredModelCanvas(
  baseImage: HTMLImageElement,
  landmarks: NormalizedLandmark[],
  skinToneId: ModelSkinToneId
): HTMLCanvasElement | null {
  if (!baseImage.complete || baseImage.naturalWidth === 0 || landmarks.length < 468) {
    return null;
  }

  const cacheKey = `${baseImage.src}::v4_lum::${skinToneId}`;
  const existing = recoloredCache.get(cacheKey);
  if (existing) return existing;

  const w = baseImage.naturalWidth;
  const h = baseImage.naturalHeight;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(baseImage, 0, 0, w, h);

  if (skinToneId === 'light_medium_warm') {
    recoloredCache.set(cacheKey, out);
    return out;
  }

  // Feature mask: R channel = skin-recolor weight (eyebrows are NOT cut out by polygons)
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mctx) return out;

  mctx.fillStyle = 'rgb(255, 0, 0)';
  mctx.fillRect(0, 0, w, h);

  // Lips outer tint adapts moderately so natural lip tone harmonizes cleanly
  mctx.save();
  mctx.filter = 'blur(2px)';
  mctx.fillStyle = 'rgb(145, 0, 0)';
  traceLandmarkLoop(mctx, landmarks, LIPS_OUTER, w, h);
  mctx.fill();
  mctx.restore();

  // Exclude only sclera/eye apertures & inner mouth teeth (brows handled per-pixel by luminance)
  mctx.save();
  mctx.filter = 'blur(2px)';
  mctx.fillStyle = 'rgb(0, 0, 0)';
  mctx.strokeStyle = 'rgb(0, 0, 0)';
  mctx.lineJoin = 'round';
  mctx.lineCap = 'round';

  mctx.lineWidth = Math.max(4, w * 0.006);
  traceLandmarkLoop(mctx, landmarks, LEFT_EYE_APERTURE, w, h);
  mctx.fill();
  mctx.stroke();
  traceLandmarkLoop(mctx, landmarks, RIGHT_EYE_APERTURE, w, h);
  mctx.fill();
  mctx.stroke();

  mctx.lineWidth = 2.5;
  traceLandmarkLoop(mctx, landmarks, LIPS_INNER, w, h);
  mctx.fill();
  mctx.stroke();
  mctx.restore();

  const imgData = ctx.getImageData(0, 0, w, h);
  const maskData = mctx.getImageData(0, 0, w, h);
  const px = imgData.data;
  const mp = maskData.data;

  for (let i = 0; i < px.length; i += 4) {
    const featureAllow = mp[i] / 255;
    if (featureAllow <= 0.01) continue;

    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];

    // Perceived luminance (BT.601)
    const L = 0.299 * r + 0.587 * g + 0.114 * b;

    // Preserve dark hairs, eyebrows, eyelashes & pupils (L < 78) at 100% original pixel values,
    // and smoothly feather across L = 78..115 with zero polygon cutouts or pale rings.
    if (L < 78) continue;
    const lumFeather = clamp((L - 78) / 37, 0, 1);

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    const warmSpread = r - b;

    // Exclude neutral off-white studio backdrop & cool grey hair reflections
    if (L > 218 && chroma < 16) continue;
    const wallFade = L > 205 ? 1 - smoothstep(205, 238, L) * (1 - smoothstep(10, 26, chroma)) : 1;

    // Gentle warmth/chroma gate preserves skin directly between brow hairs without dulling shadows
    const skinChromaGate = smoothstep(4, 14, chroma) * smoothstep(3, 12, warmSpread);
    const weight = featureAllow * lumFeather * skinChromaGate * wallFade;

    if (weight <= 0.01) continue;

    let tr = r;
    let tg = g;
    let tb = b;

    if (skinToneId === 'fair_ivory') {
      // Warm rose-peach luminance curve: boost Red > Green > Blue (zero blue/grey cast)
      const nR = r / 255;
      const nG = g / 255;
      const nB = b / 255;
      const liftedR = Math.pow(nR, 0.72) * 255;
      const liftedG = Math.pow(nG, 0.78) * 255;
      const liftedB = Math.pow(nB, 0.85) * 255;
      tr = liftedR * 1.02 + 5;
      tg = liftedG * 0.98 + 2;
      tb = liftedB * 0.92;
    } else if (skinToneId === 'golden_olive') {
      const nR = r / 255;
      const nG = g / 255;
      const nB = b / 255;
      tr = Math.pow(nR, 1.19) * 255 * 1.01;
      tg = Math.pow(nG, 1.24) * 255 * 0.96;
      tb = Math.pow(nB, 1.44) * 255 * 0.85;
    } else if (skinToneId === 'rich_deep') {
      const nR = r / 255;
      const nG = g / 255;
      const nB = b / 255;
      const spec = smoothstep(0.68, 0.94, L / 255) * 18;
      tr = Math.pow(nR, 2.02) * 255 * 0.96 + spec * 0.9;
      tg = Math.pow(nG, 2.38) * 255 * 0.84 + spec * 0.68;
      tb = Math.pow(nB, 2.68) * 255 * 0.78 + spec * 0.52;
    }

    px[i] = clamp255(Math.round(r + (tr - r) * weight));
    px[i + 1] = clamp255(Math.round(g + (tg - g) * weight));
    px[i + 2] = clamp255(Math.round(b + (tb - b) * weight));
  }

  ctx.putImageData(imgData, 0, 0);
  recoloredCache.set(cacheKey, out);
  return out;
}
