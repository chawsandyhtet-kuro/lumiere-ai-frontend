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
  eyeWidth: number,
  rollAngle = 0
): Point[] {
  const upperMid = upperPts[Math.floor(upperPts.length / 2)] || upperPts[0];
  const lowerMid = lowerPts[Math.floor(lowerPts.length / 2)] || lowerPts[0];
  const eyeHeight = Math.max(4, Math.hypot(lowerMid.x - upperMid.x, lowerMid.y - upperMid.y));
  const centerSeat = clamp(eyeHeight * 0.11, eyeWidth * 0.016, eyeWidth * 0.032);
  const cornerSeat = Math.max(0.6, eyeWidth * 0.008);
  // Downward normal relative to tilted eye line
  const normX = -Math.sin(rollAngle);
  const normY = Math.cos(rollAngle);

  return upperPts.map((p, idx) => {
    const t = upperPts.length > 1 ? idx / (upperPts.length - 1) : 0.5;
    const arch = Math.sin(Math.PI * t);
    const offset = cornerSeat + arch * centerSeat;
    return { x: p.x + normX * offset, y: p.y + normY * offset };
  });
}

function drawClusterLashes(
  ctx: CanvasRenderingContext2D,
  upperPts: Point[],
  lowerPts: Point[],
  side: 'left' | 'right',
  eyeWidth: number,
  rollAngle: number,
  lashStyle: MakeupLook['render']['lashStyle'],
  lashIntensity: number,
  sideVisScale: number,
  alphaFade: number
) {
  if (upperPts.length < 5 || alphaFade <= 0.02 || lashIntensity <= 0.05) return;

  const isLeft = side === 'left';
  const outDirX = isLeft ? -1 : 1;
  const cosR = Math.cos(rollAngle);
  const sinR = Math.sin(rollAngle);
  const rotVec = (dx: number, dy: number): Point => ({
    x: dx * cosR - dy * sinR,
    y: dx * sinR + dy * cosR,
  });

  // Seat tightline & all lash roots directly onto the true upper eyelid margin touching the iris/sclera
  const seatedUpperPts = computeSeatedEyeRim(upperPts, lowerPts, eyeWidth, rollAngle);
  const lowerOffset = Math.max(0.4, eyeWidth * 0.005);
  const seatedLowerPts = lowerPts.map((p) => ({
    x: p.x - sinR * lowerOffset,
    y: p.y + cosR * lowerOffset,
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
      const angle = Math.atan2(-1.0, outDirX * w.flare) + rollAngle;
      const len = eyeWidth * w.lenMul * clamp(sideVisScale, 0.45, 1.1);
      const tipX = p.x + Math.cos(angle) * len;
      const tipY = p.y + Math.sin(angle) * len;
      const ctrlOff = rotVec(outDirX * len * 0.12, len * 0.06);
      drawTaperedCurvedFiber(
        ctx,
        p.x,
        p.y,
        (p.x + tipX) * 0.5 + ctrlOff.x,
        (p.y + tipY) * 0.5 + ctrlOff.y,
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
      const angle = Math.atan2(1, outDirX * (0.45 + lt * 0.5)) + rollAngle;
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
    const baseColor = hexToRgba('#09090B', clamp(0.9 * alphaFade, 0.5, 0.94));
    const rootThick = clamp(eyeWidth * 0.032, 1.8, 4.0);
    drawTaperedHairline(ctx, seatedUpperPts, rootThick * 0.6, rootThick, baseColor);

    const spikeAlpha = clamp(0.92 * (0.72 + 0.28 * lashIntensity) * alphaFade, 0.55, 0.96);
    const spikeColor = hexToRgba('#09090B', spikeAlpha);
    const sideFiberColor = hexToRgba('#09090B', clamp(spikeAlpha * 0.85, 0.45, 0.9));
    const spikeRootW = clamp(eyeWidth * 0.054, 2.8, 6.2);
    const spikeTipW = clamp(eyeWidth * 0.005, 0.35, 0.75);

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
      const angle = Math.atan2(-1.0, outDirX * c.flare) + rollAngle;
      const len =
        eyeWidth * c.lenMul * (0.82 + 0.2 * lashIntensity) * clamp(sideVisScale, 0.45, 1.1);
      const tipX = p.x + Math.cos(angle) * len;
      const tipY = p.y + Math.sin(angle) * len;
      const ctrlOff = rotVec(outDirX * len * 0.08, len * 0.05);
      const ctrlX = (p.x + tipX) * 0.5 + ctrlOff.x;
      const ctrlY = (p.y + tipY) * 0.5 + ctrlOff.y;

      drawTaperedVSpike(ctx, p.x, p.y, ctrlX, ctrlY, tipX, tipY, spikeRootW, spikeTipW, spikeColor);

      const tangentDx = Math.cos(angle + Math.PI * 0.5);
      const tangentDy = Math.sin(angle + Math.PI * 0.5);
      const bendOff = rotVec(0, len * 0.04);
      for (const sSign of [-1, 1]) {
        const sRootX = p.x + tangentDx * spikeRootW * 0.52 * sSign;
        const sRootY = p.y + tangentDy * spikeRootW * 0.52 * sSign;
        drawTaperedCurvedFiber(
          ctx,
          sRootX,
          sRootY,
          (sRootX + tipX) * 0.5 + bendOff.x,
          (sRootY + tipY) * 0.5 + bendOff.y,
          tipX,
          tipY,
          clamp(eyeWidth * 0.013, 0.9, 1.8),
          sideFiberColor
        );
      }
    }

    const lowerAlpha = clamp(0.86 * (0.72 + 0.28 * lashIntensity) * alphaFade, 0.45, 0.9);
    const lowerColor = hexToRgba('#09090B', lowerAlpha);
    for (const lt of [0.46, 0.61, 0.76, 0.9]) {
      const p = samplePoint(seatedLowerPts, lt);
      const lLen = eyeWidth * 0.165 * (0.8 + 0.2 * lashIntensity) * clamp(sideVisScale, 0.45, 1.1);
      const angle = Math.atan2(1.0, outDirX * (0.18 + lt * 0.42)) + rollAngle;
      const tipX = p.x + Math.cos(angle) * lLen;
      const tipY = p.y + Math.sin(angle) * lLen;
      const ctrlOff = rotVec(0, -lLen * 0.06);
      drawTaperedVSpike(
        ctx,
        p.x,
        p.y,
        (p.x + tipX) * 0.5 + ctrlOff.x,
        (p.y + tipY) * 0.5 + ctrlOff.y,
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
      const angle = Math.atan2(-1.0, outDirX * c.flare) + rollAngle;
      const len =
        eyeWidth * c.lenMul * (0.82 + 0.22 * lashIntensity) * clamp(sideVisScale, 0.45, 1.12);
      const tipX = p.x + Math.cos(angle) * len;
      const tipY = p.y + Math.sin(angle) * len;
      const ctrlOff = rotVec(outDirX * len * 0.18, len * 0.14);
      const ctrlX = (p.x + tipX) * 0.5 + ctrlOff.x;
      const ctrlY = (p.y + tipY) * 0.5 + ctrlOff.y;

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
        const rOff = rotVec(-outDirX * spikeRootW * 0.32, 0);
        const cOff = rotVec(-outDirX * len * 0.04, len * 0.04);
        const tOff = rotVec(-outDirX * len * 0.09, len * 0.08);
        drawTaperedCurvedFiber(
          ctx,
          p.x + rOff.x,
          p.y + rOff.y,
          ctrlX + cOff.x,
          ctrlY + cOff.y,
          tipX + tOff.x,
          tipY + tOff.y,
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
      const angle = Math.atan2(1, outDirX * (0.7 + lt * 0.75)) + rollAngle;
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

  // 4. FULL-EDITORIAL: Layered plush lashes + soft shadow tightline (zero ctx.filter)
  drawTaperedHairline(
    ctx,
    seatedUpperPts,
    clamp(eyeWidth * 0.036, 2.0, 4.4),
    clamp(eyeWidth * 0.06, 3.2, 6.8),
    hexToRgba('#09090B', clamp(0.28 * alphaFade, 0.14, 0.36))
  );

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
    const angle = Math.atan2(-1.0, outDirX * flare) + rollAngle;
    const len =
      eyeWidth * c.lenMul * (0.82 + 0.2 * lashIntensity) * clamp(sideVisScale, 0.45, 1.1);
    const tipX = p.x + Math.cos(angle) * len;
    const tipY = p.y + Math.sin(angle) * len;
    const ctrlOff = rotVec(outDirX * len * 0.22, len * 0.11);
    const ctrlX = (p.x + tipX) * 0.5 + ctrlOff.x;
    const ctrlY = (p.y + tipY) * 0.5 + ctrlOff.y;

    drawTaperedVSpike(ctx, p.x, p.y, ctrlX, ctrlY, tipX, tipY, plushRootW, plushTipW, plushColor);
    const rOff = rotVec(outDirX * plushRootW * 0.35, 0);
    const cOff = rotVec(-outDirX * len * 0.08, len * 0.05);
    const tOff = rotVec(-outDirX * len * 0.11, len * 0.06);
    drawTaperedCurvedFiber(
      ctx,
      p.x + rOff.x,
      p.y + rOff.y,
      ctrlX + cOff.x,
      ctrlY + cOff.y,
      tipX + tOff.x,
      tipY + tOff.y,
      clamp(eyeWidth * 0.014, 1.0, 1.9),
      plushSecondary
    );
  }

  const lowerPlushColor = hexToRgba('#09090B', clamp(0.72 * alphaFade, 0.34, 0.78));
  for (const lt of [0.5, 0.64, 0.77, 0.89]) {
    const p = samplePoint(seatedLowerPts, lt);
    const lLen = eyeWidth * 0.11 * clamp(sideVisScale, 0.45, 1.1);
    const angle = Math.atan2(1, outDirX * (0.35 + lt * 0.55)) + rollAngle;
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

  // Eye-line roll angle so lashes, wings, blush & contour lock cleanly during head tilts
  const rollAngle = Math.atan2(rightOuter.y - leftOuter.y, rightOuter.x - leftOuter.x);
  const cosRoll = Math.cos(rollAngle);
  const sinRoll = Math.sin(rollAngle);
  const rotOffset = (dx: number, dy: number): Point => ({
    x: dx * cosRoll - dy * sinRoll,
    y: dx * sinRoll + dy * cosRoll,
  });

  const leftEyeWidth = Math.max(8, Math.hypot(leftInner.x - leftOuter.x, leftInner.y - leftOuter.y));
  const rightEyeWidth = Math.max(8, Math.hypot(rightOuter.x - rightInner.x, rightOuter.y - rightInner.y));

  // 3D Head-Turn (Yaw) Scaling & Visibility Fade
  const lCheekEdge = pt(landmarks, 234, width, height);
  const rCheekEdge = pt(landmarks, 454, width, height);
  const noseTip = pt(landmarks, 4, width, height);
  const cheekSpan = Math.hypot(rCheekEdge.x - lCheekEdge.x, rCheekEdge.y - lCheekEdge.y);

  let leftScale = 1;
  let rightScale = 1;
  let leftAlphaFade = 1;
  let rightAlphaFade = 1;

  if (cheekSpan > 12) {
    const yawProj =
      ((noseTip.x - lCheekEdge.x) * (rCheekEdge.x - lCheekEdge.x) +
        (noseTip.y - lCheekEdge.y) * (rCheekEdge.y - lCheekEdge.y)) /
      (cheekSpan * cheekSpan);
    leftScale = clamp(yawProj / 0.5, 0.12, 1.15);
    rightScale = clamp((1 - yawProj) / 0.5, 0.12, 1.15);
    leftAlphaFade = yawProj < 0.24 ? clamp((yawProj - 0.08) / 0.16, 0, 1) : 1;
    rightAlphaFade = yawProj > 0.76 ? clamp((0.92 - yawProj) / 0.16, 0, 1) : 1;
  }

  ctx.save();

  if (typeof opts.splitPercent === 'number' && opts.splitPercent > 0 && opts.splitPercent < 100) {
    const splitX = (opts.splitPercent / 100) * width;
    ctx.beginPath();
    ctx.rect(splitX, 0, width - splitX, height);
    ctx.clip();
  }

  // =========================================================================
  // 0. GLASS-SKIN GLOW PASS (Pure radial gradients — zero ctx.filter)
  // =========================================================================
  if (z.base > 0.04) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = clamp(0.18 * (0.65 + 0.55 * z.base) * intensity, 0.06, 0.25);
    const baseHex = tier === 'deep' ? '#E4B792' : tier === 'tan' ? '#F3D2B3' : '#FFF7F1';
    const baseAlpha = 0.82;

    const foreheadCenter = pt(landmarks, 151, width, height);
    const chinCenter = pt(landmarks, 199, width, height);
    fillSoftRadialEllipse(
      ctx,
      foreheadCenter.x,
      foreheadCenter.y,
      faceSpan * 0.22,
      faceSpan * 0.11,
      rollAngle,
      baseHex,
      baseAlpha * 0.85
    );
    fillSoftRadialEllipse(
      ctx,
      chinCenter.x,
      chinCenter.y,
      faceSpan * 0.13,
      faceSpan * 0.068,
      rollAngle,
      baseHex,
      baseAlpha * 0.75
    );

    if (leftAlphaFade > 0.05) {
      const lUnder = pt(landmarks, 119, width, height);
      const off = rotOffset(0, -faceSpan * 0.012);
      fillSoftRadialEllipse(
        ctx,
        lUnder.x + off.x,
        lUnder.y + off.y,
        faceSpan * 0.125 * leftScale,
        faceSpan * 0.062,
        rollAngle - 0.18,
        baseHex,
        baseAlpha * leftAlphaFade
      );
    }
    if (rightAlphaFade > 0.05) {
      const rUnder = pt(landmarks, 348, width, height);
      const off = rotOffset(0, -faceSpan * 0.012);
      fillSoftRadialEllipse(
        ctx,
        rUnder.x + off.x,
        rUnder.y + off.y,
        faceSpan * 0.125 * rightScale,
        faceSpan * 0.062,
        rollAngle + 0.18,
        baseHex,
        baseAlpha * rightAlphaFade
      );
    }
    ctx.restore();
  }

  // Build slightly inset FACE_OVAL clip boundary so blush/bronzer halos never spill onto hair/backdrop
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
  // 1. DIFFUSED BRONZER & SCULPTED CONTOUR (Clipped to FACE_OVAL, zero ctx.filter)
  // =========================================================================
  ctx.save();
  if (faceOvalPts.length >= 12) {
    ctx.beginPath();
    traceSmoothLoop(ctx, faceOvalPts, true);
    ctx.clip();
  }

  if (z.blush > 0.02 && tp.bronzerOpacity > 0) {
    const bAlpha = clamp(tp.bronzerOpacity * 1.15 * lightingFactor * intensity * z.blush, 0, 0.58);
    for (const op of ['soft-light', 'multiply'] as const) {
      ctx.save();
      ctx.globalCompositeOperation = op;
      const opFactor = op === 'soft-light' ? 0.85 : 0.45;

      if (leftAlphaFade > 0.02) {
        const lTemple = pt(landmarks, 71, width, height);
        const lCheek = pt(landmarks, 116, width, height);
        const tOff = rotOffset(-faceSpan * 0.03, -faceSpan * 0.13);
        const cOff = rotOffset(-faceSpan * 0.05 * leftScale, faceSpan * 0.04);
        fillSoftRadialEllipse(
          ctx,
          lTemple.x + tOff.x,
          lTemple.y + tOff.y,
          faceSpan * 0.27 * leftScale,
          faceSpan * 0.18,
          rollAngle + 0.35,
          tp.bronzerColor,
          bAlpha * opFactor * leftAlphaFade
        );
        fillSoftRadialEllipse(
          ctx,
          lCheek.x + cOff.x,
          lCheek.y + cOff.y,
          faceSpan * 0.27 * leftScale,
          faceSpan * 0.16,
          rollAngle - 0.42,
          tp.bronzerColor,
          bAlpha * opFactor * leftAlphaFade
        );
      }

      if (rightAlphaFade > 0.02) {
        const rTemple = pt(landmarks, 301, width, height);
        const rCheek = pt(landmarks, 345, width, height);
        const tOff = rotOffset(faceSpan * 0.03, -faceSpan * 0.13);
        const cOff = rotOffset(faceSpan * 0.05 * rightScale, faceSpan * 0.04);
        fillSoftRadialEllipse(
          ctx,
          rTemple.x + tOff.x,
          rTemple.y + tOff.y,
          faceSpan * 0.27 * rightScale,
          faceSpan * 0.18,
          rollAngle - 0.35,
          tp.bronzerColor,
          bAlpha * opFactor * rightAlphaFade
        );
        fillSoftRadialEllipse(
          ctx,
          rCheek.x + cOff.x,
          rCheek.y + cOff.y,
          faceSpan * 0.27 * rightScale,
          faceSpan * 0.16,
          rollAngle + 0.42,
          tp.bronzerColor,
          bAlpha * opFactor * rightAlphaFade
        );
      }

      const noseMid = pt(landmarks, 195, width, height);
      fillSoftRadialEllipse(
        ctx,
        noseMid.x,
        noseMid.y,
        faceSpan * 0.13,
        faceSpan * 0.07,
        rollAngle,
        tp.bronzerColor,
        bAlpha * opFactor * 0.5
      );
      ctx.restore();
    }
  }

  if (z.blush > 0.02 && tp.contourOpacity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const cAlpha = clamp(tp.contourOpacity * 1.1 * lightingFactor * intensity * z.blush, 0, 0.52);
    const jawAlpha = cAlpha * r.contourJawRatio;
    const noseAlpha = cAlpha * r.contourNoseRatio;

    if (leftAlphaFade > 0.02) {
      const lTragus = pt(landmarks, 234, width, height);
      const lMid = pt(landmarks, 205, width, height);
      const lLow = pt(landmarks, 187, width, height);
      const off1 = rotOffset(faceSpan * 0.02 * leftScale, faceSpan * 0.02);
      const off2 = rotOffset(0, faceSpan * 0.04);
      const off3 = rotOffset(0, faceSpan * 0.02);
      drawSoftRibbon(
        ctx,
        [
          { x: lTragus.x + off1.x, y: lTragus.y + off1.y },
          { x: (lTragus.x + lMid.x) * 0.5 + off2.x, y: (lTragus.y + lMid.y) * 0.5 + off2.y },
          { x: lLow.x + off3.x, y: lLow.y + off3.y },
        ],
        faceSpan * 0.145 * leftScale,
        faceSpan * 0.092,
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
          faceSpan * 0.125 * leftScale,
          faceSpan * 0.08,
          tp.contourColor,
          jawAlpha * leftAlphaFade
        );
      }
    }

    if (rightAlphaFade > 0.02) {
      const rTragus = pt(landmarks, 454, width, height);
      const rMid = pt(landmarks, 425, width, height);
      const rLow = pt(landmarks, 411, width, height);
      const off1 = rotOffset(-faceSpan * 0.02 * rightScale, faceSpan * 0.02);
      const off2 = rotOffset(0, faceSpan * 0.04);
      const off3 = rotOffset(0, faceSpan * 0.02);
      drawSoftRibbon(
        ctx,
        [
          { x: rTragus.x + off1.x, y: rTragus.y + off1.y },
          { x: (rTragus.x + rMid.x) * 0.5 + off2.x, y: (rTragus.y + rMid.y) * 0.5 + off2.y },
          { x: rLow.x + off3.x, y: rLow.y + off3.y },
        ],
        faceSpan * 0.145 * rightScale,
        faceSpan * 0.092,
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
          faceSpan * 0.125 * rightScale,
          faceSpan * 0.08,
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
        faceSpan * 0.048 * leftScale,
        faceSpan * 0.065,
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
        faceSpan * 0.048 * rightScale,
        faceSpan * 0.065,
        tp.contourColor,
        noseAlpha * 0.62 * Math.max(0.25, rightAlphaFade)
      );
      const tipShadow = pt(landmarks, 2, width, height);
      const tOff = rotOffset(0, -faceSpan * 0.012);
      fillSoftRadialEllipse(
        ctx,
        tipShadow.x + tOff.x,
        tipShadow.y + tOff.y,
        faceSpan * 0.078,
        faceSpan * 0.036,
        rollAngle,
        tp.contourColor,
        noseAlpha * 0.62,
        'medium'
      );
    }

    ctx.restore();
  }

  // =========================================================================
  // 2. RICH CHEEKBONE & NOSE BLUSH (0.45-0.58 center radial gradients, zero ctx.filter)
  // =========================================================================
  if (z.blush > 0.02 && tp.blushOpacity > 0) {
    const isRichSkin = tier === 'deep' || tier === 'tan';
    const centerStrength = clamp(
      (0.45 + 0.13 * clamp(tp.blushOpacity, 0, 1)) *
        (isRichSkin ? 1.08 : 1.0) *
        lightingFactor *
        intensity *
        z.blush,
      0.34,
      0.64
    );

    const noseMidAnchor = pt(landmarks, 195, width, height);
    const noseTipAnchor = pt(landmarks, 4, width, height);

    const getCheekTarget = (side: 'left' | 'right'): Point => {
      const zygomaOuter = pt(landmarks, side === 'left' ? 116 : 345, width, height);
      const zygomaMid = pt(landmarks, side === 'left' ? 123 : 352, width, height);
      const apple = pt(landmarks, side === 'left' ? 50 : 280, width, height);

      if (r.blushStyle === 'high_igari' || r.blushStyle === 'sun_flushed' || r.blushStyle === 'undereye_nose') {
        const off = rotOffset(0, faceSpan * 0.014);
        return {
          x: apple.x * 0.65 + zygomaMid.x * 0.35 + off.x,
          y: apple.y * 0.65 + zygomaMid.y * 0.35 + off.y,
        };
      }
      if (r.blushStyle === 'lifted_cheek' || r.blushStyle === 'bronzed_drape' || r.blushStyle === 'hollow_contour') {
        const off = rotOffset(0, faceSpan * 0.012);
        return {
          x: zygomaOuter.x * 0.45 + zygomaMid.x * 0.35 + apple.x * 0.2 + off.x,
          y: zygomaOuter.y * 0.45 + zygomaMid.y * 0.35 + apple.y * 0.2 + off.y,
        };
      }
      const off = rotOffset(0, faceSpan * 0.014);
      return {
        x: apple.x * 0.45 + zygomaMid.x * 0.35 + zygomaOuter.x * 0.2 + off.x,
        y: apple.y * 0.45 + zygomaMid.y * 0.35 + zygomaOuter.y * 0.2 + off.y,
      };
    };

    const isEditorialFlush =
      r.blushStyle === 'sun_flushed' || r.blushStyle === 'high_igari' || r.blushStyle === 'undereye_nose';
    const rxBase = faceSpan * (isEditorialFlush ? 0.235 : 0.22);
    const ryBase = faceSpan * (isEditorialFlush ? 0.118 : 0.108);

    const blushPasses: Array<{ op: GlobalCompositeOperation; weight: number }> = isRichSkin
      ? [
          { op: 'source-over', weight: 0.72 },
          { op: 'overlay', weight: 0.36 },
        ]
      : [
          { op: 'multiply', weight: 0.56 },
          { op: 'source-over', weight: 0.48 },
        ];

    for (const { op, weight } of blushPasses) {
      ctx.save();
      ctx.globalCompositeOperation = op;
      const passAlpha = centerStrength * weight;

      if (leftAlphaFade > 0.02) {
        const lc = getCheekTarget('left');
        fillSoftRadialEllipse(
          ctx,
          lc.x,
          lc.y,
          rxBase * leftScale,
          ryBase,
          rollAngle + (isEditorialFlush ? -0.14 : -0.34),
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
          rollAngle + (isEditorialFlush ? 0.14 : 0.34),
          tp.blushColor,
          passAlpha * rightAlphaFade
        );
      }

      // Soft nose-bridge & nose-tip flush anchored to 195 & 4
      const bridgeOff = rotOffset(0, faceSpan * 0.018);
      fillSoftRadialEllipse(
        ctx,
        noseMidAnchor.x + bridgeOff.x,
        noseMidAnchor.y + bridgeOff.y,
        faceSpan * (isEditorialFlush ? 0.165 : 0.11),
        faceSpan * (isEditorialFlush ? 0.068 : 0.048),
        rollAngle,
        tp.blushColor,
        passAlpha * (isEditorialFlush ? 0.85 : 0.38)
      );
      const tipOff = rotOffset(0, -faceSpan * 0.008);
      fillSoftRadialEllipse(
        ctx,
        noseTipAnchor.x + tipOff.x,
        noseTipAnchor.y + tipOff.y,
        faceSpan * 0.105,
        faceSpan * 0.06,
        rollAngle,
        tp.blushColor,
        passAlpha * (isEditorialFlush ? 0.82 : 0.44)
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
    const noseOff = rotOffset(0, faceSpan * 0.03);
    const cheekOff = rotOffset(0, -faceSpan * 0.01);
    for (const { p, fade } of [
      { p: { x: noseMid.x + noseOff.x, y: noseMid.y + noseOff.y }, fade: 1 },
      { p: { x: lAnchor.x + cheekOff.x, y: lAnchor.y + cheekOff.y }, fade: leftAlphaFade },
      { p: { x: rAnchor.x + cheekOff.x, y: rAnchor.y + cheekOff.y }, fade: rightAlphaFade },
    ]) {
      if (fade <= 0.05) continue;
      for (const [dx, dy, op] of FRECKLE_SEEDS) {
        const fOff = rotOffset(dx * faceSpan, dy * faceSpan);
        fillSoftRadialEllipse(
          ctx,
          p.x + fOff.x,
          p.y + fOff.y,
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

  // Pearl Specular Highlights (pure radial gradient screen blend, zero ctx.filter)
  if (z.blush > 0.02 && tp.highlightIntensity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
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
    const cupidsBow = pt(landmarks, 0, width, height);
    const cOff = rotOffset(0, -faceSpan * 0.008);

    fillSoftRadialEllipse(ctx, noseBridge.x, noseBridge.y, faceSpan * 0.03, faceSpan * 0.095, rollAngle, tp.highlightTint, hAlpha * 0.88);
    fillSoftRadialEllipse(ctx, noseTip.x, noseTip.y, faceSpan * 0.038, faceSpan * 0.034, rollAngle, tp.highlightTint, hAlpha * 1.1);
    fillSoftRadialEllipse(ctx, cupidsBow.x + cOff.x, cupidsBow.y + cOff.y, faceSpan * 0.044, faceSpan * 0.02, rollAngle, tp.highlightTint, hAlpha * 0.78);

    if (leftAlphaFade > 0.02) {
      const lHigh = pt(landmarks, 117, width, height);
      const off = rotOffset(-faceSpan * 0.01 * leftScale, faceSpan * 0.012);
      fillSoftRadialEllipse(
        ctx,
        lHigh.x + off.x,
        lHigh.y + off.y,
        faceSpan * 0.125 * leftScale,
        faceSpan * 0.048,
        rollAngle - 0.34,
        tp.highlightTint,
        hAlpha * leftAlphaFade
      );
    }
    if (rightAlphaFade > 0.02) {
      const rHigh = pt(landmarks, 346, width, height);
      const off = rotOffset(faceSpan * 0.01 * rightScale, faceSpan * 0.012);
      fillSoftRadialEllipse(
        ctx,
        rHigh.x + off.x,
        rHigh.y + off.y,
        faceSpan * 0.125 * rightScale,
        faceSpan * 0.048,
        rollAngle + 0.34,
        tp.highlightTint,
        hAlpha * rightAlphaFade
      );
    }
    ctx.restore();
  }

  // End FACE_OVAL clip for bronzer, contour, blush, freckles & cheek highlights
  ctx.restore();

  // Sculpted Anchored Brow Tint (soft radial spine ribbons inside brow loop — zero ctx.filter)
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
      const spinePts: Point[] = [];
      for (let idx = 0; idx < 5; idx++) {
        spinePts.push({
          x: (pts[idx].x + pts[9 - idx].x) * 0.5,
          y: (pts[idx].y + pts[9 - idx].y) * 0.5,
        });
      }
      ctx.save();
      ctx.beginPath();
      traceSmoothLoop(ctx, pts);
      ctx.clip();

      ctx.globalCompositeOperation = 'source-over';
      drawSoftRibbon(
        ctx,
        spinePts,
        faceSpan * 0.045,
        faceSpan * 0.022,
        browTintColor,
        browTintAlpha * 0.58 * alphaFade,
        'medium'
      );

      ctx.globalCompositeOperation = 'multiply';
      drawSoftRibbon(
        ctx,
        spinePts,
        faceSpan * 0.042,
        faceSpan * 0.02,
        browTintColor,
        browTintAlpha * 0.68 * alphaFade,
        'medium'
      );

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
        ctx.globalCompositeOperation = 'source-over';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + creaseP.x) * 0.5,
          (lidP.y + creaseP.y) * 0.5,
          faceSpan * 0.17 * sideVis,
          faceSpan * 0.088,
          rollAngle,
          tp.eyeshadowLidColor,
          sAlpha * (isRichSkin ? 0.58 : 0.48),
          'wide'
        );
        ctx.globalCompositeOperation = 'screen';
        const lOff = rotOffset(0, -faceSpan * 0.008);
        fillSoftRadialEllipse(
          ctx,
          lidP.x + lOff.x,
          lidP.y + lOff.y,
          faceSpan * 0.155 * sideVis,
          faceSpan * 0.074,
          rollAngle,
          tp.eyeshadowLidColor,
          sAlpha * 0.85,
          'wide'
        );
      } else {
        ctx.globalCompositeOperation = 'source-over';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + creaseP.x) * 0.5,
          (lidP.y + creaseP.y) * 0.5,
          faceSpan * 0.17 * sideVis,
          faceSpan * 0.088,
          rollAngle,
          tp.eyeshadowLidColor,
          sAlpha * (isRichSkin ? 0.76 : 0.52),
          'wide'
        );
        ctx.globalCompositeOperation = isRichSkin ? 'overlay' : 'multiply';
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + creaseP.x) * 0.5,
          (lidP.y + creaseP.y) * 0.5,
          faceSpan * 0.165 * sideVis,
          faceSpan * 0.085,
          rollAngle,
          tp.eyeshadowLidColor,
          sAlpha * (isRichSkin ? 0.44 : 0.58),
          'wide'
        );
      }

      const outerWingOff = rotOffset(isTempleWingShadow ? outDirX * faceSpan * 0.045 * sideVis : 0, isTempleWingShadow ? -faceSpan * 0.018 : 0);
      const outerCreaseX = (outP.x + creaseP.x) * 0.52 + outerWingOff.x;
      const outerCreaseY = (outP.y + creaseP.y) * 0.5 + outerWingOff.y;

      ctx.globalCompositeOperation = 'source-over';
      fillSoftRadialEllipse(
        ctx,
        outerCreaseX,
        outerCreaseY,
        faceSpan * 0.165 * sideVis,
        faceSpan * 0.086,
        rollAngle + outDirX * -0.22,
        tp.eyeshadowCreaseColor,
        sAlpha * (isRichSkin ? 0.65 : 0.55),
        'wide'
      );
      ctx.globalCompositeOperation = 'multiply';
      fillSoftRadialEllipse(
        ctx,
        outerCreaseX,
        outerCreaseY,
        faceSpan * 0.155 * sideVis,
        faceSpan * 0.08,
        rollAngle + outDirX * -0.22,
        tp.eyeshadowCreaseColor,
        sAlpha * 0.65,
        'wide'
      );

      if (r.eyeshadowShimmer) {
        ctx.globalCompositeOperation = 'screen';
        const sOff = rotOffset(0, -faceSpan * 0.008);
        fillSoftRadialEllipse(
          ctx,
          (lidP.x + inP.x * 0.3) / 1.3 + sOff.x,
          (lidP.y + inP.y * 0.3) / 1.3 + sOff.y,
          faceSpan * 0.1 * sideVis,
          faceSpan * 0.05,
          rollAngle,
          tp.highlightTint,
          clamp((isRichSkin ? 0.62 : 0.52) * intensity * z.eyes * alphaFade, 0, 0.72),
          'wide'
        );
      }

      ctx.restore();

      // Smoky lower-lash outer sweep (zero ctx.filter)
      if (r.eyeshadowSmokyLower) {
        ctx.save();
        ctx.globalCompositeOperation = isRichSkin ? 'source-over' : 'multiply';
        const lowerPts = lowerIds.slice(3, 8).map((i) => pt(landmarks, i, width, height));
        drawSoftRibbon(
          ctx,
          lowerPts,
          faceSpan * 0.03 * sideVis,
          faceSpan * 0.02,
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
  // 4. TAPERED WINGED EYELINER & ROLL-LOCKED CLUSTER LASHES
  // =========================================================================
  const leftUpperPts = LEFT_EYE_UPPER.map((i) => pt(landmarks, i, width, height));
  const rightUpperPts = RIGHT_EYE_UPPER.map((i) => pt(landmarks, i, width, height));
  const leftLowerPts = LEFT_EYE_LOWER.map((i) => pt(landmarks, i, width, height));
  const rightLowerPts = RIGHT_EYE_LOWER.map((i) => pt(landmarks, i, width, height));

  if (z.eyes > 0.02 && r.linerStyle !== 'none' && r.linerOpacity > 0) {
    const drawSideLiner = (
      upperPts: Point[],
      lowerPts: Point[],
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
      const seatedPts = computeSeatedEyeRim(upperPts, lowerPts, eyeW, rollAngle);
      const seatedIn = seatedPts[0];
      const seatedOut = seatedPts[seatedPts.length - 1];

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

        const wingVec = rotOffset(dirX * wingLen, wingTiltY);
        const tipX = seatedOut.x + wingVec.x;
        const tipY = seatedOut.y + wingVec.y;
        const baseStart = seatedPts[Math.max(0, seatedPts.length - 3)];
        const upOff = rotOffset(0, -basePx * 0.52);
        const c1 = rotOffset(dirX * wingLen * 0.45, wingTiltY * 0.42 - basePx * 0.24);
        const c2 = rotOffset(dirX * wingLen * 0.48, wingTiltY * 0.36 + basePx * 0.42);
        const endOff = rotOffset(-dirX * basePx * 0.2, basePx * 0.46);

        ctx.fillStyle = lColor;
        ctx.beginPath();
        ctx.moveTo(baseStart.x + upOff.x, baseStart.y + upOff.y);
        ctx.quadraticCurveTo(seatedOut.x + c1.x, seatedOut.y + c1.y, tipX, tipY);
        ctx.quadraticCurveTo(
          seatedOut.x + c2.x,
          seatedOut.y + c2.y,
          seatedOut.x + endOff.x,
          seatedOut.y + endOff.y
        );
        ctx.closePath();
        ctx.fill();
      }

      if (isFoxCatWing || r.linerStyle === 'winged_brown_black') {
        const innerWingLen =
          r.linerStyle === 'siren_fox'
            ? eyeW * 0.17
            : r.linerStyle === 'classic_black_wing' || r.linerStyle === 'espresso_wash'
            ? eyeW * 0.145
            : eyeW * 0.1;
        const beakVec = rotOffset(
          -dirX * innerWingLen * sideVis,
          eyeW * (r.linerStyle === 'siren_fox' ? 0.056 : 0.044)
        );
        const rootVec = rotOffset(dirX * basePx * 0.15, 0);
        const beakTipX = seatedIn.x + beakVec.x;
        const beakTipY = seatedIn.y + beakVec.y;
        drawTaperedVSpike(
          ctx,
          seatedIn.x + rootVec.x,
          seatedIn.y + rootVec.y,
          (seatedIn.x + beakTipX) * 0.5,
          (seatedIn.y + beakTipY) * 0.5,
          beakTipX,
          beakTipY,
          clamp(basePx * 0.92, 1.2, 2.8),
          0.3,
          lColor
        );
      }
      ctx.restore();
    };

    drawSideLiner(leftUpperPts, leftLowerPts, leftEyeWidth, -1, leftScale, leftAlphaFade);
    drawSideLiner(rightUpperPts, rightLowerPts, rightEyeWidth, 1, rightScale, rightAlphaFade);
  }

  if (z.eyes > 0.02) {
    drawClusterLashes(
      ctx,
      leftUpperPts,
      leftLowerPts,
      'left',
      leftEyeWidth,
      rollAngle,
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
      rollAngle,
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
  // 5. TIKTOK-GRADE CURVED OMBRE LIPS (Bezier Curves + Evenodd Clip + Zero Blur)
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
    const lipHeight = Math.max(
      8,
      Math.hypot(lowerLip.x - cupidsBow.x, lowerLip.y - cupidsBow.y)
    );

    const overlineMult =
      look.key === 'thai_glam' || look.key === 'siren' || look.key === 'cherry_cola'
        ? 0.0045
        : look.key === 'clean_girl'
        ? 0.002
        : 0.0032;
    const sculptedOuterLipPts = LIPS_OUTER.map((idx, k) => {
      const p = outerLipPts[k];
      const isCorner = idx === 61 || idx === 291;
      const isCupidsPeakOrCenter = idx === 37 || idx === 0 || idx === 267;
      const isBottomCenter = idx === 84 || idx === 17 || idx === 314;
      const dx = p.x - lipCenter.x;
      const dy = p.y - lipCenter.y;
      const len = Math.hypot(dx, dy) || 1;
      const weight = isCorner ? 0.08 : isCupidsPeakOrCenter || isBottomCenter ? 1.0 : 0.5;
      const expand = Math.max(0.25, faceSpan * overlineMult * weight);
      return { x: p.x + (dx / len) * expand, y: p.y + (dy / len) * expand };
    });

    // Smooth midpoint quadratic Bezier clip subtracting inner mouth (zero teeth overlap)
    ctx.beginPath();
    traceSmoothLoop(ctx, sculptedOuterLipPts, true);
    traceSmoothLoop(ctx, innerLipPts, true);
    ctx.clip('evenodd');

    const isSheerCleanGirl = look.key === 'clean_girl';
    const isOmbreCenterLook =
      look.key === 'douyin' ||
      look.key === 'igari_blush' ||
      look.key === 'strawberry' ||
      look.key === 'cherry_cola' ||
      look.key === 'dark_romantic' ||
      custom?.blushPlacement === 'under-eye-igari';

    const centerColor = tp.lipCenterColor || tp.lipColor;
    const outerColor = isOmbreCenterLook ? tp.lipColor : tp.lipLinerColor;

    // Translucent viral gradient: multiply (0.45) + source-over (0.28), zero ctx.stroke()
    const mulAlpha = clamp((isSheerCleanGirl ? 0.3 : 0.45) * intensity * z.lips, 0.16, 0.54);
    const srcAlpha = clamp((isSheerCleanGirl ? 0.18 : 0.28) * intensity * z.lips, 0.12, 0.38);

    const buildLipRadial = (alpha: number) => {
      const grad = ctx.createRadialGradient(
        lipCenter.x,
        lipCenter.y,
        lipHeight * 0.06,
        lipCenter.x,
        lipCenter.y,
        lipHalfW * 1.06
      );
      if (isOmbreCenterLook) {
        // Deeper bitten tint in center melting out to softer diffused perimeter
        grad.addColorStop(0, hexToRgba(centerColor, alpha * 1.15));
        grad.addColorStop(0.42, hexToRgba(tp.lipColor, alpha * 0.92));
        grad.addColorStop(0.78, hexToRgba(tp.lipLinerColor, alpha * 0.72));
        grad.addColorStop(1, hexToRgba(tp.lipLinerColor, alpha * 0.48));
      } else {
        // Soft brown/rose-rimmed glam gradient melting smoothly into center lip
        grad.addColorStop(0, hexToRgba(centerColor, alpha * 0.88));
        grad.addColorStop(0.55, hexToRgba(tp.lipColor, alpha * 0.95));
        grad.addColorStop(0.84, hexToRgba(outerColor, alpha * (tier === 'deep' ? 0.72 : 0.95)));
        grad.addColorStop(1, hexToRgba(outerColor, alpha * (tier === 'deep' ? 0.65 : 0.88)));
      }
      return grad;
    };

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = buildLipRadial(mulAlpha);
    ctx.fillRect(lipCenter.x - lipHalfW * 1.25, cupidsBow.y - lipHeight * 0.4, lipHalfW * 2.5, lipHeight * 1.8);

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = buildLipRadial(srcAlpha);
    ctx.fillRect(lipCenter.x - lipHalfW * 1.25, cupidsBow.y - lipHeight * 0.4, lipHalfW * 2.5, lipHeight * 1.8);
    ctx.restore();

    // Soft center pillow pigment boost for rich dimension without harsh edges
    const upperCenterAnchor = {
      x: (cupidsBow.x + upperSeam.x) * 0.5,
      y: cupidsBow.y * 0.42 + upperSeam.y * 0.58,
    };
    const lowerCenterAnchor = {
      x: (lipCenter.x + lowerLip.x) * 0.5,
      y: lipCenter.y * 0.54 + lowerLip.y * 0.46,
    };
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const pillowAlpha = clamp((isOmbreCenterLook ? 0.55 : 0.42) * intensity * z.lips, 0.18, 0.62);
    fillSoftRadialEllipse(
      ctx,
      upperCenterAnchor.x,
      upperCenterAnchor.y,
      lipHalfW * 0.56,
      lipHeight * 0.25,
      rollAngle,
      centerColor,
      pillowAlpha,
      'wide'
    );
    fillSoftRadialEllipse(
      ctx,
      lowerCenterAnchor.x,
      lowerCenterAnchor.y,
      lipHalfW * 0.62,
      lipHeight * 0.32,
      rollAngle,
      centerColor,
      pillowAlpha,
      'wide'
    );
    ctx.restore();

    // Soft feathered mouth-corner contour
    const leftInnerCorner = pt(landmarks, 78, width, height);
    const rightInnerCorner = pt(landmarks, 308, width, height);
    const cornerAlpha = clamp((tier === 'deep' ? 0.24 : 0.34) * intensity * z.lips, 0.12, 0.4);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    fillSoftRadialEllipse(
      ctx,
      leftCorner.x * 0.64 + leftInnerCorner.x * 0.36,
      (leftCorner.y + leftInnerCorner.y) * 0.5,
      lipHalfW * 0.24,
      lipHeight * 0.3,
      rollAngle + 0.1,
      tp.lipLinerColor,
      cornerAlpha,
      'wide'
    );
    fillSoftRadialEllipse(
      ctx,
      rightCorner.x * 0.64 + rightInnerCorner.x * 0.36,
      (rightCorner.y + rightInnerCorner.y) * 0.5,
      lipHalfW * 0.24,
      lipHeight * 0.3,
      rollAngle - 0.1,
      tp.lipLinerColor,
      cornerAlpha,
      'wide'
    );
    ctx.restore();

    // Two soft radial white gloss specular highlights on the lower lip pad (zero ctx.filter)
    if (r.lipGloss >= 0.35) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const maxGloss = r.lipGloss >= 0.7 ? (isRichSkin ? 0.58 : 0.54) : 0.24;
      const shine = clamp(maxGloss * r.lipGloss * intensity * z.lips, 0.12, maxGloss);
      const padCenter = {
        x: lipCenter.x + (lowerLip.x - lipCenter.x) * 0.46,
        y: lipCenter.y + (lowerLip.y - lipCenter.y) * 0.46,
      };
      const leftPadOff = rotOffset(-lipHalfW * 0.17, 0);
      const rightPadOff = rotOffset(lipHalfW * 0.17, 0);

      fillSoftRadialEllipse(
        ctx,
        padCenter.x + leftPadOff.x,
        padCenter.y + leftPadOff.y,
        lipHalfW * 0.21,
        lipHeight * 0.125,
        rollAngle - 0.08,
        '#FFFDF9',
        shine * 0.85,
        'wide'
      );
      fillSoftRadialEllipse(
        ctx,
        padCenter.x + rightPadOff.x,
        padCenter.y + rightPadOff.y,
        lipHalfW * 0.21,
        lipHeight * 0.125,
        rollAngle + 0.08,
        '#FFFDF9',
        shine * 0.8,
        'wide'
      );
      ctx.restore();
    }

    ctx.restore();
  }

  ctx.restore();
}
