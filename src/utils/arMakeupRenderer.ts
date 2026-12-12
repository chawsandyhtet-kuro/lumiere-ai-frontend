import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  getCalibratedToneProfile,
  getLookByKey,
  getSkinToneById,
  LookKey,
  MakeupLook,
  ModelSkinToneId,
  SkinCalibrationTier,
} from '../data/looks';
import type { CustomAiLook } from '../services/lumiereApi';

const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const LIPS_OUTER = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];
const LIPS_INNER = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

// Upper lash line landmarks (inner -> outer)
const LEFT_EYE_UPPER = [133, 173, 157, 158, 159, 160, 161, 246, 33];
const RIGHT_EYE_UPPER = [362, 398, 384, 385, 386, 387, 388, 466, 263];

const LEFT_EYE_LOWER = [133, 155, 154, 153, 145, 144, 163, 7, 33];
const RIGHT_EYE_LOWER = [362, 382, 381, 380, 374, 373, 390, 249, 263];

const LEFT_EYE_APERTURE = [
  133, 173, 157, 158, 159, 160, 161, 246, 33, 7, 163, 144, 145, 153, 154, 155,
];
const RIGHT_EYE_APERTURE = [
  362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382,
];

const LEFT_SOCKET_ZONE = [
  133, 173, 157, 158, 159, 160, 161, 246, 33, 130, 226, 247, 30, 29, 27, 28, 56, 190,
];
const RIGHT_SOCKET_ZONE = [
  362, 398, 384, 385, 386, 387, 388, 466, 263, 359, 446, 467, 260, 259, 257, 258, 286, 414,
];

const LEFT_BROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_BROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

const FRECKLE_SEEDS: ReadonlyArray<[number, number, number]> = [
  [-0.04, -0.025, 0.24],
  [0.025, -0.01, 0.18],
  [-0.015, 0.02, 0.25],
  [0.055, 0.015, 0.19],
  [-0.07, 0.01, 0.21],
  [0.01, 0.045, 0.16],
  [-0.05, 0.05, 0.22],
  [0.075, -0.02, 0.2],
];

interface Point {
  x: number;
  y: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pt(lm: NormalizedLandmark[], idx: number, w: number, h: number): Point {
  const p = lm[idx];
  return { x: p.x * w, y: p.y * h };
}

function traceSmoothLoop(ctx: CanvasRenderingContext2D, points: Point[], closeSubpath = true) {
  if (points.length < 3) return;
  const firstMidX = (points[0].x + points[points.length - 1].x) / 2;
  const firstMidY = (points[0].y + points[points.length - 1].y) / 2;
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < points.length; i++) {
    const next = points[(i + 1) % points.length];
    const midX = (points[i].x + next.x) / 2;
    const midY = (points[i].y + next.y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  if (closeSubpath) ctx.closePath();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}

/**
 * 5-stop Gaussian-like radial gradient stamp — guaranteed 0% alpha at outer radius so
 * blush, bronzer, and highlight melt invisibly into skin texture with zero harsh streaks.
 */
function fillSoftRadialEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  hexColor: string,
  centerAlpha: number,
  falloffPower: 'wide' | 'medium' | 'tight' = 'wide'
) {
  if (rx <= 0.5 || ry <= 0.5 || centerAlpha <= 0.004) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  grad.addColorStop(0, hexToRgba(hexColor, centerAlpha));
  if (falloffPower === 'wide') {
    grad.addColorStop(0.25, hexToRgba(hexColor, centerAlpha * 0.78));
    grad.addColorStop(0.5, hexToRgba(hexColor, centerAlpha * 0.45));
    grad.addColorStop(0.76, hexToRgba(hexColor, centerAlpha * 0.14));
  } else if (falloffPower === 'medium') {
    grad.addColorStop(0.35, hexToRgba(hexColor, centerAlpha * 0.68));
    grad.addColorStop(0.66, hexToRgba(hexColor, centerAlpha * 0.24));
  } else {
    grad.addColorStop(0.45, hexToRgba(hexColor, centerAlpha * 0.45));
  }
  grad.addColorStop(1, hexToRgba(hexColor, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSoftRibbon(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  radiusX: number,
  radiusY: number,
  hexColor: string,
  alpha: number,
  falloff: 'wide' | 'medium' | 'tight' = 'wide'
) {
  if (points.length < 2 || alpha <= 0.004) return;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const next = points[Math.min(points.length - 1, i + 1)];
    const prev = points[Math.max(0, i - 1)];
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    fillSoftRadialEllipse(ctx, p.x, p.y, radiusX, radiusY, angle, hexColor, alpha * 0.46, falloff);
    if (i < points.length - 1) {
      fillSoftRadialEllipse(
        ctx,
        (p.x + next.x) * 0.5,
        (p.y + next.y) * 0.5,
        radiusX,
        radiusY,
        angle,
        hexColor,
        alpha * 0.4,
        falloff
      );
    }
  }
}

function drawTaperedHairline(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  startW: number,
  endW: number,
  color: string
) {
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const segments = points.length - 1;
  for (let i = 0; i < segments; i++) {
    const t = i / Math.max(1, segments - 1);
    ctx.lineWidth = startW + (endW - startW) * t;
    ctx.beginPath();
    ctx.moveTo(points[i].x, points[i].y);
    ctx.lineTo(points[i + 1].x, points[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawClusterLashes(
  ctx: CanvasRenderingContext2D,
  upperPts: Point[],
  lowerPts: Point[],
  side: 'left' | 'right',
  eyeWidth: number,
  lashStyle: MakeupLook['render']['lashStyle'],
  lashIntensity: number,
  sideVisScale: number,
  alphaFade: number
) {
  if (upperPts.length < 5 || alphaFade <= 0.02 || lashIntensity <= 0.05) return;

  const isLeft = side === 'left';
  const outDirX = isLeft ? -1 : 1;

  ctx.save();
  const baseStroke = clamp(eyeWidth * 0.028, 0.65, 1.85);
  const lashColor = hexToRgba('#141113', clamp(0.88 * lashIntensity * alphaFade, 0.1, 0.94));
  const softColor = hexToRgba('#1E181A', clamp(0.55 * lashIntensity * alphaFade, 0.08, 0.72));

  const clusterSpecs: Array<{
    t: number;
    lenMul: number;
    spreadDeg: number;
    convergeSpikes: boolean;
    fibers: number;
  }> =
    lashStyle === 'spiky_manga' || lashStyle === 'spiky_dual'
      ? [
          { t: 0.22, lenMul: 0.21, spreadDeg: 10, convergeSpikes: true, fibers: 3 },
          { t: 0.38, lenMul: 0.27, spreadDeg: 9, convergeSpikes: true, fibers: 3 },
          { t: 0.54, lenMul: 0.33, spreadDeg: 8, convergeSpikes: true, fibers: 3 },
          { t: 0.7, lenMul: 0.36, spreadDeg: 8, convergeSpikes: true, fibers: 3 },
          { t: 0.85, lenMul: 0.38, spreadDeg: 9, convergeSpikes: true, fibers: 3 },
          { t: 0.96, lenMul: 0.34, spreadDeg: 10, convergeSpikes: true, fibers: 3 },
        ]
      : lashStyle === 'wispy_cat' || lashStyle === 'full_dark'
      ? [
          { t: 0.18, lenMul: 0.14, spreadDeg: 16, convergeSpikes: false, fibers: 3 },
          { t: 0.32, lenMul: 0.19, spreadDeg: 18, convergeSpikes: false, fibers: 3 },
          { t: 0.46, lenMul: 0.24, spreadDeg: 19, convergeSpikes: false, fibers: 4 },
          { t: 0.6, lenMul: 0.3, spreadDeg: 20, convergeSpikes: false, fibers: 4 },
          { t: 0.74, lenMul: 0.36, spreadDeg: 22, convergeSpikes: false, fibers: 4 },
          { t: 0.87, lenMul: 0.42, spreadDeg: 23, convergeSpikes: false, fibers: 4 },
          { t: 0.96, lenMul: 0.45, spreadDeg: 22, convergeSpikes: false, fibers: 3 },
        ]
      : lashStyle === 'wispy_glam'
      ? [
          { t: 0.3, lenMul: 0.16, spreadDeg: 16, convergeSpikes: false, fibers: 3 },
          { t: 0.48, lenMul: 0.21, spreadDeg: 18, convergeSpikes: false, fibers: 3 },
          { t: 0.66, lenMul: 0.27, spreadDeg: 20, convergeSpikes: false, fibers: 3 },
          { t: 0.82, lenMul: 0.32, spreadDeg: 21, convergeSpikes: false, fibers: 4 },
          { t: 0.94, lenMul: 0.34, spreadDeg: 20, convergeSpikes: false, fibers: 3 },
        ]
      : [
          { t: 0.56, lenMul: 0.17, spreadDeg: 16, convergeSpikes: false, fibers: 2 },
          { t: 0.72, lenMul: 0.23, spreadDeg: 18, convergeSpikes: false, fibers: 3 },
          { t: 0.86, lenMul: 0.27, spreadDeg: 20, convergeSpikes: false, fibers: 3 },
          { t: 0.95, lenMul: 0.26, spreadDeg: 19, convergeSpikes: false, fibers: 2 },
        ];

  const samplePoint = (pts: Point[], t: number): Point => {
    const fIdx = clamp(t, 0, 1) * (pts.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const frac = fIdx - i0;
    const p0 = pts[i0];
    const p1 = pts[i1];
    return { x: p0.x + (p1.x - p0.x) * frac, y: p0.y + (p1.y - p0.y) * frac };
  };

  ctx.lineCap = 'round';

  for (const spec of clusterSpecs) {
    const p = samplePoint(upperPts, spec.t);
    const flareBias = 0.22 + spec.t * 0.88;
    const baseAngle = Math.atan2(-1.0, outDirX * flareBias * 0.95);
    const len = eyeWidth * spec.lenMul * (0.75 + 0.25 * lashIntensity) * clamp(sideVisScale, 0.45, 1.1);

    if (spec.convergeSpikes) {
      const tipX = p.x + Math.cos(baseAngle) * len;
      const tipY = p.y + Math.sin(baseAngle) * len;
      const spreadPx = Math.max(1.2, eyeWidth * 0.045 * sideVisScale);

      ctx.strokeStyle = lashColor;
      ctx.lineWidth = baseStroke * 0.92;
      for (let f = -1; f <= 1; f++) {
        const rootX = p.x + f * spreadPx * 0.55;
        const rootY = p.y + Math.abs(f) * 0.5;
        const ctrlX = (rootX + tipX) * 0.5 + outDirX * len * 0.1;
        const ctrlY = (rootY + tipY) * 0.5 - len * 0.08;
        ctx.beginPath();
        ctx.moveTo(rootX, rootY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
        ctx.stroke();
      }
    } else {
      const radSpread = (spec.spreadDeg * Math.PI) / 180;
      for (let f = 0; f < spec.fibers; f++) {
        const offsetNorm = spec.fibers === 1 ? 0 : (f / (spec.fibers - 1) - 0.5) * 2;
        const angle = baseAngle + offsetNorm * radSpread * 0.55;
        const fiberLen = len * (1 - Math.abs(offsetNorm) * 0.18);
        const rootX = p.x + offsetNorm * eyeWidth * 0.025 * sideVisScale;
        const rootY = p.y;
        const tipX = rootX + Math.cos(angle) * fiberLen;
        const tipY = rootY + Math.sin(angle) * fiberLen;
        const ctrlX = (rootX + tipX) * 0.5 + outDirX * fiberLen * 0.12;
        const ctrlY = (rootY + tipY) * 0.5 - fiberLen * 0.1;

        ctx.strokeStyle = f % 2 === 0 ? lashColor : softColor;
        ctx.lineWidth = baseStroke * (f === Math.floor(spec.fibers / 2) ? 0.95 : 0.72);
        ctx.beginPath();
        ctx.moveTo(rootX, rootY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
        ctx.stroke();
      }
    }
  }

  if (lashStyle === 'spiky_dual' || lashStyle === 'spiky_manga') {
    const lowerTs = lashStyle === 'spiky_dual' ? [0.42, 0.58, 0.74, 0.88] : [0.55, 0.72, 0.88];
    const lowerLenBase = eyeWidth * (lashStyle === 'spiky_dual' ? 0.14 : 0.1) * sideVisScale;
    ctx.strokeStyle = softColor;
    ctx.lineWidth = Math.max(0.55, baseStroke * 0.65);

    for (const lt of lowerTs) {
      const p = samplePoint(lowerPts, lt);
      const angle = Math.atan2(1, outDirX * (0.3 + lt * 0.5));
      const tipX = p.x + Math.cos(angle) * lowerLenBase;
      const tipY = p.y + Math.sin(angle) * lowerLenBase;
      ctx.beginPath();
      ctx.moveTo(p.x - 0.8, p.y);
      ctx.lineTo(tipX, tipY);
      ctx.moveTo(p.x + 0.8, p.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export interface RenderMakeupOptions {
  skinToneId?: ModelSkinToneId;
  toneTier?: SkinCalibrationTier;
  splitPercent?: number;
  customLook?: CustomAiLook | null;
}

/**
 * Editorial 478-landmark makeup renderer with skin-tone-calibrated color profiles
 * and 3-layer trending 2-tone lip combos (feathered outer liner + glossy jelly tint + wet gloss sheen).
 */
export function renderMakeupOnCanvas(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  lookOrKey: MakeupLook | LookKey,
  intensityPercent = 85,
  width = ctx.canvas.width,
  height = ctx.canvas.height,
  splitOrOptions?: number | RenderMakeupOptions
) {
  if (!landmarks || landmarks.length < 468) return;

  const opts: RenderMakeupOptions =
    typeof splitOrOptions === 'number' ? { splitPercent: splitOrOptions } : splitOrOptions || {};

  const look = typeof lookOrKey === 'string' ? getLookByKey(lookOrKey) : lookOrKey;
  const tier: SkinCalibrationTier =
    opts.toneTier || (opts.skinToneId ? getSkinToneById(opts.skinToneId).tier : 'medium');
  const baseTp = getCalibratedToneProfile(look, tier);
  const baseR = look.render;

  const custom = opts.customLook;
  const tp = custom
    ? {
        ...baseTp,
        blushColor: custom.blushHex || baseTp.blushColor,
        bronzerColor: custom.bronzerHex || baseTp.bronzerColor,
        eyeshadowLidColor: custom.shadowHex || baseTp.eyeshadowLidColor,
        eyeshadowCreaseColor: custom.shadowHex || baseTp.eyeshadowCreaseColor,
        lipLinerColor: custom.lipLinerHex || baseTp.lipLinerColor,
        lipColor: custom.lipFillHex || baseTp.lipColor,
        lipGlossTint: '#FFF6F0',
      }
    : baseTp;

  const r = custom
    ? {
        ...baseR,
        blushStyle:
          custom.blushPlacement === 'under-eye-igari'
            ? ('high_igari' as const)
            : custom.blushPlacement === 'sun-kissed-nose'
            ? ('sun_flushed' as const)
            : ('lifted_cheek' as const),
        lashStyle:
          custom.lashStyle === 'douyin-spikes'
            ? ('spiky_manga' as const)
            : custom.lashStyle === 'siren-wing'
            ? ('wispy_cat' as const)
            : ('wispy_glam' as const),
        linerStyle:
          custom.lashStyle === 'siren-wing'
            ? ('siren_fox' as const)
            : custom.lashStyle === 'douyin-spikes'
            ? ('puppy' as const)
            : ('winged_brown_black' as const),
        lipStyle: custom.lipFinish === 'velvet' ? ('vampy_velvet' as const) : ('satin' as const),
        lipGloss: custom.lipFinish === 'velvet' ? 0.12 : 0.94,
        lipVelvetRichness: custom.lipFinish === 'velvet' ? 0.34 : 0.05,
      }
    : baseR;

  const intensity = clamp(intensityPercent / 100, 0.2, 1.0);

  const leftOuter = pt(landmarks, 33, width, height);
  const leftInner = pt(landmarks, 133, width, height);
  const rightOuter = pt(landmarks, 263, width, height);
  const rightInner = pt(landmarks, 362, width, height);

  const faceSpan = Math.hypot(rightOuter.x - leftOuter.x, rightOuter.y - leftOuter.y);
  if (faceSpan < 20) return;

  const leftEyeWidth = Math.max(8, Math.hypot(leftInner.x - leftOuter.x, leftInner.y - leftOuter.y));
  const rightEyeWidth = Math.max(8, Math.hypot(rightOuter.x - rightInner.x, rightOuter.y - rightInner.y));

  // 3D Head-Turn (Yaw) Scaling & Visibility Fade
  const lCheekEdge = pt(landmarks, 234, width, height);
  const rCheekEdge = pt(landmarks, 454, width, height);
  const noseTip = pt(landmarks, 4, width, height);
  const cheekSpan = rCheekEdge.x - lCheekEdge.x;

  let leftScale = 1;
  let rightScale = 1;
  let leftAlphaFade = 1;
  let rightAlphaFade = 1;

  if (Math.abs(cheekSpan) > 12) {
    const yawRatio = (noseTip.x - lCheekEdge.x) / cheekSpan;
    leftScale = clamp(yawRatio / 0.5, 0.12, 1.15);
    rightScale = clamp((1 - yawRatio) / 0.5, 0.12, 1.15);
    leftAlphaFade = yawRatio < 0.24 ? clamp((yawRatio - 0.08) / 0.16, 0, 1) : 1;
    rightAlphaFade = yawRatio > 0.76 ? clamp((0.92 - yawRatio) / 0.16, 0, 1) : 1;
  }

  ctx.save();

  if (typeof opts.splitPercent === 'number' && opts.splitPercent > 0 && opts.splitPercent < 100) {
    const splitX = (opts.splitPercent / 100) * width;
    ctx.beginPath();
    ctx.rect(splitX, 0, width - splitX, height);
    ctx.clip();
  }

  // STRICT FACE-OVAL CLIPPING FOR SKIN LAYERS
  ctx.save();
  ctx.beginPath();
  traceSmoothLoop(ctx, FACE_OVAL.map((i) => pt(landmarks, i, width, height)));
  ctx.clip();

  // =========================================================================
  // 1. DIFFUSED BRONZER & CONTOUR (Wide 0%-edge radial gradients)
  // =========================================================================
  if (tp.bronzerOpacity > 0) {
    const bAlpha = clamp(tp.bronzerOpacity * intensity, 0, 0.52);
    for (const op of ['soft-light', 'multiply'] as const) {
      ctx.save();
      ctx.globalCompositeOperation = op;
      const opFactor = op === 'soft-light' ? 0.85 : 0.4;

      if (leftAlphaFade > 0.02) {
        const lTemple = pt(landmarks, 71, width, height);
        const lCheek = pt(landmarks, 116, width, height);
        fillSoftRadialEllipse(
          ctx,
          lTemple.x - faceSpan * 0.03,
          lTemple.y - faceSpan * 0.13,
          faceSpan * 0.25 * leftScale,
          faceSpan * 0.16,
          0.35,
          tp.bronzerColor,
          bAlpha * opFactor * leftAlphaFade
        );
        fillSoftRadialEllipse(
          ctx,
          lCheek.x - faceSpan * 0.05 * leftScale,
          lCheek.y + faceSpan * 0.04,
          faceSpan * 0.25 * leftScale,
          faceSpan * 0.14,
          -0.42,
          tp.bronzerColor,
          bAlpha * opFactor * leftAlphaFade
        );
      }

      if (rightAlphaFade > 0.02) {
        const rTemple = pt(landmarks, 301, width, height);
        const rCheek = pt(landmarks, 345, width, height);
        fillSoftRadialEllipse(
          ctx,
          rTemple.x + faceSpan * 0.03,
          rTemple.y - faceSpan * 0.13,
          faceSpan * 0.25 * rightScale,
          faceSpan * 0.16,
          -0.35,
          tp.bronzerColor,
          bAlpha * opFactor * rightAlphaFade
        );
        fillSoftRadialEllipse(
          ctx,
          rCheek.x + faceSpan * 0.05 * rightScale,
          rCheek.y + faceSpan * 0.04,
          faceSpan * 0.25 * rightScale,
          faceSpan * 0.14,
          0.42,
          tp.bronzerColor,
          bAlpha * opFactor * rightAlphaFade
        );
      }

      const noseMid = pt(landmarks, 195, width, height);
      fillSoftRadialEllipse(
        ctx,
        noseMid.x,
        noseMid.y,
        faceSpan * 0.12,
        faceSpan * 0.06,
        0,
        tp.bronzerColor,
        bAlpha * opFactor * 0.5
      );
      ctx.restore();
    }
  }

  if (tp.contourOpacity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const cAlpha = clamp(tp.contourOpacity * intensity, 0, 0.5);
    const jawAlpha = cAlpha * r.contourJawRatio;
    const noseAlpha = cAlpha * r.contourNoseRatio;

    if (leftAlphaFade > 0.02) {
      const lTragus = pt(landmarks, 234, width, height);
      const lMid = pt(landmarks, 205, width, height);
      const lLow = pt(landmarks, 187, width, height);
      drawSoftRibbon(
        ctx,
        [
          { x: lTragus.x + faceSpan * 0.02 * leftScale, y: lTragus.y + faceSpan * 0.02 },
          { x: (lTragus.x + lMid.x) * 0.5, y: (lTragus.y + lMid.y) * 0.5 + faceSpan * 0.04 },
          { x: lLow.x, y: lLow.y + faceSpan * 0.02 },
        ],
        faceSpan * 0.13 * leftScale,
        faceSpan * 0.08,
        tp.contourColor,
        cAlpha * leftAlphaFade
      );
      if (jawAlpha > 0.02) {
        drawSoftRibbon(
          ctx,
          [
            pt(landmarks, 132, width, height),
            pt(landmarks, 172, width, height),
            pt(landmarks, 136, width, height),
            pt(landmarks, 150, width, height),
          ],
          faceSpan * 0.11 * leftScale,
          faceSpan * 0.07,
          tp.contourColor,
          jawAlpha * leftAlphaFade
        );
      }
    }

    if (rightAlphaFade > 0.02) {
      const rTragus = pt(landmarks, 454, width, height);
      const rMid = pt(landmarks, 425, width, height);
      const rLow = pt(landmarks, 411, width, height);
      drawSoftRibbon(
        ctx,
        [
          { x: rTragus.x - faceSpan * 0.02 * rightScale, y: rTragus.y + faceSpan * 0.02 },
          { x: (rTragus.x + rMid.x) * 0.5, y: (rTragus.y + rMid.y) * 0.5 + faceSpan * 0.04 },
          { x: rLow.x, y: rLow.y + faceSpan * 0.02 },
        ],
        faceSpan * 0.13 * rightScale,
        faceSpan * 0.08,
        tp.contourColor,
        cAlpha * rightAlphaFade
      );
      if (jawAlpha > 0.02) {
        drawSoftRibbon(
          ctx,
          [
            pt(landmarks, 361, width, height),
            pt(landmarks, 397, width, height),
            pt(landmarks, 365, width, height),
            pt(landmarks, 379, width, height),
          ],
          faceSpan * 0.11 * rightScale,
          faceSpan * 0.07,
          tp.contourColor,
          jawAlpha * rightAlphaFade
        );
      }
    }

    if (noseAlpha > 0.02) {
      drawSoftRibbon(
        ctx,
        [
          pt(landmarks, 55, width, height),
          pt(landmarks, 193, width, height),
          pt(landmarks, 196, width, height),
          pt(landmarks, 219, width, height),
        ],
        faceSpan * 0.042 * leftScale,
        faceSpan * 0.06,
        tp.contourColor,
        noseAlpha * 0.62 * Math.max(0.25, leftAlphaFade)
      );
      drawSoftRibbon(
        ctx,
        [
          pt(landmarks, 285, width, height),
          pt(landmarks, 417, width, height),
          pt(landmarks, 419, width, height),
          pt(landmarks, 439, width, height),
        ],
        faceSpan * 0.042 * rightScale,
        faceSpan * 0.06,
        tp.contourColor,
        noseAlpha * 0.62 * Math.max(0.25, rightAlphaFade)
      );
      const tipShadow = pt(landmarks, 2, width, height);
      fillSoftRadialEllipse(
        ctx,
        tipShadow.x,
        tipShadow.y - faceSpan * 0.012,
        faceSpan * 0.07,
        faceSpan * 0.03,
        0,
        tp.contourColor,
        noseAlpha * 0.6,
        'medium'
      );
    }

    ctx.restore();
  }

  // =========================================================================
  // 2. MELTED DIFFUSED BLUSH & NON-ASHY HIGHLIGHT
  // =========================================================================
  if (tp.blushOpacity > 0) {
    const bAlpha = clamp(tp.blushOpacity * intensity, 0, 0.56);

    const getCheekTarget = (side: 'left' | 'right') => {
      const lIdx =
        r.blushStyle === 'high_igari'
          ? 119
          : r.blushStyle === 'undereye_nose'
          ? 118
          : r.blushStyle === 'lifted_cheek' || r.blushStyle === 'bronzed_drape'
          ? 116
          : r.blushStyle === 'hollow_contour' || r.blushStyle === 'velvet_sculpt'
          ? 147
          : 50;
      const rIdx =
        r.blushStyle === 'high_igari'
          ? 348
          : r.blushStyle === 'undereye_nose'
          ? 347
          : r.blushStyle === 'lifted_cheek' || r.blushStyle === 'bronzed_drape'
          ? 345
          : r.blushStyle === 'hollow_contour' || r.blushStyle === 'velvet_sculpt'
          ? 376
          : 280;
      return pt(landmarks, side === 'left' ? lIdx : rIdx, width, height);
    };

    const rxBase =
      faceSpan *
      (r.blushStyle === 'sun_flushed' || r.blushStyle === 'high_igari' || r.blushStyle === 'undereye_nose'
        ? 0.25
        : 0.22);
    const ryBase =
      faceSpan * (r.blushStyle === 'undereye_nose' || r.blushStyle === 'high_igari' ? 0.13 : 0.15);

    // Layer blush via multiply + gentle soft-light so pigment melts invisibly into skin pores
    for (const op of ['multiply', 'soft-light'] as const) {
      ctx.save();
      ctx.globalCompositeOperation = op;
      const passAlpha = op === 'multiply' ? bAlpha * 0.78 : bAlpha * (tier === 'deep' || tier === 'tan' ? 0.55 : 0.25);

      if (leftAlphaFade > 0.02) {
        const lc = getCheekTarget('left');
        fillSoftRadialEllipse(
          ctx,
          lc.x,
          lc.y,
          rxBase * leftScale,
          ryBase,
          r.blushStyle === 'high_igari' ? -0.08 : -0.24,
          tp.blushColor,
          passAlpha * leftAlphaFade
        );
      }

      if (rightAlphaFade > 0.02) {
        const rc = getCheekTarget('right');
        fillSoftRadialEllipse(
          ctx,
          rc.x,
          rc.y,
          rxBase * rightScale,
          ryBase,
          r.blushStyle === 'high_igari' ? 0.08 : 0.24,
          tp.blushColor,
          passAlpha * rightAlphaFade
        );
      }

      if (r.blushStyle === 'undereye_nose' || r.blushStyle === 'high_igari' || r.blushStyle === 'sun_flushed') {
        const noseAnchor =
          r.blushStyle === 'undereye_nose'
            ? pt(landmarks, 4, width, height)
            : pt(landmarks, 195, width, height);
        fillSoftRadialEllipse(
          ctx,
          noseAnchor.x,
          noseAnchor.y,
          faceSpan * (r.blushStyle === 'high_igari' || r.blushStyle === 'sun_flushed' ? 0.23 : 0.13),
          faceSpan * 0.075,
          0,
          tp.blushColor,
          passAlpha * 0.8
        );
      }
      ctx.restore();
    }
  }

  // Sunlit Micro-Freckles
  if (r.fauxFreckles) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const noseMid = pt(landmarks, 195, width, height);
    const lAnchor = pt(landmarks, 118, width, height);
    const rAnchor = pt(landmarks, 347, width, height);
    for (const { p, fade } of [
      { p: noseMid, fade: 1 },
      { p: lAnchor, fade: leftAlphaFade },
      { p: rAnchor, fade: rightAlphaFade },
    ]) {
      if (fade <= 0.05) continue;
      for (const [dx, dy, op] of FRECKLE_SEEDS) {
        fillSoftRadialEllipse(
          ctx,
          p.x + dx * faceSpan,
          p.y + dy * faceSpan,
          1.4,
          1.4,
          0,
          tier === 'deep' ? '#2B140C' : '#6B3E2E',
          op * intensity * fade,
          'tight'
        );
      }
    }
    ctx.restore();
  }

  // Skin-Tone-Calibrated Highlight (Champagne / Golden Bronze on tan & deep — NEVER chalky white)
  if (tp.highlightIntensity > 0) {
    ctx.save();
    // On tan & deep, blend with soft-light + modest screen so highlight gleams like liquid gold rather than gray/chalk
    ctx.globalCompositeOperation = tier === 'deep' || tier === 'tan' ? 'soft-light' : 'screen';
    const hAlpha = clamp((tier === 'deep' || tier === 'tan' ? 0.42 : 0.25) * tp.highlightIntensity * intensity, 0, 0.46);
    const noseBridge = pt(landmarks, 197, width, height);
    const noseTip = pt(landmarks, 4, width, height);
    const cupidsBow = pt(landmarks, 0, width, height);

    fillSoftRadialEllipse(ctx, noseBridge.x, noseBridge.y, faceSpan * 0.024, faceSpan * 0.11, 0, tp.highlightTint, hAlpha);
    fillSoftRadialEllipse(ctx, noseTip.x, noseTip.y, faceSpan * 0.036, faceSpan * 0.036, 0, tp.highlightTint, hAlpha * 1.15);
    fillSoftRadialEllipse(ctx, cupidsBow.x, cupidsBow.y - faceSpan * 0.01, faceSpan * 0.042, faceSpan * 0.018, 0, tp.highlightTint, hAlpha * 0.7);

    if (leftAlphaFade > 0.02) {
      const lHigh = pt(landmarks, 117, width, height);
      fillSoftRadialEllipse(
        ctx,
        lHigh.x,
        lHigh.y,
        faceSpan * 0.12 * leftScale,
        faceSpan * 0.048,
        -0.32,
        tp.highlightTint,
        hAlpha * leftAlphaFade
      );
    }
    if (rightAlphaFade > 0.02) {
      const rHigh = pt(landmarks, 346, width, height);
      fillSoftRadialEllipse(
        ctx,
        rHigh.x,
        rHigh.y,
        faceSpan * 0.12 * rightScale,
        faceSpan * 0.048,
        0.32,
        tp.highlightTint,
        hAlpha * rightAlphaFade
      );
    }
    ctx.restore();
  }

  // Feathered / Groomed Brows
  if (r.browIntensity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = hexToRgba('#2D211D', r.browIntensity * 0.62 * intensity);
    if (leftAlphaFade > 0.05) {
      ctx.beginPath();
      traceSmoothLoop(ctx, LEFT_BROW.map((i) => pt(landmarks, i, width, height)));
      ctx.fill();
    }
    if (rightAlphaFade > 0.05) {
      ctx.beginPath();
      traceSmoothLoop(ctx, RIGHT_BROW.map((i) => pt(landmarks, i, width, height)));
      ctx.fill();
    }

    if (r.browFeathered) {
      ctx.strokeStyle = hexToRgba('#231814', r.browIntensity * 0.74 * intensity);
      ctx.lineWidth = Math.max(0.75, faceSpan * 0.0045);
      for (const idx of [70, 63, 105, 66, 300, 293, 334, 296]) {
        const isL = idx < 200;
        if ((isL ? leftAlphaFade : rightAlphaFade) <= 0.1) continue;
        const bp = pt(landmarks, idx, width, height);
        ctx.beginPath();
        ctx.moveTo(bp.x, bp.y + faceSpan * 0.013);
        ctx.lineTo(bp.x + (isL ? -faceSpan * 0.008 : faceSpan * 0.008), bp.y - faceSpan * 0.018);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Release Face-Oval clip before Eye Sockets, Lashes & 2-Tone Lips
  ctx.restore();

  // =========================================================================
  // 3. CRISP UPPER-LID EYESHADOW (Strictly Upper Eyelid to Brow Crease)
  // =========================================================================
  if (tp.eyeshadowOpacity > 0) {
    const drawEyeSocket = (
      socketIds: number[],
      apertureIds: number[],
      outerIdx: number,
      innerIdx: number,
      creaseIdx: number,
      lidCenterIdx: number,
      lowerIds: number[],
      sideVis: number,
      alphaFade: number
    ) => {
      if (alphaFade <= 0.02) return;
      ctx.save();

      ctx.beginPath();
      traceSmoothLoop(ctx, socketIds.map((i) => pt(landmarks, i, width, height)));
      traceSmoothLoop(ctx, apertureIds.map((i) => pt(landmarks, i, width, height)));
      ctx.clip('evenodd');

      const outP = pt(landmarks, outerIdx, width, height);
      const inP = pt(landmarks, innerIdx, width, height);
      const creaseP = pt(landmarks, creaseIdx, width, height);
      const lidP = pt(landmarks, lidCenterIdx, width, height);

      const sAlpha = clamp(tp.eyeshadowOpacity * intensity * alphaFade, 0, 0.78);

      ctx.globalCompositeOperation = r.eyeshadowIcyWash ? 'soft-light' : 'multiply';
      fillSoftRadialEllipse(
        ctx,
        (lidP.x + creaseP.x) * 0.5,
        (lidP.y + creaseP.y) * 0.5,
        faceSpan * 0.17 * sideVis,
        faceSpan * 0.09,
        0,
        tp.eyeshadowLidColor,
        sAlpha * 0.85,
        'wide'
      );

      ctx.globalCompositeOperation = 'multiply';
      fillSoftRadialEllipse(
        ctx,
        (outP.x + creaseP.x) * 0.5,
        (outP.y + creaseP.y) * 0.5,
        faceSpan * 0.15 * sideVis,
        faceSpan * 0.085,
        0,
        tp.eyeshadowCreaseColor,
        sAlpha * 0.95,
        'medium'
      );

      if (r.eyeshadowShimmer) {
        ctx.globalCompositeOperation = tier === 'deep' ? 'soft-light' : 'screen';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + inP.x * 0.35) / 1.35,
          lidP.y - faceSpan * 0.015,
          faceSpan * 0.095 * sideVis,
          faceSpan * 0.045,
          0,
          tp.eyeshadowLidColor,
          clamp(0.45 * intensity * alphaFade, 0, 0.6),
          'medium'
        );
      }

      ctx.restore();

      if (r.eyeshadowSmokyLower) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        const lowerPts = lowerIds.slice(3, 8).map((i) => pt(landmarks, i, width, height));
        drawSoftRibbon(
          ctx,
          lowerPts,
          faceSpan * 0.026 * sideVis,
          faceSpan * 0.018,
          tp.eyeshadowCreaseColor,
          sAlpha * 0.62
        );
        ctx.restore();
      }
    };

    drawEyeSocket(
      LEFT_SOCKET_ZONE,
      LEFT_EYE_APERTURE,
      33,
      133,
      247,
      159,
      LEFT_EYE_LOWER,
      leftScale,
      leftAlphaFade
    );
    drawEyeSocket(
      RIGHT_SOCKET_ZONE,
      RIGHT_EYE_APERTURE,
      263,
      362,
      467,
      386,
      RIGHT_EYE_LOWER,
      rightScale,
      rightAlphaFade
    );
  }

  // =========================================================================
  // 4. TAPERED EYELINER & WISPY / MANGA CLUSTER LASHES
  // =========================================================================
  const leftUpperPts = LEFT_EYE_UPPER.map((i) => pt(landmarks, i, width, height));
  const rightUpperPts = RIGHT_EYE_UPPER.map((i) => pt(landmarks, i, width, height));
  const leftLowerPts = LEFT_EYE_LOWER.map((i) => pt(landmarks, i, width, height));
  const rightLowerPts = RIGHT_EYE_LOWER.map((i) => pt(landmarks, i, width, height));

  if (r.linerStyle !== 'none' && r.linerOpacity > 0) {
    const drawSideLiner = (
      upperPts: Point[],
      outP: Point,
      inP: Point,
      eyeW: number,
      dirX: number,
      sideVis: number,
      alphaFade: number
    ) => {
      if (alphaFade <= 0.02) return;
      ctx.save();
      const lColor = hexToRgba(r.linerColor, clamp(r.linerOpacity * intensity * alphaFade, 0, 0.96));
      const basePx = clamp(
        faceSpan * (r.linerStyle === 'siren_fox' || r.linerStyle === 'classic_black_wing' ? 0.0125 : 0.01),
        1.25,
        2.55
      );
      const innerPx = Math.max(0.65, basePx * 0.45);

      drawTaperedHairline(ctx, upperPts, innerPx, basePx, lColor);

      if (r.linerStyle !== 'subtle_tightline') {
        const wingBase =
          r.linerStyle === 'siren_fox'
            ? eyeW * 0.42
            : r.linerStyle === 'classic_black_wing' || r.linerStyle === 'winged_brown_black'
            ? eyeW * 0.34
            : eyeW * 0.22;

        const wingLen = wingBase * clamp(sideVis, 0.25, 1.15);
        const wingTiltY =
          r.linerStyle === 'puppy'
            ? eyeW * 0.07
            : r.linerStyle === 'siren_fox'
            ? -eyeW * 0.2
            : -eyeW * 0.13;

        drawTaperedHairline(
          ctx,
          [
            outP,
            { x: outP.x + dirX * wingLen * 0.55, y: outP.y + wingTiltY * 0.45 },
            { x: outP.x + dirX * wingLen, y: outP.y + wingTiltY },
          ],
          basePx,
          0.45,
          lColor
        );
      }

      if (r.linerStyle === 'siren_fox') {
        drawTaperedHairline(
          ctx,
          [inP, { x: inP.x - dirX * eyeW * 0.14 * sideVis, y: inP.y + eyeW * 0.055 }],
          innerPx * 1.15,
          0.45,
          lColor
        );
      }
      ctx.restore();
    };

    drawSideLiner(leftUpperPts, leftOuter, leftInner, leftEyeWidth, -1, leftScale, leftAlphaFade);
    drawSideLiner(rightUpperPts, rightOuter, rightInner, rightEyeWidth, 1, rightScale, rightAlphaFade);
  }

  drawClusterLashes(
    ctx,
    leftUpperPts,
    leftLowerPts,
    'left',
    leftEyeWidth,
    r.lashStyle,
    r.lashIntensity * intensity,
    leftScale,
    leftAlphaFade
  );
  drawClusterLashes(
    ctx,
    rightUpperPts,
    rightLowerPts,
    'right',
    rightEyeWidth,
    r.lashStyle,
    r.lashIntensity * intensity,
    rightScale,
    rightAlphaFade
  );

  // Aegyo-Sal & Inner-Corner Sparkle
  if (r.aegyoSalShimmer) {
    ctx.save();
    ctx.globalCompositeOperation = tier === 'deep' ? 'soft-light' : 'screen';
    const shimmerAlpha = clamp(0.42 * intensity, 0, 0.55);
    if (leftAlphaFade > 0.05) {
      drawSoftRibbon(
        ctx,
        LEFT_EYE_LOWER.slice(2, 7).map((i) => {
          const p = pt(landmarks, i, width, height);
          return { x: p.x, y: p.y + faceSpan * 0.015 };
        }),
        faceSpan * 0.025,
        faceSpan * 0.014,
        tp.highlightTint,
        shimmerAlpha * leftAlphaFade
      );
    }
    if (rightAlphaFade > 0.05) {
      drawSoftRibbon(
        ctx,
        RIGHT_EYE_LOWER.slice(2, 7).map((i) => {
          const p = pt(landmarks, i, width, height);
          return { x: p.x, y: p.y + faceSpan * 0.015 };
        }),
        faceSpan * 0.025,
        faceSpan * 0.014,
        tp.highlightTint,
        shimmerAlpha * rightAlphaFade
      );
    }
    ctx.restore();
  }

  if (r.innerCornerSparkle) {
    ctx.save();
    ctx.globalCompositeOperation = tier === 'deep' ? 'soft-light' : 'screen';
    const sAlpha = clamp(0.65 * intensity, 0, 0.8);
    if (leftAlphaFade > 0.05) {
      fillSoftRadialEllipse(ctx, leftInner.x, leftInner.y, faceSpan * 0.048, faceSpan * 0.036, 0, tp.highlightTint, sAlpha * leftAlphaFade);
    }
    if (rightAlphaFade > 0.05) {
      fillSoftRadialEllipse(ctx, rightInner.x, rightInner.y, faceSpan * 0.048, faceSpan * 0.036, 0, tp.highlightTint, sAlpha * rightAlphaFade);
    }
    ctx.restore();
  }

  // =========================================================================
  // 5. REALISTIC 3-LAYER 2-TONE LIP COMBO (3px Feathered Liner + Jelly Tint + Wet Shine)
  // =========================================================================
  ctx.save();
  const outerLipPts = LIPS_OUTER.map((i) => pt(landmarks, i, width, height));
  const innerLipPts = LIPS_INNER.map((i) => pt(landmarks, i, width, height));
  const lipCenter = pt(landmarks, 14, width, height);
  const lowerLip = pt(landmarks, 17, width, height);
  const cupidsBow = pt(landmarks, 0, width, height);

  // Subtle outward perimeter expansion for softly feathered outer lip liner
  const expandedOuterLipPts = outerLipPts.map((p) => {
    const dx = p.x - lipCenter.x;
    const dy = p.y - lipCenter.y;
    const len = Math.hypot(dx, dy) || 1;
    const expand = Math.max(2, faceSpan * 0.01);
    return { x: p.x + (dx / len) * expand, y: p.y + (dy / len) * expand };
  });

  // Clip strictly outside the inner mouth opening (protects teeth) inside expanded lip area
  ctx.beginPath();
  traceSmoothLoop(ctx, expandedOuterLipPts, true);
  traceSmoothLoop(ctx, innerLipPts, true);
  ctx.clip('evenodd');

  // LAYER 1: Feathered Outer Lip Liner (3px softly diffused contour inward)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  if ('filter' in ctx) ctx.filter = 'blur(3px)';
  const linerRadius = Math.max(2.6, faceSpan * 0.03);
  const linerAlpha = clamp(tp.lipOpacity * 0.82 * intensity, 0.22, 0.82);
  drawSoftRibbon(
    ctx,
    [...outerLipPts, outerLipPts[0]],
    linerRadius,
    linerRadius * 0.82,
    tp.lipLinerColor,
    linerAlpha,
    'medium'
  );
  ctx.restore();

  // Clip tightly inside natural outer lip boundary minus inner mouth for Jelly Fill & Wet Shine
  ctx.beginPath();
  traceSmoothLoop(ctx, outerLipPts, true);
  traceSmoothLoop(ctx, innerLipPts, true);
  ctx.clip('evenodd');

  // LAYER 2: Translucent Glossy Lip Tint / Jelly Fill (Blurred Gradient Edge for Douyin & Igari)
  const meltAlpha = clamp(tp.lipOpacity * intensity, 0, 0.84);
  if (r.lipStyle === 'gradient_jelly' || r.lipStyle === 'bitten_stain' || r.lipStyle === 'juicy_balm') {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = hexToRgba(tp.lipColor, clamp(meltAlpha * 0.58, 0.16, 0.52));
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'multiply';
    fillSoftRadialEllipse(
      ctx,
      lipCenter.x,
      lipCenter.y,
      faceSpan * 0.17,
      faceSpan * 0.08,
      0,
      tp.lipColor,
      clamp(meltAlpha * 0.92, 0, 0.82),
      'wide'
    );
  } else if (r.lipStyle === 'vampy_velvet') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = hexToRgba(tp.lipColor, meltAlpha * 0.9);
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = hexToRgba(tp.lipColor, clamp(r.lipVelvetRichness * intensity, 0, 0.44));
    ctx.fillRect(0, 0, width, height);
  } else {
    // Satin / Sheer Gloss / Lip Oil tint
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = hexToRgba(tp.lipColor, meltAlpha * 0.68);
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = hexToRgba(tp.lipColor, clamp(meltAlpha * 0.45, 0.15, 0.42));
    ctx.fillRect(0, 0, width, height);
  }

  // LAYER 3: Realistic Wet-Look Glass / Lip-Oil Shine (35%–48% Screen Specular Highlights)
  if (r.lipStyle !== 'vampy_velvet' && r.lipGloss > 0.2) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const baseShine = clamp((0.35 + 0.13 * r.lipGloss) * intensity, 0.24, 0.48);

    // Lush lower-lip center gloss pool
    fillSoftRadialEllipse(
      ctx,
      (lowerLip.x + lipCenter.x) * 0.5,
      (lowerLip.y + lipCenter.y) * 0.52,
      faceSpan * 0.095,
      faceSpan * 0.032,
      0,
      tp.lipGlossTint,
      baseShine * 0.88,
      'wide'
    );

    // Crisp wet-look specular gleam highlight on plumpest bottom-lip curve
    fillSoftRadialEllipse(
      ctx,
      lipCenter.x,
      (lowerLip.y + lipCenter.y) * 0.54,
      faceSpan * 0.052,
      faceSpan * 0.014,
      0,
      '#FFFFFF',
      clamp(baseShine * 0.96, 0.28, 0.48),
      'medium'
    );

    // Cupid's bow glass highlight
    fillSoftRadialEllipse(
      ctx,
      cupidsBow.x,
      (cupidsBow.y + lipCenter.y) * 0.52,
      faceSpan * 0.054,
      faceSpan * 0.017,
      0,
      '#FFFDFB',
      clamp(baseShine * 0.78, 0.22, 0.4),
      'medium'
    );
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}
