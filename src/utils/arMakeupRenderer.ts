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

const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109,
];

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

function drawTaperedVSpike(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  ctrlX: number,
  ctrlY: number,
  tipX: number,
  tipY: number,
  baseWidthPx: number,
  tipWidthPx: number,
  fillColor: string
) {
  const dx = tipX - rootX;
  const dy = tipY - rootY;
  const len = Math.hypot(dx, dy) || 1;
  // Normal vector perpendicular to lash direction
  const nx = -dy / len;
  const ny = dx / len;
  const rHalf = baseWidthPx * 0.5;
  const tHalf = tipWidthPx * 0.5;

  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.moveTo(rootX - nx * rHalf, rootY - ny * rHalf);
  ctx.quadraticCurveTo(
    ctrlX - nx * ((rHalf + tHalf) * 0.35),
    ctrlY - ny * ((rHalf + tHalf) * 0.35),
    tipX - nx * tHalf,
    tipY - ny * tHalf
  );
  ctx.lineTo(tipX + nx * tHalf, tipY + ny * tHalf);
  ctx.quadraticCurveTo(
    ctrlX + nx * ((rHalf + tHalf) * 0.35),
    ctrlY + ny * ((rHalf + tHalf) * 0.35),
    rootX + nx * rHalf,
    rootY + ny * rHalf
  );
  ctx.closePath();
  ctx.fill();
}

function drawTaperedCurvedFiber(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  ctrlX: number,
  ctrlY: number,
  tipX: number,
  tipY: number,
  rootWidth: number,
  color: string
) {
  const t = 0.55;
  const q0x = rootX + (ctrlX - rootX) * t;
  const q0y = rootY + (ctrlY - rootY) * t;
  const q1x = ctrlX + (tipX - ctrlX) * t;
  const q1y = ctrlY + (tipY - ctrlY) * t;
  const midX = q0x + (q1x - q0x) * t;
  const midY = q0y + (q1y - q0y) * t;

  ctx.strokeStyle = color;
  ctx.lineWidth = clamp(rootWidth, 0.7, 1.35);
  ctx.beginPath();
  ctx.moveTo(rootX, rootY);
  ctx.quadraticCurveTo(q0x, q0y, midX, midY);
  ctx.stroke();

  ctx.lineWidth = clamp(rootWidth * 0.38, 0.35, 0.65);
  ctx.beginPath();
  ctx.moveTo(midX, midY);
  ctx.quadraticCurveTo(q1x, q1y, tipX, tipY);
  ctx.stroke();
}

function computeSeatedEyeRim(
  upperPts: Point[],
  lowerPts: Point[],
  eyeWidth: number
): Point[] {
  const upperMid = upperPts[Math.floor(upperPts.length / 2)] || upperPts[0];
  const lowerMid = lowerPts[Math.floor(lowerPts.length / 2)] || lowerPts[0];
  const eyeHeight = Math.max(4, lowerMid.y - upperMid.y);
  const centerSeat = clamp(eyeHeight * 0.11, eyeWidth * 0.016, eyeWidth * 0.032);
  const cornerSeat = Math.max(0.6, eyeWidth * 0.008);

  return upperPts.map((p, idx) => {
    const t = upperPts.length > 1 ? idx / (upperPts.length - 1) : 0.5;
    const arch = Math.sin(Math.PI * t);
    return { x: p.x, y: p.y + cornerSeat + arch * centerSeat };
  });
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

  // Seat tightline & all lash roots directly onto the true upper eyelid margin touching the iris/sclera
  const seatedUpperPts = computeSeatedEyeRim(upperPts, lowerPts, eyeWidth);
  const seatedLowerPts = lowerPts.map((p) => ({
    x: p.x,
    y: p.y + Math.max(0.4, eyeWidth * 0.005),
  }));

  const samplePoint = (pts: Point[], t: number): Point => {
    const fIdx = clamp(t, 0, 1) * (pts.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(pts.length - 1, i0 + 1);
    const frac = fIdx - i0;
    const p0 = pts[i0];
    const p1 = pts[i1];
    return { x: p0.x + (p1.x - p0.x) * frac, y: p0.y + (p1.y - p0.y) * frac };
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (lashStyle === 'natural-wispy') {
    // 1. NATURAL-WISPY (Clean Girl, First Frost): Ultra-fine feathery brown-black micro-lashes + thin tightline
    const thinAlpha = clamp(0.48 * (0.75 + 0.25 * lashIntensity) * alphaFade, 0.28, 0.56);
    const thinColor = hexToRgba('#1A1210', thinAlpha);
    const rootThick = clamp(eyeWidth * 0.018, 0.9, 2.2);
    drawTaperedHairline(ctx, seatedUpperPts, rootThick * 0.5, rootThick * 0.95, thinColor);

    const microAlpha = clamp(0.45 * (0.72 + 0.28 * lashIntensity) * alphaFade, 0.28, 0.52);
    const microColor = hexToRgba('#1A1210', microAlpha);
    const wisps = [
      { t: 0.2, lenMul: 0.09, flare: 0.25 },
      { t: 0.32, lenMul: 0.12, flare: 0.36 },
      { t: 0.44, lenMul: 0.145, flare: 0.48 },
      { t: 0.56, lenMul: 0.16, flare: 0.62 },
      { t: 0.68, lenMul: 0.175, flare: 0.78 },
      { t: 0.79, lenMul: 0.185, flare: 0.92 },
      { t: 0.89, lenMul: 0.17, flare: 1.08 },
      { t: 0.96, lenMul: 0.14, flare: 1.2 },
    ];
    for (const w of wisps) {
      const p = samplePoint(seatedUpperPts, w.t);
      const angle = Math.atan2(-1.0, outDirX * w.flare);
      const len = eyeWidth * w.lenMul * clamp(sideVisScale, 0.45, 1.1);
      const tipX = p.x + Math.cos(angle) * len;
      const tipY = p.y + Math.sin(angle) * len;
      drawTaperedCurvedFiber(
        ctx,
        p.x,
        p.y,
        (p.x + tipX) * 0.5 + outDirX * len * 0.12,
        (p.y + tipY) * 0.5 + len * 0.06,
        tipX,
        tipY,
        clamp(eyeWidth * 0.01, 0.7, 1.3),
        microColor
      );
    }

    const lowerMicro = hexToRgba('#1A1210', clamp(0.24 * alphaFade, 0.12, 0.3));
    for (const lt of [0.64, 0.78, 0.9]) {
      const p = samplePoint(seatedLowerPts, lt);
      const len = eyeWidth * 0.055 * clamp(sideVisScale, 0.45, 1.1);
      const angle = Math.atan2(1, outDirX * (0.45 + lt * 0.5));
      drawTaperedCurvedFiber(
        ctx,
        p.x,
        p.y,
        p.x + Math.cos(angle) * len * 0.5,
        p.y + Math.sin(angle) * len * 0.5,
        p.x + Math.cos(angle) * len,
        p.y + Math.sin(angle) * len,
        0.75,
        lowerMicro
      );
    }
    ctx.restore();
    return;
  }

  if (lashStyle === 'douyin-manga') {
    // 2. DOUYIN-MANGA (Douyin Editorial, Igari High-Flush, Sunlit Berry):
    // 7 pinched A-shape triangular manga clusters tallest directly above the pupil + 4 lower spiky clusters
    const baseColor = hexToRgba('#09090B', clamp(0.9 * alphaFade, 0.5, 0.94));
    const rootThick = clamp(eyeWidth * 0.032, 1.8, 4.0);
    drawTaperedHairline(ctx, seatedUpperPts, rootThick * 0.6, rootThick, baseColor);

    const spikeAlpha = clamp(0.92 * (0.72 + 0.28 * lashIntensity) * alphaFade, 0.55, 0.96);
    const spikeColor = hexToRgba('#09090B', spikeAlpha);
    const sideFiberColor = hexToRgba('#09090B', clamp(spikeAlpha * 0.85, 0.45, 0.9));
    const spikeRootW = clamp(eyeWidth * 0.054, 2.8, 6.2);
    const spikeTipW = clamp(eyeWidth * 0.005, 0.35, 0.75);

    // Tallest directly above the pupil (t = 0.42..0.54) to open the eye vertically
    const mangaClusters = [
      { t: 0.15, lenMul: 0.22, flare: 0.1 },
      { t: 0.28, lenMul: 0.33, flare: 0.16 },
      { t: 0.41, lenMul: 0.42, flare: 0.24 },
      { t: 0.53, lenMul: 0.45, flare: 0.34 },
      { t: 0.66, lenMul: 0.4, flare: 0.48 },
      { t: 0.79, lenMul: 0.33, flare: 0.66 },
      { t: 0.91, lenMul: 0.25, flare: 0.88 },
    ];

    for (const c of mangaClusters) {
      const p = samplePoint(seatedUpperPts, c.t);
      const angle = Math.atan2(-1.0, outDirX * c.flare);
      const len =
        eyeWidth * c.lenMul * (0.82 + 0.2 * lashIntensity) * clamp(sideVisScale, 0.45, 1.1);
      const tipX = p.x + Math.cos(angle) * len;
      const tipY = p.y + Math.sin(angle) * len;
      const ctrlX = (p.x + tipX) * 0.5 + outDirX * len * 0.08;
      const ctrlY = (p.y + tipY) * 0.5 + len * 0.05;

      // Central pinched A-shape core
      drawTaperedVSpike(ctx, p.x, p.y, ctrlX, ctrlY, tipX, tipY, spikeRootW, spikeTipW, spikeColor);

      // Left & right converging side hairs forming an unmistakable pinched "A" silhouette
      const tangentDx = Math.cos(angle + Math.PI * 0.5);
      const tangentDy = Math.sin(angle + Math.PI * 0.5);
      for (const sSign of [-1, 1]) {
        const sRootX = p.x + tangentDx * spikeRootW * 0.58 * sSign;
        const sRootY = p.y + tangentDy * spikeRootW * 0.2 * sSign;
        drawTaperedCurvedFiber(
          ctx,
          sRootX,
          sRootY,
          (sRootX + tipX) * 0.5,
          (sRootY + tipY) * 0.5 + len * 0.04,
          tipX,
          tipY,
          clamp(eyeWidth * 0.013, 0.9, 1.8),
          sideFiberColor
        );
      }
    }

    // 4 tiny spiky lower-lash clusters under outer lower rim
    const lowerAlpha = clamp(0.86 * (0.72 + 0.28 * lashIntensity) * alphaFade, 0.45, 0.9);
    const lowerColor = hexToRgba('#09090B', lowerAlpha);
    for (const lt of [0.46, 0.61, 0.76, 0.9]) {
      const p = samplePoint(seatedLowerPts, lt);
      const lLen = eyeWidth * 0.165 * (0.8 + 0.2 * lashIntensity) * clamp(sideVisScale, 0.45, 1.1);
      const angle = Math.atan2(1.0, outDirX * (0.18 + lt * 0.42));
      const tipX = p.x + Math.cos(angle) * lLen;
      const tipY = p.y + Math.sin(angle) * lLen;
      drawTaperedVSpike(
        ctx,
        p.x,
        p.y,
        (p.x + tipX) * 0.5,
        (p.y + tipY) * 0.5 - lLen * 0.06,
        tipX,
        tipY,
        clamp(eyeWidth * 0.03, 1.5, 3.4),
        0.35,
        lowerColor
      );
    }

    ctx.restore();
    return;
  }

  if (lashStyle === 'fox-cat-flare') {
    // 3. FOX-CAT-FLARE (Dark Siren, Thai Editorial Glam, Espresso Latte):
    // Short inner lashes sweeping out into dramatically elongated, angled cat-eye outer lashes (0.92 jet black)
    const tightAlpha = clamp(0.92 * alphaFade, 0.55, 0.96);
    const tightColor = hexToRgba('#09090B', tightAlpha);
    const rootThick = clamp(eyeWidth * 0.036, 2.0, 4.4);
    drawTaperedHairline(ctx, seatedUpperPts, rootThick * 0.48, rootThick * 1.12, tightColor);

    const catAlpha = clamp(0.92 * (0.76 + 0.24 * lashIntensity) * alphaFade, 0.55, 0.95);
    const catColor = hexToRgba('#09090B', catAlpha);
    const catWispColor = hexToRgba('#09090B', clamp(catAlpha * 0.85, 0.45, 0.88));
    const spikeRootW = clamp(eyeWidth * 0.044, 2.2, 5.2);
    const spikeTipW = clamp(eyeWidth * 0.005, 0.4, 0.8);

    const catClusters = [
      { t: 0.16, lenMul: 0.11, flare: 0.3, bold: false },
      { t: 0.28, lenMul: 0.15, flare: 0.48, bold: false },
      { t: 0.4, lenMul: 0.21, flare: 0.68, bold: true },
      { t: 0.52, lenMul: 0.28, flare: 0.9, bold: true },
      { t: 0.64, lenMul: 0.36, flare: 1.14, bold: true },
      { t: 0.75, lenMul: 0.44, flare: 1.38, bold: true },
      { t: 0.85, lenMul: 0.5, flare: 1.62, bold: true },
      { t: 0.94, lenMul: 0.54, flare: 1.88, bold: true },
      { t: 0.99, lenMul: 0.46, flare: 2.05, bold: true },
    ];

    for (const c of catClusters) {
      const p = samplePoint(seatedUpperPts, c.t);
      const angle = Math.atan2(-1.0, outDirX * c.flare);
      const len =
        eyeWidth * c.lenMul * (0.82 + 0.22 * lashIntensity) * clamp(sideVisScale, 0.45, 1.12);
      const tipX = p.x + Math.cos(angle) * len;
      const tipY = p.y + Math.sin(angle) * len;
      const ctrlX = (p.x + tipX) * 0.5 + outDirX * len * 0.18;
      const ctrlY = (p.y + tipY) * 0.5 + len * 0.14;

      if (c.bold) {
        drawTaperedVSpike(
          ctx,
          p.x,
          p.y,
          ctrlX,
          ctrlY,
          tipX,
          tipY,
          spikeRootW * (0.75 + 0.35 * c.t),
          spikeTipW,
          catColor
        );
        drawTaperedCurvedFiber(
          ctx,
          p.x - outDirX * spikeRootW * 0.32,
          p.y,
          ctrlX - outDirX * len * 0.04,
          ctrlY + len * 0.04,
          tipX - outDirX * len * 0.09,
          tipY + len * 0.08,
          clamp(eyeWidth * 0.013, 0.9, 1.7),
          catWispColor
        );
      } else {
        drawTaperedCurvedFiber(
          ctx,
          p.x,
          p.y,
          ctrlX,
          ctrlY,
          tipX,
          tipY,
          clamp(eyeWidth * 0.013, 0.9, 1.6),
          catWispColor
        );
      }
    }

    const lowerCatColor = hexToRgba('#09090B', clamp(0.65 * alphaFade, 0.3, 0.72));
    for (const lt of [0.68, 0.81, 0.92]) {
      const p = samplePoint(seatedLowerPts, lt);
      const lLen = eyeWidth * 0.1 * clamp(sideVisScale, 0.45, 1.1);
      const angle = Math.atan2(1, outDirX * (0.7 + lt * 0.75));
      drawTaperedVSpike(
        ctx,
        p.x,
        p.y,
        p.x + Math.cos(angle) * lLen * 0.5,
        p.y + Math.sin(angle) * lLen * 0.5,
        p.x + Math.cos(angle) * lLen,
        p.y + Math.sin(angle) * lLen,
        clamp(eyeWidth * 0.022, 1.1, 2.3),
        0.35,
        lowerCatColor
      );
    }

    ctx.restore();
    return;
  }

  // 4. FULL-EDITORIAL (Cherry Cola, Dark Romantic, Bronzed Soft Glam, Y2K Chrome):
  // Dense, layered, softly curled plush lashes across the entire upper rim with a smudged dark tightline
  ctx.save();
  if ('filter' in ctx) ctx.filter = `blur(${clamp(eyeWidth * 0.014, 1.0, 2.2)}px)`;
  drawTaperedHairline(
    ctx,
    seatedUpperPts,
    clamp(eyeWidth * 0.028, 1.6, 3.6),
    clamp(eyeWidth * 0.048, 2.6, 5.8),
    hexToRgba('#09090B', clamp(0.68 * alphaFade, 0.35, 0.78))
  );
  ctx.restore();

  const fullLineColor = hexToRgba('#09090B', clamp(0.9 * alphaFade, 0.52, 0.95));
  const fullThick = clamp(eyeWidth * 0.036, 2.0, 4.4);
  drawTaperedHairline(ctx, seatedUpperPts, fullThick * 0.62, fullThick, fullLineColor);

  const plushAlpha = clamp(0.9 * (0.75 + 0.25 * lashIntensity) * alphaFade, 0.5, 0.94);
  const plushColor = hexToRgba('#09090B', plushAlpha);
  const plushSecondary = hexToRgba('#09090B', clamp(plushAlpha * 0.8, 0.4, 0.84));
  const plushRootW = clamp(eyeWidth * 0.042, 2.2, 5.0);
  const plushTipW = clamp(eyeWidth * 0.005, 0.4, 0.8);

  const plushClusters = [
    { t: 0.1, lenMul: 0.2 },
    { t: 0.18, lenMul: 0.25 },
    { t: 0.26, lenMul: 0.29 },
    { t: 0.34, lenMul: 0.33 },
    { t: 0.42, lenMul: 0.36 },
    { t: 0.5, lenMul: 0.38 },
    { t: 0.58, lenMul: 0.39 },
    { t: 0.66, lenMul: 0.4 },
    { t: 0.74, lenMul: 0.4 },
    { t: 0.82, lenMul: 0.39 },
    { t: 0.9, lenMul: 0.37 },
    { t: 0.97, lenMul: 0.32 },
  ];

  for (const c of plushClusters) {
    const p = samplePoint(seatedUpperPts, c.t);
    const flare = 0.14 + c.t * 0.86;
    const angle = Math.atan2(-1.0, outDirX * flare);
    const len =
      eyeWidth * c.lenMul * (0.82 + 0.2 * lashIntensity) * clamp(sideVisScale, 0.45, 1.1);
    const tipX = p.x + Math.cos(angle) * len;
    const tipY = p.y + Math.sin(angle) * len;
    const ctrlX = (p.x + tipX) * 0.5 + outDirX * len * 0.22;
    const ctrlY = (p.y + tipY) * 0.5 + len * 0.11;

    drawTaperedVSpike(ctx, p.x, p.y, ctrlX, ctrlY, tipX, tipY, plushRootW, plushTipW, plushColor);
    drawTaperedCurvedFiber(
      ctx,
      p.x + outDirX * plushRootW * 0.35,
      p.y,
      ctrlX - outDirX * len * 0.08,
      ctrlY + len * 0.05,
      tipX - outDirX * len * 0.11,
      tipY + len * 0.06,
      clamp(eyeWidth * 0.014, 1.0, 1.9),
      plushSecondary
    );
  }

  const lowerPlushColor = hexToRgba('#09090B', clamp(0.72 * alphaFade, 0.34, 0.78));
  for (const lt of [0.5, 0.64, 0.77, 0.89]) {
    const p = samplePoint(seatedLowerPts, lt);
    const lLen = eyeWidth * 0.11 * clamp(sideVisScale, 0.45, 1.1);
    const angle = Math.atan2(1, outDirX * (0.35 + lt * 0.55));
    drawTaperedVSpike(
      ctx,
      p.x,
      p.y,
      p.x + Math.cos(angle) * lLen * 0.5,
      p.y + Math.sin(angle) * lLen * 0.5,
      p.x + Math.cos(angle) * lLen,
      p.y + Math.sin(angle) * lLen,
      clamp(eyeWidth * 0.025, 1.2, 2.5),
      0.35,
      lowerPlushColor
    );
  }

  ctx.restore();
}

export interface ZoneOpacities {
  base: number;
  brows: number;
  eyes: number;
  blush: number;
  lips: number;
}

export interface RenderMakeupOptions {
  skinToneId?: ModelSkinToneId;
  toneTier?: SkinCalibrationTier;
  splitPercent?: number;
  customLook?: CustomAiLook | null;
  zoneOpacities?: Partial<ZoneOpacities>;
  lightingBoost?: number;
}

/**
 * Editorial 478-landmark makeup renderer with skin-tone-calibrated color profiles,
 * dynamic ambient lighting calibration, per-zone opacity controls, feathered blurs,
 * and 3-layer trending 2-tone lip combos.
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
        lipCenterColor: custom.lipFillHex || baseTp.lipCenterColor,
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
            ? ('douyin-manga' as const)
            : custom.lashStyle === 'siren-wing'
            ? ('fox-cat-flare' as const)
            : ('full-editorial' as const),
        linerStyle:
          custom.lashStyle === 'siren-wing'
            ? ('siren_fox' as const)
            : custom.lashStyle === 'douyin-spikes'
            ? ('puppy' as const)
            : ('winged_brown_black' as const),
        lipStyle: custom.lipFinish === 'velvet' ? ('vampy_velvet' as const) : ('satin' as const),
        lipGloss: custom.lipFinish === 'velvet' ? 0.14 : 0.95,
        lipVelvetRichness: custom.lipFinish === 'velvet' ? 0.36 : 0.05,
      }
    : baseR;

  const z: ZoneOpacities = {
    base: clamp(opts.zoneOpacities?.base ?? 0.55, 0, 1),
    brows: clamp(opts.zoneOpacities?.brows ?? 0.9, 0, 1),
    eyes: clamp(opts.zoneOpacities?.eyes ?? 1, 0, 1),
    blush: clamp(opts.zoneOpacities?.blush ?? 1, 0, 1),
    lips: clamp(opts.zoneOpacities?.lips ?? 1, 0, 1),
  };

  const lightingFactor = clamp(opts.lightingBoost ?? 1.0, 0.85, 1.32);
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

  const softBlurPx = Math.max(8, Math.round(faceSpan * 0.036));
  const blushBlurPx = Math.max(16, Math.round(faceSpan * 0.068));
  const eyeBlurPx = Math.max(8, Math.round(faceSpan * 0.036));

  ctx.save();

  if (typeof opts.splitPercent === 'number' && opts.splitPercent > 0 && opts.splitPercent < 100) {
    const splitX = (opts.splitPercent / 100) * width;
    ctx.beginPath();
    ctx.rect(splitX, 0, width - splitX, height);
    ctx.clip();
  }

  // =========================================================================
  // 0. GLASS-SKIN GLOW PASS (blur(8px), globalAlpha: 0.16)
  // =========================================================================
  if (z.base > 0.04) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = clamp(0.16 * (0.65 + 0.55 * z.base) * intensity, 0.06, 0.24);
    if ('filter' in ctx) ctx.filter = 'blur(8px)';
    const baseHex = tier === 'deep' ? '#E4B792' : tier === 'tan' ? '#F3D2B3' : '#FFF7F1';
    const baseAlpha = 0.82;

    const foreheadCenter = pt(landmarks, 151, width, height);
    const chinCenter = pt(landmarks, 199, width, height);
    fillSoftRadialEllipse(
      ctx,
      foreheadCenter.x,
      foreheadCenter.y,
      faceSpan * 0.2,
      faceSpan * 0.09,
      0,
      baseHex,
      baseAlpha * 0.85
    );
    fillSoftRadialEllipse(
      ctx,
      chinCenter.x,
      chinCenter.y,
      faceSpan * 0.11,
      faceSpan * 0.055,
      0,
      baseHex,
      baseAlpha * 0.75
    );

    if (leftAlphaFade > 0.05) {
      const lUnder = pt(landmarks, 119, width, height);
      fillSoftRadialEllipse(
        ctx,
        lUnder.x,
        lUnder.y - faceSpan * 0.012,
        faceSpan * 0.11 * leftScale,
        faceSpan * 0.052,
        -0.18,
        baseHex,
        baseAlpha * leftAlphaFade
      );
    }
    if (rightAlphaFade > 0.05) {
      const rUnder = pt(landmarks, 348, width, height);
      fillSoftRadialEllipse(
        ctx,
        rUnder.x,
        rUnder.y - faceSpan * 0.012,
        faceSpan * 0.11 * rightScale,
        faceSpan * 0.052,
        0.18,
        baseHex,
        baseAlpha * rightAlphaFade
      );
    }
    ctx.restore();
  }

  // Build slightly inset FACE_OVAL clip boundary so blurred blush/bronzer halos never spill onto hair/backdrop
  const faceCenterAnchor = pt(landmarks, 4, width, height);
  const faceOvalPts: Point[] = FACE_OVAL.reduce<Point[]>((acc, idx) => {
    if (landmarks[idx]) {
      const p = pt(landmarks, idx, width, height);
      acc.push({
        x: faceCenterAnchor.x + (p.x - faceCenterAnchor.x) * 0.985,
        y: faceCenterAnchor.y + (p.y - faceCenterAnchor.y) * 0.985,
      });
    }
    return acc;
  }, []);

  // =========================================================================
  // 1. DIFFUSED BRONZER & SCULPTED CONTOUR (Clipped to FACE_OVAL)
  // =========================================================================
  ctx.save();
  if (faceOvalPts.length >= 12) {
    ctx.beginPath();
    traceSmoothLoop(ctx, faceOvalPts, true);
    ctx.clip();
  }

  if (z.blush > 0.02 && tp.bronzerOpacity > 0) {
    const bAlpha = clamp(tp.bronzerOpacity * 1.15 * lightingFactor * intensity * z.blush, 0, 0.62);
    for (const op of ['soft-light', 'multiply'] as const) {
      ctx.save();
      ctx.globalCompositeOperation = op;
      if ('filter' in ctx) ctx.filter = `blur(${softBlurPx}px)`;
      const opFactor = op === 'soft-light' ? 0.88 : 0.48;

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
        bAlpha * opFactor * 0.52
      );
      ctx.restore();
    }
  }

  if (z.blush > 0.02 && tp.contourOpacity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    if ('filter' in ctx) ctx.filter = `blur(${softBlurPx}px)`;
    const cAlpha = clamp(tp.contourOpacity * 1.16 * lightingFactor * intensity * z.blush, 0, 0.58);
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
        noseAlpha * 0.66 * Math.max(0.25, leftAlphaFade)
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
        noseAlpha * 0.66 * Math.max(0.25, rightAlphaFade)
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
        noseAlpha * 0.65,
        'medium'
      );
    }

    ctx.restore();
  }

  // =========================================================================
  // 2. MALAR CHEEKBONE & APPLE BLUSH (Clean Under-Eye Triangle, Zero Tear Trough)
  // =========================================================================
  if (z.blush > 0.02 && tp.blushOpacity > 0) {
    const isRichSkin = tier === 'deep' || tier === 'tan';
    const bAlpha = clamp(
      tp.blushOpacity * (isRichSkin ? 1.24 : 1.16) * lightingFactor * intensity * z.blush,
      0.24,
      isRichSkin ? 0.76 : 0.68
    );

    const lowerEyeY = (pt(landmarks, 145, width, height).y + pt(landmarks, 374, width, height).y) * 0.5;
    const noseMidAnchor = pt(landmarks, 195, width, height);
    const noseTipAnchor = pt(landmarks, 4, width, height);
    const minCheekY = lowerEyeY + faceSpan * 0.155;
    const maxCheekY = noseTipAnchor.y + faceSpan * 0.032;

    const getCheekTarget = (side: 'left' | 'right'): Point => {
      const apple = pt(landmarks, side === 'left' ? 50 : 280, width, height);
      const outerZygoma = pt(landmarks, side === 'left' ? 116 : 345, width, height);
      const midCheek = pt(landmarks, side === 'left' ? 205 : 425, width, height);

      let rawX: number;
      let rawY: number;
      if (r.blushStyle === 'high_igari' || r.blushStyle === 'sun_flushed' || r.blushStyle === 'undereye_nose') {
        // Upper malar cheek apple aligned horizontally with mid-nose/nostrils (below orbital bone)
        rawX = apple.x * 0.72 + midCheek.x * 0.28;
        rawY = apple.y * 0.6 + noseMidAnchor.y * 0.4 + faceSpan * 0.028;
      } else if (r.blushStyle === 'lifted_cheek' || r.blushStyle === 'bronzed_drape' || r.blushStyle === 'hollow_contour') {
        // Outer cheekbone sweeping up toward mid-ear/temple
        rawX = apple.x * 0.42 + outerZygoma.x * 0.58;
        rawY = apple.y * 0.58 + outerZygoma.y * 0.42 + faceSpan * 0.015;
      } else {
        // Balanced cheekbone sweep
        rawX = apple.x * 0.6 + outerZygoma.x * 0.4;
        rawY = apple.y * 0.65 + outerZygoma.y * 0.35 + faceSpan * 0.018;
      }

      return {
        x: rawX,
        y: clamp(rawY, minCheekY, maxCheekY),
      };
    };

    const isEditorialFlush =
      r.blushStyle === 'sun_flushed' || r.blushStyle === 'high_igari' || r.blushStyle === 'undereye_nose';
    const rxBase = faceSpan * (isEditorialFlush ? 0.22 : 0.205);
    const ryBase = faceSpan * (isEditorialFlush ? 0.095 : 0.09);

    const blushPasses: Array<{ op: GlobalCompositeOperation; weight: number }> = isRichSkin
      ? [
          { op: 'source-over', weight: 0.88 },
          { op: 'overlay', weight: 0.42 },
        ]
      : [
          { op: 'source-over', weight: 0.56 },
          { op: 'multiply', weight: 0.52 },
        ];

    for (const { op, weight } of blushPasses) {
      ctx.save();
      ctx.globalCompositeOperation = op;
      if ('filter' in ctx) ctx.filter = `blur(${Math.max(20, blushBlurPx)}px)`;
      const passAlpha = bAlpha * weight;

      if (leftAlphaFade > 0.02) {
        const lc = getCheekTarget('left');
        fillSoftRadialEllipse(
          ctx,
          lc.x,
          lc.y,
          rxBase * leftScale,
          ryBase,
          isEditorialFlush ? -0.14 : -0.34,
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
          isEditorialFlush ? 0.14 : 0.34,
          tp.blushColor,
          passAlpha * rightAlphaFade
        );
      }

      // Nose-bridge & nose-tip flush (vibrant Igari/Sunlit Berry bridge sweep, cute Douyin nose-tip dab)
      if (r.blushStyle === 'high_igari' || r.blushStyle === 'sun_flushed') {
        fillSoftRadialEllipse(
          ctx,
          noseMidAnchor.x,
          noseMidAnchor.y + faceSpan * 0.02,
          faceSpan * 0.16,
          faceSpan * 0.062,
          0,
          tp.blushColor,
          passAlpha * 0.85
        );
      }
      const noseDabScale =
        r.blushStyle === 'undereye_nose'
          ? 0.78
          : r.blushStyle === 'high_igari' || r.blushStyle === 'sun_flushed'
          ? 0.72
          : 0.24;
      fillSoftRadialEllipse(
        ctx,
        noseTipAnchor.x,
        noseTipAnchor.y - faceSpan * 0.01,
        faceSpan * 0.1,
        faceSpan * 0.056,
        0,
        tp.blushColor,
        passAlpha * noseDabScale
      );
      ctx.restore();
    }
  }

  // Sunlit Micro-Freckles across nose bridge & upper cheek apples (below orbital bone)
  if (z.blush > 0.15 && r.fauxFreckles) {
    ctx.save();
    ctx.globalCompositeOperation = tier === 'deep' ? 'source-over' : 'multiply';
    const noseMid = pt(landmarks, 195, width, height);
    const lAnchor = pt(landmarks, 50, width, height);
    const rAnchor = pt(landmarks, 280, width, height);
    const freckleRadius = clamp(faceSpan * 0.0046, 1.5, 2.8);
    for (const { p, fade } of [
      { p: { x: noseMid.x, y: noseMid.y + faceSpan * 0.03 }, fade: 1 },
      { p: { x: lAnchor.x, y: lAnchor.y - faceSpan * 0.01 }, fade: leftAlphaFade },
      { p: { x: rAnchor.x, y: rAnchor.y - faceSpan * 0.01 }, fade: rightAlphaFade },
    ]) {
      if (fade <= 0.05) continue;
      for (const [dx, dy, op] of FRECKLE_SEEDS) {
        fillSoftRadialEllipse(
          ctx,
          p.x + dx * faceSpan,
          p.y + dy * faceSpan,
          freckleRadius,
          freckleRadius,
          0,
          tier === 'deep' ? '#240E07' : '#5E3323',
          clamp(op * 1.45 * intensity * z.blush * fade, 0.15, 0.58),
          'tight'
        );
      }
    }
    ctx.restore();
  }

  // Pearl Specular Highlights (screen blend across cheekbones, nose bridge, tip & Cupid's bow)
  if (z.blush > 0.02 && tp.highlightIntensity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if ('filter' in ctx) ctx.filter = 'blur(10px)';
    const hAlpha = clamp(
      (tier === 'deep' ? 0.52 : tier === 'tan' ? 0.45 : 0.36) *
        tp.highlightIntensity *
        lightingFactor *
        intensity *
        z.blush,
      0,
      0.62
    );
    const noseBridge = pt(landmarks, 197, width, height);
    const noseTip = pt(landmarks, 4, width, height);
    const cupidsBow = pt(landmarks, 0, width, height);

    fillSoftRadialEllipse(ctx, noseBridge.x, noseBridge.y, faceSpan * 0.026, faceSpan * 0.09, 0, tp.highlightTint, hAlpha * 0.88);
    fillSoftRadialEllipse(ctx, noseTip.x, noseTip.y, faceSpan * 0.034, faceSpan * 0.03, 0, tp.highlightTint, hAlpha * 1.12);
    fillSoftRadialEllipse(ctx, cupidsBow.x, cupidsBow.y - faceSpan * 0.008, faceSpan * 0.04, faceSpan * 0.016, 0, tp.highlightTint, hAlpha * 0.78);

    if (leftAlphaFade > 0.02) {
      const lHigh = pt(landmarks, 117, width, height);
      fillSoftRadialEllipse(
        ctx,
        lHigh.x - faceSpan * 0.01 * leftScale,
        lHigh.y + faceSpan * 0.012,
        faceSpan * 0.115 * leftScale,
        faceSpan * 0.042,
        -0.34,
        tp.highlightTint,
        hAlpha * leftAlphaFade
      );
    }
    if (rightAlphaFade > 0.02) {
      const rHigh = pt(landmarks, 346, width, height);
      fillSoftRadialEllipse(
        ctx,
        rHigh.x + faceSpan * 0.01 * rightScale,
        rHigh.y + faceSpan * 0.012,
        faceSpan * 0.115 * rightScale,
        faceSpan * 0.042,
        0.34,
        tp.highlightTint,
        hAlpha * rightAlphaFade
      );
    }
    ctx.restore();
  }

  // End FACE_OVAL clip for bronzer, contour, blush, freckles & cheek highlights
  ctx.restore();

  // Sculpted Anchored Brow Tint (strictly inside real eyebrow landmarks)
  if (z.brows > 0.02 && r.browIntensity > 0) {
    const browTintAlpha = clamp(
      (0.18 + 0.34 * r.browIntensity) * intensity * z.brows,
      0.14,
      0.46
    );
    const browTintColor = tier === 'fair' ? '#4F392E' : tier === 'deep' ? '#1B110E' : '#36241C';

    const drawAnchoredBrow = (browIds: number[], alphaFade: number) => {
      if (alphaFade <= 0.05) return;
      const pts = browIds.map((i) => pt(landmarks, i, width, height));
      ctx.save();
      ctx.beginPath();
      traceSmoothLoop(ctx, pts);
      ctx.clip();
      if ('filter' in ctx) ctx.filter = `blur(${Math.max(2, Math.round(faceSpan * 0.009))}px)`;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = hexToRgba(browTintColor, browTintAlpha * 0.58 * alphaFade);
      ctx.fillRect(0, 0, width, height);

      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = hexToRgba(browTintColor, browTintAlpha * 0.65 * alphaFade);
      ctx.fillRect(0, 0, width, height);

      if (r.browFeathered) {
        ctx.strokeStyle = hexToRgba('#1C120E', clamp(browTintAlpha * 0.78 * alphaFade, 0.1, 0.34));
        ctx.lineWidth = clamp(faceSpan * 0.0035, 0.7, 1.35);
        ctx.lineCap = 'round';
        for (let idx = 0; idx < 5; idx++) {
          const topPt = pts[idx];
          const botPt = pts[9 - idx];
          if (!topPt || !botPt) continue;
          ctx.beginPath();
          ctx.moveTo(botPt.x, botPt.y);
          ctx.lineTo(topPt.x, topPt.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    drawAnchoredBrow(LEFT_BROW, leftAlphaFade);
    drawAnchoredBrow(RIGHT_BROW, rightAlphaFade);
  }

  // =========================================================================
  // 3. DISTINCT GRADIENT EYESHADOW (Copper-Bronze / Oxblood / Charcoal / Icy Frost)
  // =========================================================================
  if (z.eyes > 0.02 && tp.eyeshadowOpacity > 0) {
    const isRichSkin = tier === 'deep' || tier === 'tan';
    const isTempleWingShadow =
      r.linerStyle === 'siren_fox' || r.linerStyle === 'classic_black_wing';

    const drawEyeSocket = (
      socketIds: number[],
      apertureIds: number[],
      outerIdx: number,
      innerIdx: number,
      creaseIdx: number,
      lidCenterIdx: number,
      lowerIds: number[],
      outDirX: number,
      sideVis: number,
      alphaFade: number
    ) => {
      if (alphaFade <= 0.02) return;
      const eyeCenter = pt(landmarks, lidCenterIdx, width, height);
      const paddedSocketPts = socketIds.map((i) => {
        const p = pt(landmarks, i, width, height);
        const expand = isTempleWingShadow ? 1.28 : 1.2;
        return {
          x: eyeCenter.x + (p.x - eyeCenter.x) * expand,
          y: eyeCenter.y + (p.y - eyeCenter.y) * expand,
        };
      });

      ctx.save();
      ctx.beginPath();
      traceSmoothLoop(ctx, paddedSocketPts);
      traceSmoothLoop(ctx, apertureIds.map((i) => pt(landmarks, i, width, height)));
      ctx.clip('evenodd');

      if ('filter' in ctx) ctx.filter = `blur(${Math.max(8, eyeBlurPx)}px)`;

      const outP = pt(landmarks, outerIdx, width, height);
      const inP = pt(landmarks, innerIdx, width, height);
      const creaseP = pt(landmarks, creaseIdx, width, height);
      const lidP = pt(landmarks, lidCenterIdx, width, height);

      const sAlpha = clamp(
        tp.eyeshadowOpacity * (isRichSkin ? 1.05 : 0.96) * lightingFactor * intensity * z.eyes * alphaFade,
        0,
        0.86
      );

      if (r.eyeshadowIcyWash) {
        // Metallic icy-silver / frosted pearl across the entire mobile lid
        ctx.globalCompositeOperation = 'source-over';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + creaseP.x) * 0.5,
          (lidP.y + creaseP.y) * 0.5,
          faceSpan * 0.16 * sideVis,
          faceSpan * 0.082,
          0,
          tp.eyeshadowLidColor,
          sAlpha * (isRichSkin ? 0.58 : 0.48),
          'wide'
        );
        ctx.globalCompositeOperation = 'screen';
        fillSoftRadialEllipse(
          ctx,
          lidP.x,
          lidP.y - faceSpan * 0.008,
          faceSpan * 0.145 * sideVis,
          faceSpan * 0.068,
          0,
          tp.eyeshadowLidColor,
          sAlpha * 0.85,
          'wide'
        );
      } else {
        // Rich copper-bronze, cherry-rose, burgundy, or charcoal mobile lid wash
        ctx.globalCompositeOperation = 'source-over';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + creaseP.x) * 0.5,
          (lidP.y + creaseP.y) * 0.5,
          faceSpan * 0.16 * sideVis,
          faceSpan * 0.082,
          0,
          tp.eyeshadowLidColor,
          sAlpha * (isRichSkin ? 0.76 : 0.52),
          'wide'
        );
        ctx.globalCompositeOperation = isRichSkin ? 'overlay' : 'multiply';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + creaseP.x) * 0.5,
          (lidP.y + creaseP.y) * 0.5,
          faceSpan * 0.155 * sideVis,
          faceSpan * 0.08,
          0,
          tp.eyeshadowLidColor,
          sAlpha * (isRichSkin ? 0.44 : 0.58),
          'wide'
        );
      }

      // Outer-V smoky crease sweep (pulled diagonally toward temple on Siren / Thai Glam)
      const outerCreaseX =
        (outP.x + creaseP.x) * 0.52 + (isTempleWingShadow ? outDirX * faceSpan * 0.045 * sideVis : 0);
      const outerCreaseY =
        (outP.y + creaseP.y) * 0.5 - (isTempleWingShadow ? faceSpan * 0.018 : 0);

      ctx.globalCompositeOperation = 'source-over';
      fillSoftRadialEllipse(
        ctx,
        outerCreaseX,
        outerCreaseY,
        faceSpan * 0.155 * sideVis,
        faceSpan * 0.08,
        outDirX * -0.22,
        tp.eyeshadowCreaseColor,
        sAlpha * (isRichSkin ? 0.65 : 0.55),
        'wide'
      );
      ctx.globalCompositeOperation = 'multiply';
      fillSoftRadialEllipse(
        ctx,
        outerCreaseX,
        outerCreaseY,
        faceSpan * 0.145 * sideVis,
        faceSpan * 0.075,
        outDirX * -0.22,
        tp.eyeshadowCreaseColor,
        sAlpha * 0.65,
        'wide'
      );

      // Visible champagne-gold / icy-pearl lid shimmer (screen blend)
      if (r.eyeshadowShimmer) {
        ctx.globalCompositeOperation = 'screen';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + inP.x * 0.3) / 1.3,
          lidP.y - faceSpan * 0.008,
          faceSpan * 0.095 * sideVis,
          faceSpan * 0.045,
          0,
          tp.highlightTint,
          clamp((isRichSkin ? 0.62 : 0.52) * intensity * z.eyes * alphaFade, 0, 0.72),
          'wide'
        );
      }

      ctx.restore();

      // Smoky lower-lash outer sweep
      if (r.eyeshadowSmokyLower) {
        ctx.save();
        ctx.globalCompositeOperation = isRichSkin ? 'source-over' : 'multiply';
        if ('filter' in ctx) ctx.filter = `blur(${Math.max(4, Math.round(eyeBlurPx * 0.72))}px)`;
        const lowerPts = lowerIds.slice(3, 8).map((i) => pt(landmarks, i, width, height));
        drawSoftRibbon(
          ctx,
          lowerPts,
          faceSpan * 0.026 * sideVis,
          faceSpan * 0.017,
          tp.eyeshadowCreaseColor,
          sAlpha * (isRichSkin ? 0.58 : 0.55)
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
      -1,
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
      1,
      rightScale,
      rightAlphaFade
    );
  }

  // =========================================================================
  // 4. TAPERED WINGED EYELINER & WISPY / DOUYIN CLUSTER LASHES
  // =========================================================================
  const leftUpperPts = LEFT_EYE_UPPER.map((i) => pt(landmarks, i, width, height));
  const rightUpperPts = RIGHT_EYE_UPPER.map((i) => pt(landmarks, i, width, height));
  const leftLowerPts = LEFT_EYE_LOWER.map((i) => pt(landmarks, i, width, height));
  const rightLowerPts = RIGHT_EYE_LOWER.map((i) => pt(landmarks, i, width, height));

  if (z.eyes > 0.02 && r.linerStyle !== 'none' && r.linerOpacity > 0) {
    const drawSideLiner = (
      upperPts: Point[],
      lowerPts: Point[],
      outP: Point,
      inP: Point,
      eyeW: number,
      dirX: number,
      sideVis: number,
      alphaFade: number
    ) => {
      if (alphaFade <= 0.02) return;
      ctx.save();
      const lColor = hexToRgba(
        r.linerColor,
        clamp(r.linerOpacity * 0.94 * intensity * z.eyes * alphaFade, 0, 0.96)
      );
      const isFoxCatWing =
        r.linerStyle === 'siren_fox' ||
        r.linerStyle === 'classic_black_wing' ||
        r.linerStyle === 'espresso_wash';
      const basePx = clamp(
        faceSpan *
          (isFoxCatWing
            ? 0.0115
            : r.linerStyle === 'subtle_tightline' || r.linerStyle === 'soft_lash'
            ? 0.0062
            : 0.009),
        1.0,
        3.6
      );
      const innerPx = Math.max(0.75, basePx * 0.45);
      const seatedPts = computeSeatedEyeRim(upperPts, lowerPts, eyeW);
      const seatedIn = seatedPts[0];
      const seatedOut = seatedPts[seatedPts.length - 1];

      // Tightline hugging the true upper eyelid margin
      drawTaperedHairline(ctx, seatedPts, innerPx, basePx, lColor);

      if (r.linerStyle !== 'subtle_tightline' && r.linerStyle !== 'soft_lash') {
        const wingBase =
          r.linerStyle === 'siren_fox'
            ? eyeW * 0.46
            : r.linerStyle === 'classic_black_wing'
            ? eyeW * 0.4
            : r.linerStyle === 'espresso_wash'
            ? eyeW * 0.36
            : r.linerStyle === 'puppy'
            ? eyeW * 0.27
            : eyeW * 0.28;

        const wingLen = wingBase * clamp(sideVis, 0.25, 1.15);
        const wingTiltY =
          r.linerStyle === 'puppy'
            ? eyeW * 0.075
            : r.linerStyle === 'siren_fox'
            ? -eyeW * 0.23
            : r.linerStyle === 'classic_black_wing' || r.linerStyle === 'espresso_wash'
            ? -eyeW * 0.18
            : -eyeW * 0.12;

        const tipX = seatedOut.x + dirX * wingLen;
        const tipY = seatedOut.y + wingTiltY;
        const baseStart = seatedPts[Math.max(0, seatedPts.length - 3)];
        // Crisp filled wing polygon tapering from outer lash rim to razor point
        ctx.fillStyle = lColor;
        ctx.beginPath();
        ctx.moveTo(baseStart.x, baseStart.y - basePx * 0.52);
        ctx.quadraticCurveTo(
          seatedOut.x + dirX * wingLen * 0.45,
          seatedOut.y + wingTiltY * 0.42 - basePx * 0.24,
          tipX,
          tipY
        );
        ctx.quadraticCurveTo(
          seatedOut.x + dirX * wingLen * 0.48,
          seatedOut.y + wingTiltY * 0.36 + basePx * 0.42,
          seatedOut.x - dirX * basePx * 0.2,
          seatedOut.y + basePx * 0.46
        );
        ctx.closePath();
        ctx.fill();
      }

      // Sharp inner-corner fox-eye point (Dark Siren, Thai Editorial Glam, Espresso Latte, Cherry Cola, Dark Romantic)
      if (isFoxCatWing || r.linerStyle === 'winged_brown_black') {
        const innerWingLen =
          r.linerStyle === 'siren_fox'
            ? eyeW * 0.17
            : r.linerStyle === 'classic_black_wing' || r.linerStyle === 'espresso_wash'
            ? eyeW * 0.145
            : eyeW * 0.1;
        const beakTipX = seatedIn.x - dirX * innerWingLen * sideVis;
        const beakTipY =
          seatedIn.y + eyeW * (r.linerStyle === 'siren_fox' ? 0.056 : 0.044);
        drawTaperedVSpike(
          ctx,
          seatedIn.x + dirX * basePx * 0.15,
          seatedIn.y,
          (seatedIn.x + beakTipX) * 0.5,
          (seatedIn.y + beakTipY) * 0.5,
          beakTipX,
          beakTipY,
          clamp(basePx * 0.92, 1.2, 2.8),
          0.3,
          lColor
        );
      }
      void outP;
      void inP;
      ctx.restore();
    };

    drawSideLiner(
      leftUpperPts,
      leftLowerPts,
      leftOuter,
      leftInner,
      leftEyeWidth,
      -1,
      leftScale,
      leftAlphaFade
    );
    drawSideLiner(
      rightUpperPts,
      rightLowerPts,
      rightOuter,
      rightInner,
      rightEyeWidth,
      1,
      rightScale,
      rightAlphaFade
    );
  }

  if (z.eyes > 0.02) {
    drawClusterLashes(
      ctx,
      leftUpperPts,
      leftLowerPts,
      'left',
      leftEyeWidth,
      r.lashStyle,
      r.lashIntensity * intensity * z.eyes,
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
      r.lashIntensity * intensity * z.eyes,
      rightScale,
      rightAlphaFade
    );

    if (r.aegyoSalShimmer) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const shimmerAlpha = clamp(
        (tier === 'deep' || tier === 'tan' ? 0.68 : 0.56) * intensity * z.eyes,
        0,
        0.78
      );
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
      ctx.globalCompositeOperation = 'screen';
      const sAlpha = clamp(
        (tier === 'deep' || tier === 'tan' ? 0.82 : 0.75) * intensity * z.eyes,
        0,
        0.9
      );
      if (leftAlphaFade > 0.05) {
        fillSoftRadialEllipse(ctx, leftInner.x, leftInner.y, faceSpan * 0.052, faceSpan * 0.038, 0, tp.highlightTint, sAlpha * leftAlphaFade);
      }
      if (rightAlphaFade > 0.05) {
        fillSoftRadialEllipse(ctx, rightInner.x, rightInner.y, faceSpan * 0.052, faceSpan * 0.038, 0, tp.highlightTint, sAlpha * rightAlphaFade);
      }
      ctx.restore();
    }
  }

  // =========================================================================
  // 5. SOFT-SMUDGED TIKTOK 3-STEP LIP COMBO (Texture-Preserving, Zero Wireframe)
  // =========================================================================
  if (z.lips > 0.02) {
    ctx.save();
    const isRichSkin = tier === 'deep' || tier === 'tan';
    const outerLipPts = LIPS_OUTER.map((i) => pt(landmarks, i, width, height));
    const innerLipPts = LIPS_INNER.map((i) => pt(landmarks, i, width, height));
    const lipCenter = pt(landmarks, 14, width, height);
    const upperSeam = pt(landmarks, 13, width, height);
    const lowerLip = pt(landmarks, 17, width, height);
    const cupidsBow = pt(landmarks, 0, width, height);
    const leftCorner = pt(landmarks, 61, width, height);
    const rightCorner = pt(landmarks, 291, width, height);
    const lipHalfW = Math.max(
      12,
      Math.hypot(rightCorner.x - leftCorner.x, rightCorner.y - leftCorner.y) * 0.5
    );
    const lipHeight = Math.max(8, lowerLip.y - cupidsBow.y);

    // Subtle anatomical overline at Cupid's bow & lower center while hugging mouth corners
    const overlineMult =
      look.key === 'thai_glam' || look.key === 'siren' || look.key === 'cherry_cola'
        ? 0.011
        : look.key === 'clean_girl'
        ? 0.004
        : 0.008;
    const sculptedOuterLipPts = LIPS_OUTER.map((idx, k) => {
      const p = outerLipPts[k];
      const isCorner = idx === 61 || idx === 291;
      const isCupidsPeakOrCenter = idx === 37 || idx === 0 || idx === 267;
      const isBottomCenter = idx === 84 || idx === 17 || idx === 314;
      const dx = p.x - lipCenter.x;
      const dy = p.y - lipCenter.y;
      const len = Math.hypot(dx, dy) || 1;
      const weight = isCorner ? 0.12 : isCupidsPeakOrCenter || isBottomCenter ? 1.15 : 0.62;
      const expand = Math.max(0.4, faceSpan * overlineMult * weight);
      return { x: p.x + (dx / len) * expand, y: p.y + (dy / len) * expand };
    });

    // Clip everything inside outer lip contour (excluding inner mouth opening)
    ctx.beginPath();
    traceSmoothLoop(ctx, sculptedOuterLipPts, true);
    traceSmoothLoop(ctx, innerLipPts, true);
    ctx.clip('evenodd');

    const isVelvetLook = r.lipStyle === 'vampy_velvet';
    const isSheerCleanGirl = look.key === 'clean_girl';
    const isBittenCore =
      r.lipStyle === 'gradient_jelly' ||
      r.lipStyle === 'bitten_stain' ||
      r.lipStyle === 'juicy_balm';

    // STEP 2A: Texture-Preserving Multi-Tone Base Tint (multiply + soft-light; capped source-over on rich skin)
    const baseMultiplyAlpha = isSheerCleanGirl
      ? clamp(tp.lipOpacity * 0.56 * intensity * z.lips, 0.22, 0.42)
      : isVelvetLook
      ? clamp(tp.lipOpacity * 0.78 * intensity * z.lips, 0.44, 0.68)
      : clamp(tp.lipOpacity * 0.66 * intensity * z.lips, 0.34, 0.58);

    const baseSoftLightAlpha = isSheerCleanGirl
      ? clamp(tp.lipOpacity * 0.45 * intensity * z.lips, 0.18, 0.36)
      : clamp(tp.lipOpacity * 0.62 * intensity * z.lips, 0.28, 0.52);

    ctx.save();
    if ('filter' in ctx) ctx.filter = 'blur(1.5px)';

    if (isRichSkin) {
      // Gentle translucent veil capped at 0.35-0.44 on tan/deep skin so natural lip creases remain visible
      const richVeilAlpha = clamp(
        tp.lipOpacity * (tier === 'deep' ? 0.54 : 0.48) * intensity * z.lips,
        0.24,
        tier === 'deep' ? 0.44 : 0.38
      );
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = hexToRgba(tp.lipColor, richVeilAlpha);
      ctx.fillRect(0, 0, width, height);
    }

    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = hexToRgba(tp.lipColor, baseMultiplyAlpha);
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = hexToRgba(tp.lipColor, baseSoftLightAlpha);
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // STEP 1: Soft, Inward-Fading Blurred Lip Liner Band (blur(4px), multiply blend, ZERO sharp stroke)
    const linerOpacity = isSheerCleanGirl
      ? clamp(0.58 * intensity * z.lips, 0.32, 0.65)
      : clamp((0.68 + 0.12 * tp.lipOpacity) * intensity * z.lips, 0.58, 0.8);
    const linerBandRx = clamp(faceSpan * (isSheerCleanGirl ? 0.011 : 0.015), 2.4, 5.8);
    const linerBandRy = clamp(linerBandRx * 0.86, 2.0, 5.0);
    const closedPerimeterPts = [...sculptedOuterLipPts, sculptedOuterLipPts[0]];

    ctx.save();
    if ('filter' in ctx) ctx.filter = 'blur(4px)';
    ctx.globalCompositeOperation = 'multiply';
    drawSoftRibbon(
      ctx,
      closedPerimeterPts,
      linerBandRx,
      linerBandRy,
      tp.lipLinerColor,
      linerOpacity,
      'wide'
    );

    if (isRichSkin) {
      // Subtle translucent warmth on deep/tan lip perimeter while keeping blurred edge & creases intact
      ctx.globalCompositeOperation = 'source-over';
      drawSoftRibbon(
        ctx,
        closedPerimeterPts,
        linerBandRx * 0.88,
        linerBandRy * 0.82,
        tp.lipLinerColor,
        clamp(linerOpacity * 0.44, 0.22, 0.38),
        'wide'
      );
      ctx.globalCompositeOperation = 'multiply';
    }

    // Slightly thicker blurred liner at Cupid's bow & lower center lip + shaded mouth corners
    if (!isSheerCleanGirl) {
      drawSoftRibbon(
        ctx,
        [3, 4, 5, 6, 7].map((i) => sculptedOuterLipPts[i]),
        linerBandRx * 1.18,
        linerBandRy * 1.08,
        tp.lipLinerColor,
        clamp(linerOpacity * 0.78, 0.45, 0.74),
        'wide'
      );
      drawSoftRibbon(
        ctx,
        [14, 15, 16].map((i) => sculptedOuterLipPts[i]),
        linerBandRx * 1.22,
        linerBandRy * 1.1,
        tp.lipLinerColor,
        clamp(linerOpacity * 0.76, 0.45, 0.72),
        'wide'
      );
    }

    const leftInnerCorner = pt(landmarks, 78, width, height);
    const rightInnerCorner = pt(landmarks, 308, width, height);
    const cornerAlpha = clamp(linerOpacity * 0.68, 0.28, 0.65);
    fillSoftRadialEllipse(
      ctx,
      leftCorner.x * 0.65 + leftInnerCorner.x * 0.35,
      (leftCorner.y + leftInnerCorner.y) * 0.5,
      lipHalfW * 0.28,
      lipHeight * 0.34,
      0.1,
      tp.lipLinerColor,
      cornerAlpha,
      'wide'
    );
    fillSoftRadialEllipse(
      ctx,
      rightCorner.x * 0.65 + rightInnerCorner.x * 0.35,
      (rightCorner.y + rightInnerCorner.y) * 0.5,
      lipHalfW * 0.28,
      lipHeight * 0.34,
      -0.1,
      tp.lipLinerColor,
      cornerAlpha,
      'wide'
    );
    ctx.restore();

    // STEP 2B: Contrasting Inner Center Tint Across Both Upper & Lower Lips (Blended via multiply + soft-light)
    const centerColor = tp.lipCenterColor || tp.lipColor;
    const centerMultAlpha = isVelvetLook
      ? clamp(0.46 * intensity * z.lips, 0.24, 0.52)
      : isSheerCleanGirl
      ? clamp(0.36 * intensity * z.lips, 0.2, 0.42)
      : clamp((0.52 + 0.14 * tp.lipOpacity) * intensity * z.lips, 0.36, 0.68);

    const upperCenterPts: Point[] = [
      pt(landmarks, 80, width, height),
      pt(landmarks, 81, width, height),
      pt(landmarks, 82, width, height),
      upperSeam,
      pt(landmarks, 312, width, height),
      pt(landmarks, 311, width, height),
      pt(landmarks, 310, width, height),
      {
        x: pt(landmarks, 269, width, height).x * 0.45 + pt(landmarks, 310, width, height).x * 0.55,
        y: pt(landmarks, 269, width, height).y * 0.45 + pt(landmarks, 310, width, height).y * 0.55,
      },
      {
        x: pt(landmarks, 267, width, height).x * 0.48 + pt(landmarks, 312, width, height).x * 0.52,
        y: pt(landmarks, 267, width, height).y * 0.48 + pt(landmarks, 312, width, height).y * 0.52,
      },
      {
        x: cupidsBow.x * 0.45 + upperSeam.x * 0.55,
        y: cupidsBow.y * 0.45 + upperSeam.y * 0.55,
      },
      {
        x: pt(landmarks, 37, width, height).x * 0.48 + pt(landmarks, 82, width, height).x * 0.52,
        y: pt(landmarks, 37, width, height).y * 0.48 + pt(landmarks, 82, width, height).y * 0.52,
      },
      {
        x: pt(landmarks, 39, width, height).x * 0.45 + pt(landmarks, 80, width, height).x * 0.55,
        y: pt(landmarks, 39, width, height).y * 0.45 + pt(landmarks, 80, width, height).y * 0.55,
      },
    ];
    const lowerCenterPts: Point[] = [
      pt(landmarks, 88, width, height),
      pt(landmarks, 178, width, height),
      pt(landmarks, 87, width, height),
      lipCenter,
      pt(landmarks, 317, width, height),
      pt(landmarks, 402, width, height),
      pt(landmarks, 318, width, height),
      {
        x: pt(landmarks, 321, width, height).x * 0.46 + pt(landmarks, 318, width, height).x * 0.54,
        y: pt(landmarks, 321, width, height).y * 0.46 + pt(landmarks, 318, width, height).y * 0.54,
      },
      {
        x: pt(landmarks, 314, width, height).x * 0.55 + pt(landmarks, 317, width, height).x * 0.45,
        y: pt(landmarks, 314, width, height).y * 0.55 + pt(landmarks, 317, width, height).y * 0.45,
      },
      {
        x: lowerLip.x * 0.56 + lipCenter.x * 0.44,
        y: lowerLip.y * 0.56 + lipCenter.y * 0.44,
      },
      {
        x: pt(landmarks, 84, width, height).x * 0.55 + pt(landmarks, 87, width, height).x * 0.45,
        y: pt(landmarks, 84, width, height).y * 0.55 + pt(landmarks, 87, width, height).y * 0.45,
      },
      {
        x: pt(landmarks, 91, width, height).x * 0.46 + pt(landmarks, 88, width, height).x * 0.54,
        y: pt(landmarks, 91, width, height).y * 0.46 + pt(landmarks, 88, width, height).y * 0.54,
      },
    ];

    ctx.save();
    if ('filter' in ctx) ctx.filter = `blur(${clamp(faceSpan * 0.018, 3.5, 8)}px)`;

    if (isRichSkin && !isVelvetLook) {
      // Capped translucent tint so lighter ombre centers stay distinguishable on tan/deep lips
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = hexToRgba(centerColor, clamp(centerMultAlpha * 0.62, 0.24, 0.42));
      ctx.beginPath();
      traceSmoothLoop(ctx, upperCenterPts, true);
      ctx.fill();
      ctx.beginPath();
      traceSmoothLoop(ctx, lowerCenterPts, true);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = hexToRgba(centerColor, centerMultAlpha);
    ctx.beginPath();
    traceSmoothLoop(ctx, upperCenterPts, true);
    ctx.fill();
    ctx.beginPath();
    traceSmoothLoop(ctx, lowerCenterPts, true);
    ctx.fill();

    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = hexToRgba(centerColor, clamp(centerMultAlpha * 0.72, 0.24, 0.48));
    ctx.beginPath();
    traceSmoothLoop(ctx, upperCenterPts, true);
    ctx.fill();
    ctx.beginPath();
    traceSmoothLoop(ctx, lowerCenterPts, true);
    ctx.fill();

    if (isBittenCore) {
      ctx.globalCompositeOperation = isRichSkin ? 'overlay' : 'multiply';
      fillSoftRadialEllipse(
        ctx,
        lipCenter.x,
        (upperSeam.y + lipCenter.y) * 0.5,
        lipHalfW * 0.58,
        lipHeight * 0.28,
        0,
        centerColor,
        clamp(centerMultAlpha * 0.62, 0.22, 0.48),
        'wide'
      );
    }
    ctx.restore();

    // STEP 3: Natural Soft Screen-Blended Lip Gloss Highlights (blur(2.5px), zero sharp painted streaks)
    if (r.lipGloss >= 0.7) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if ('filter' in ctx) ctx.filter = 'blur(2.5px)';
      const maxGloss = isRichSkin ? 0.62 : 0.58;
      const shine = clamp(maxGloss * r.lipGloss * intensity * z.lips, 0.24, maxGloss);

      // Soft curved gloss cushion across the fullness of the lower lip pad
      const lowArchPts = [88, 178, 87, 14, 317, 402, 318].map((idx, i) => {
        const innerP = pt(landmarks, idx, width, height);
        const outerIdx = [91, 181, 84, 17, 314, 405, 321][i];
        const outerP = pt(landmarks, outerIdx, width, height);
        return {
          x: innerP.x * 0.55 + outerP.x * 0.45,
          y: innerP.y * 0.55 + outerP.y * 0.45,
        };
      });

      drawSoftRibbon(
        ctx,
        lowArchPts.slice(1, 6),
        lipHalfW * 0.16,
        lipHeight * 0.14,
        tp.lipGlossTint,
        shine * 0.82,
        'wide'
      );

      // Soft lower lip pillow highlight
      const lowerPadY = lipCenter.y + (lowerLip.y - lipCenter.y) * 0.46;
      fillSoftRadialEllipse(
        ctx,
        lipCenter.x - lipHalfW * 0.18,
        lowerPadY,
        lipHalfW * 0.22,
        lipHeight * 0.13,
        -0.08,
        '#FFFFFF',
        shine * 0.68,
        'wide'
      );
      fillSoftRadialEllipse(
        ctx,
        lipCenter.x + lipHalfW * 0.18,
        lowerPadY,
        lipHalfW * 0.22,
        lipHeight * 0.13,
        0.08,
        '#FFFFFF',
        shine * 0.64,
        'wide'
      );

      // Soft Cupid's bow peak highlights
      const leftPeak = pt(landmarks, 37, width, height);
      const rightPeak = pt(landmarks, 267, width, height);
      fillSoftRadialEllipse(
        ctx,
        leftPeak.x,
        leftPeak.y + lipHeight * 0.12,
        lipHalfW * 0.15,
        lipHeight * 0.09,
        -0.16,
        '#FFFFFF',
        shine * 0.62,
        'wide'
      );
      fillSoftRadialEllipse(
        ctx,
        rightPeak.x,
        rightPeak.y + lipHeight * 0.12,
        lipHalfW * 0.15,
        lipHeight * 0.09,
        0.16,
        '#FFFFFF',
        shine * 0.62,
        'wide'
      );

      // Soft wet center seam sheen
      fillSoftRadialEllipse(
        ctx,
        lipCenter.x,
        (upperSeam.y + lipCenter.y) * 0.5,
        lipHalfW * 0.34,
        lipHeight * 0.075,
        0,
        tp.lipGlossTint,
        shine * 0.48,
        'wide'
      );
      ctx.restore();
    } else if (r.lipGloss > 0.1) {
      // Soft velvet-satin cushion dimension without vinyl glare
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if ('filter' in ctx) ctx.filter = 'blur(3.5px)';
      const satinAlpha = clamp(0.22 * intensity * z.lips, 0.08, 0.24);
      const lowerMoundY = lipCenter.y + (lowerLip.y - lipCenter.y) * 0.45;
      fillSoftRadialEllipse(
        ctx,
        lipCenter.x,
        lowerMoundY,
        lipHalfW * 0.42,
        lipHeight * 0.16,
        0,
        tp.lipGlossTint,
        satinAlpha,
        'wide'
      );
      ctx.restore();
    }

    ctx.restore();
  }

  ctx.restore();
}
