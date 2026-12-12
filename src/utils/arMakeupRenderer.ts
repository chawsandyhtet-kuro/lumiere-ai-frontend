import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { getLookByKey, LookKey, MakeupLook } from '../data/looks';

// Outer face-oval silhouette landmarks (MediaPipe 468 FaceMesh) for strict boundary clipping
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

const LEFT_EYE_UPPER = [133, 173, 157, 158, 159, 160, 161, 246, 33];
const RIGHT_EYE_UPPER = [362, 398, 384, 385, 386, 387, 388, 466, 263];
const LEFT_EYE_LOWER = [133, 155, 154, 153, 145, 144, 163, 7, 33];
const RIGHT_EYE_LOWER = [362, 382, 381, 380, 374, 373, 390, 249, 263];

// Eyelid + outer-V crease blend zones (upper lash line + lower brow socket curve)
const LEFT_SOCKET_ZONE = [133, 173, 157, 158, 159, 160, 161, 246, 33, 130, 226, 35, 124, 46, 53, 52, 55, 193];
const RIGHT_SOCKET_ZONE = [362, 398, 384, 385, 386, 387, 388, 466, 263, 359, 446, 265, 353, 276, 283, 282, 285, 417];

const LEFT_BROW = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_BROW = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

// Organic micro-freckle offsets (dx, dy in faceSpan units, opacity)
const FRECKLE_SEEDS: ReadonlyArray<[number, number, number]> = [
  [-0.04, -0.025, 0.22],
  [0.025, -0.01, 0.16],
  [-0.015, 0.02, 0.24],
  [0.055, 0.015, 0.18],
  [-0.07, 0.01, 0.2],
  [0.01, 0.045, 0.15],
  [-0.05, 0.05, 0.23],
  [0.075, -0.02, 0.19],
];

function pt(lm: NormalizedLandmark[], idx: number, w: number, h: number) {
  const p = lm[idx];
  return { x: p.x * w, y: p.y * h };
}

function traceSmoothLoop(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]) {
  if (points.length < 3) return;
  ctx.beginPath();
  const firstMidX = (points[0].x + points[points.length - 1].x) / 2;
  const firstMidY = (points[0].y + points[points.length - 1].y) / 2;
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < points.length; i++) {
    const next = points[(i + 1) % points.length];
    const midX = (points[i].x + next.x) / 2;
    const midY = (points[i].y + next.y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  ctx.closePath();
}

function traceOpenCurve(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]) {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

function hexToRgba(hex: string, alpha: number) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function fillSoftRadialEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  hexColor: string,
  centerAlpha: number
) {
  if (rx <= 0 || ry <= 0 || centerAlpha <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  grad.addColorStop(0, hexToRgba(hexColor, centerAlpha));
  grad.addColorStop(0.55, hexToRgba(hexColor, centerAlpha * 0.45));
  grad.addColorStop(1, hexToRgba(hexColor, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTaperedHairline(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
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

/**
 * Editorial 468-landmark makeup renderer used on BOTH Home Lookbook and Studio Mirror/Demo.
 * Features heavy sculpted contour (cheekbone hollows, jawline, temples, brow-to-nose bridge),
 * multi-tone eye socket + outer-V crease smoky shadow, tapered hairline eyeliner,
 * multiply+soft-light inner-mouth-cutout lips, and strict face-oval clipping.
 */
export function renderMakeupOnCanvas(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  lookOrKey: MakeupLook | LookKey,
  intensityPercent = 85,
  width = ctx.canvas.width,
  height = ctx.canvas.height,
  splitPercent?: number
) {
  if (!landmarks || landmarks.length < 468) return;

  const look = typeof lookOrKey === 'string' ? getLookByKey(lookOrKey) : lookOrKey;
  const r = look.render;
  const intensity = Math.max(0.2, Math.min(1.0, intensityPercent / 100));

  const leftOuter = pt(landmarks, 33, width, height);
  const rightOuter = pt(landmarks, 263, width, height);
  const faceSpan = Math.hypot(rightOuter.x - leftOuter.x, rightOuter.y - leftOuter.y);
  if (faceSpan < 20) return;

  // Proportional Gaussian blur radii (14px–22px equivalent at typical portrait resolution)
  const contourBlurPx = Math.max(10, Math.min(24, Math.round(faceSpan * 0.085)));
  const shadowBlurPx = Math.max(6, Math.min(14, Math.round(faceSpan * 0.045)));
  const blushBlurPx = Math.max(10, Math.min(20, Math.round(faceSpan * 0.075)));

  ctx.save();

  if (typeof splitPercent === 'number' && splitPercent > 0 && splitPercent < 100) {
    const splitX = (splitPercent / 100) * width;
    ctx.beginPath();
    ctx.rect(splitX, 0, width - splitX, height);
    ctx.clip();
  }

  // STRICT FACE-OVAL CLIPPING
  ctx.save();
  const faceOvalPts = FACE_OVAL.map((i) => pt(landmarks, i, width, height));
  traceSmoothLoop(ctx, faceOvalPts);
  ctx.clip();

  // 1. HEAVY SCULPTED CONTOUR LAYER (Cheekbone Hollows, Jawline, Temples, Brow-to-Nose Bridge)
  if (r.contourOpacity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${contourBlurPx}px)`;

    const cheekContourAlpha = Math.min(0.48, r.contourOpacity * intensity);
    const jawAlpha = Math.min(0.42, r.contourJawOpacity * intensity);
    const noseAlpha = Math.min(0.42, r.contourNoseOpacity * intensity);

    // Cheekbone hollows: from ear tragus (234 / 454) toward mid-cheek hollow (205 / 187 and 425 / 411)
    const lTragus = pt(landmarks, 234, width, height);
    const lMidHollow = pt(landmarks, 205, width, height);
    const lLowerCheek = pt(landmarks, 187, width, height);
    ctx.strokeStyle = hexToRgba(r.contourColor, cheekContourAlpha);
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(8, faceSpan * 0.13);
    traceOpenCurve(ctx, [
      { x: lTragus.x + faceSpan * 0.02, y: lTragus.y + faceSpan * 0.02 },
      { x: (lTragus.x + lMidHollow.x) * 0.5, y: (lTragus.y + lMidHollow.y) * 0.5 + faceSpan * 0.04 },
      { x: lLowerCheek.x, y: lLowerCheek.y + faceSpan * 0.02 },
    ]);
    ctx.stroke();

    const rTragus = pt(landmarks, 454, width, height);
    const rMidHollow = pt(landmarks, 425, width, height);
    const rLowerCheek = pt(landmarks, 411, width, height);
    traceOpenCurve(ctx, [
      { x: rTragus.x - faceSpan * 0.02, y: rTragus.y + faceSpan * 0.02 },
      { x: (rTragus.x + rMidHollow.x) * 0.5, y: (rTragus.y + rMidHollow.y) * 0.5 + faceSpan * 0.04 },
      { x: rLowerCheek.x, y: rLowerCheek.y + faceSpan * 0.02 },
    ]);
    ctx.stroke();

    // Jawline contour (left and right mandibular borders)
    if (jawAlpha > 0) {
      ctx.strokeStyle = hexToRgba(r.contourColor, jawAlpha);
      ctx.lineWidth = Math.max(7, faceSpan * 0.11);
      traceOpenCurve(ctx, [
        pt(landmarks, 132, width, height),
        pt(landmarks, 172, width, height),
        pt(landmarks, 136, width, height),
        pt(landmarks, 150, width, height),
        pt(landmarks, 149, width, height),
      ]);
      ctx.stroke();

      traceOpenCurve(ctx, [
        pt(landmarks, 361, width, height),
        pt(landmarks, 397, width, height),
        pt(landmarks, 365, width, height),
        pt(landmarks, 379, width, height),
        pt(landmarks, 378, width, height),
      ]);
      ctx.stroke();
    }

    // Outer forehead temples
    ctx.fillStyle = hexToRgba(r.contourColor, cheekContourAlpha * 0.85);
    const lTemple = pt(landmarks, 71, width, height);
    const rTemple = pt(landmarks, 301, width, height);
    ctx.beginPath();
    ctx.ellipse(lTemple.x - faceSpan * 0.02, lTemple.y - faceSpan * 0.16, faceSpan * 0.17, faceSpan * 0.12, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rTemple.x + faceSpan * 0.02, rTemple.y - faceSpan * 0.16, faceSpan * 0.17, faceSpan * 0.12, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Eyebrow-to-Nose Bridge parallel contour + Nose Tip definition
    if (noseAlpha > 0) {
      ctx.strokeStyle = hexToRgba(r.contourColor, noseAlpha);
      ctx.lineWidth = Math.max(3, faceSpan * 0.048);
      traceOpenCurve(ctx, [
        pt(landmarks, 55, width, height),
        pt(landmarks, 193, width, height),
        pt(landmarks, 196, width, height),
        pt(landmarks, 174, width, height),
        pt(landmarks, 219, width, height),
      ]);
      ctx.stroke();

      traceOpenCurve(ctx, [
        pt(landmarks, 285, width, height),
        pt(landmarks, 417, width, height),
        pt(landmarks, 419, width, height),
        pt(landmarks, 399, width, height),
        pt(landmarks, 439, width, height),
      ]);
      ctx.stroke();

      // Subtle under-tip V shadow
      const tipShadow = pt(landmarks, 2, width, height);
      ctx.fillStyle = hexToRgba(r.contourColor, noseAlpha * 0.75);
      ctx.beginPath();
      ctx.ellipse(tipShadow.x, tipShadow.y - faceSpan * 0.015, faceSpan * 0.065, faceSpan * 0.028, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // 2. BLUSH LAYER (Subtle airbrushed multiply wash strictly inside face-oval)
  if (r.blushOpacity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${blushBlurPx}px)`;
    const bAlpha = Math.min(0.42, r.blushOpacity * intensity);

    const lCheekCenter =
      r.blushStyle === 'undereye_nose'
        ? pt(landmarks, 118, width, height)
        : r.blushStyle === 'dewy_cheek' || r.blushStyle === 'bronzed_drape'
        ? pt(landmarks, 116, width, height)
        : r.blushStyle === 'hollow_contour' || r.blushStyle === 'velvet_sculpt'
        ? pt(landmarks, 147, width, height)
        : pt(landmarks, 50, width, height);

    const rCheekCenter =
      r.blushStyle === 'undereye_nose'
        ? pt(landmarks, 347, width, height)
        : r.blushStyle === 'dewy_cheek' || r.blushStyle === 'bronzed_drape'
        ? pt(landmarks, 345, width, height)
        : r.blushStyle === 'hollow_contour' || r.blushStyle === 'velvet_sculpt'
        ? pt(landmarks, 376, width, height)
        : pt(landmarks, 280, width, height);

    const rx = faceSpan * (r.blushStyle === 'sun_flushed' || r.blushStyle === 'undereye_nose' ? 0.22 : 0.19);
    const ry = faceSpan * (r.blushStyle === 'undereye_nose' ? 0.1 : 0.13);

    ctx.fillStyle = hexToRgba(r.blushColor, bAlpha);
    ctx.beginPath();
    ctx.ellipse(lCheekCenter.x, lCheekCenter.y, rx, ry, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rCheekCenter.x, rCheekCenter.y, rx, ry, 0.22, 0, Math.PI * 2);
    ctx.fill();

    if (r.blushStyle === 'undereye_nose' || r.blushStyle === 'sun_flushed') {
      const noseTarget =
        r.blushStyle === 'undereye_nose'
          ? pt(landmarks, 4, width, height)
          : pt(landmarks, 195, width, height);
      ctx.beginPath();
      ctx.ellipse(
        noseTarget.x,
        noseTarget.y,
        faceSpan * (r.blushStyle === 'sun_flushed' ? 0.22 : 0.11),
        faceSpan * 0.065,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. SUNLIT BERRY MICRO-FRECKLES (1px, ~20% opacity, blurred, warm soft-brown multiply)
  if (r.fauxFreckles) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = 'blur(0.6px)';
    const noseMid = pt(landmarks, 195, width, height);
    const lAnchor = pt(landmarks, 118, width, height);
    const rAnchor = pt(landmarks, 347, width, height);

    for (const anchor of [noseMid, lAnchor, rAnchor]) {
      for (const [dx, dy, op] of FRECKLE_SEEDS) {
        ctx.fillStyle = hexToRgba('#7A4B3A', op * intensity);
        ctx.beginPath();
        ctx.arc(anchor.x + dx * faceSpan, anchor.y + dy * faceSpan, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 4. PEARL HIGHLIGHT LAYER (Cheekbones, Nose Bridge & Tip, Cupid's Bow)
  if (r.highlightIntensity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const hAlpha = 0.28 * r.highlightIntensity * intensity;
    const noseBridge = pt(landmarks, 197, width, height);
    const noseTip = pt(landmarks, 4, width, height);
    fillSoftRadialEllipse(ctx, noseBridge.x, noseBridge.y, faceSpan * 0.028, faceSpan * 0.11, 0, r.highlightTint, hAlpha);
    fillSoftRadialEllipse(ctx, noseTip.x, noseTip.y, faceSpan * 0.036, faceSpan * 0.036, 0, r.highlightTint, hAlpha * 1.2);

    const lHigh = pt(landmarks, 117, width, height);
    const rHigh = pt(landmarks, 346, width, height);
    fillSoftRadialEllipse(ctx, lHigh.x, lHigh.y, faceSpan * 0.1, faceSpan * 0.042, -0.32, r.highlightTint, hAlpha);
    fillSoftRadialEllipse(ctx, rHigh.x, rHigh.y, faceSpan * 0.1, faceSpan * 0.042, 0.32, r.highlightTint, hAlpha);
    ctx.restore();
  }

  // 5. BRUSHED / SCULPTED BROWS
  if (r.browIntensity > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = `blur(${Math.max(1, faceSpan * 0.008)}px)`;
    ctx.fillStyle = hexToRgba('#2D211D', r.browIntensity * intensity);
    traceSmoothLoop(ctx, LEFT_BROW.map((i) => pt(landmarks, i, width, height)));
    ctx.fill();
    traceSmoothLoop(ctx, RIGHT_BROW.map((i) => pt(landmarks, i, width, height)));
    ctx.fill();

    if (r.browFeathered) {
      ctx.filter = 'none';
      ctx.strokeStyle = hexToRgba('#231814', r.browIntensity * 0.85 * intensity);
      ctx.lineWidth = Math.max(0.8, faceSpan * 0.005);
      for (const idx of [70, 63, 105, 66, 300, 293, 334, 296]) {
        const bp = pt(landmarks, idx, width, height);
        ctx.beginPath();
        ctx.moveTo(bp.x, bp.y + faceSpan * 0.014);
        ctx.lineTo(bp.x + (idx < 200 ? -faceSpan * 0.008 : faceSpan * 0.008), bp.y - faceSpan * 0.018);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Release Face-Oval clip before eye sockets & lips
  ctx.restore();

  // 6. MULTI-TONE EYELID & OUTER-V CREASE SMOKY EYESHADOW LAYER
  if (r.eyeshadowOpacity > 0) {
    ctx.save();
    ctx.filter = `blur(${shadowBlurPx}px)`;

    // Left eye socket gradient (darkest outer crease -> softer inner lid)
    const lOut = pt(landmarks, 33, width, height);
    const lIn = pt(landmarks, 133, width, height);
    const lCrease = pt(landmarks, 46, width, height);
    const lGradCenter = { x: (lOut.x + lCrease.x) * 0.5, y: (lOut.y + lCrease.y) * 0.5 };
    const lGrad = ctx.createRadialGradient(
      lGradCenter.x,
      lGradCenter.y,
      faceSpan * 0.02,
      lIn.x,
      lIn.y,
      faceSpan * 0.34
    );
    lGrad.addColorStop(0, hexToRgba(r.eyeshadowCreaseColor, r.eyeshadowOpacity * intensity));
    lGrad.addColorStop(0.55, hexToRgba(r.eyeshadowLidColor, r.eyeshadowOpacity * 0.8 * intensity));
    lGrad.addColorStop(1, hexToRgba(r.eyeshadowLidColor, 0));

    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = lGrad;
    traceSmoothLoop(ctx, LEFT_SOCKET_ZONE.map((i) => pt(landmarks, i, width, height)));
    ctx.fill();

    // Right eye socket gradient
    const rOut = pt(landmarks, 263, width, height);
    const rIn = pt(landmarks, 362, width, height);
    const rCrease = pt(landmarks, 276, width, height);
    const rGradCenter = { x: (rOut.x + rCrease.x) * 0.5, y: (rOut.y + rCrease.y) * 0.5 };
    const rGrad = ctx.createRadialGradient(
      rGradCenter.x,
      rGradCenter.y,
      faceSpan * 0.02,
      rIn.x,
      rIn.y,
      faceSpan * 0.34
    );
    rGrad.addColorStop(0, hexToRgba(r.eyeshadowCreaseColor, r.eyeshadowOpacity * intensity));
    rGrad.addColorStop(0.55, hexToRgba(r.eyeshadowLidColor, r.eyeshadowOpacity * 0.8 * intensity));
    rGrad.addColorStop(1, hexToRgba(r.eyeshadowLidColor, 0));

    ctx.fillStyle = rGrad;
    traceSmoothLoop(ctx, RIGHT_SOCKET_ZONE.map((i) => pt(landmarks, i, width, height)));
    ctx.fill();

    // Optional lid shimmer highlight (Clean Girl, Bronzed Soft Glam, Douyin)
    if (r.eyeshadowShimmer) {
      ctx.globalCompositeOperation = 'soft-light';
      const lLidCenter = pt(landmarks, 159, width, height);
      const rLidCenter = pt(landmarks, 386, width, height);
      fillSoftRadialEllipse(ctx, lLidCenter.x, lLidCenter.y - faceSpan * 0.015, faceSpan * 0.09, faceSpan * 0.04, 0, r.eyeshadowLidColor, 0.52 * intensity);
      fillSoftRadialEllipse(ctx, rLidCenter.x, rLidCenter.y - faceSpan * 0.015, faceSpan * 0.09, faceSpan * 0.04, 0, r.eyeshadowLidColor, 0.52 * intensity);
    }

    // Smoky lower lash line smudge for Latte, Siren, Soft Glam, Velvet Noir & Ruby
    if (r.eyeshadowSmokyLower) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.strokeStyle = hexToRgba(r.eyeshadowCreaseColor, r.eyeshadowOpacity * 0.65 * intensity);
      ctx.lineWidth = Math.max(2.5, faceSpan * 0.024);
      ctx.lineCap = 'round';
      traceOpenCurve(ctx, LEFT_EYE_LOWER.slice(3).map((i) => pt(landmarks, i, width, height)));
      ctx.stroke();
      traceOpenCurve(ctx, RIGHT_EYE_LOWER.slice(3).map((i) => pt(landmarks, i, width, height)));
      ctx.stroke();
    }

    ctx.restore();
  }

  // 7. SHARP TAPERED HAIRLINE EYELINER
  if (r.linerStyle !== 'none' && r.linerOpacity > 0) {
    ctx.save();
    const lColor = hexToRgba(r.linerColor, r.linerOpacity * intensity);
    if (r.linerStyle === 'espresso_wash' || r.linerStyle === 'soft_lash') {
      ctx.filter = `blur(${Math.max(0.8, faceSpan * 0.008)}px)`;
    }

    const basePx = Math.max(1.4, Math.min(2.6, faceSpan * (r.linerStyle === 'siren_fox' || r.linerStyle === 'classic_black_wing' ? 0.013 : 0.011)));
    const innerPx = Math.max(0.7, basePx * 0.48);

    drawTaperedHairline(ctx, LEFT_EYE_UPPER.map((i) => pt(landmarks, i, width, height)), innerPx, basePx, lColor);
    drawTaperedHairline(ctx, RIGHT_EYE_UPPER.map((i) => pt(landmarks, i, width, height)), innerPx, basePx, lColor);

    const lOut = pt(landmarks, 33, width, height);
    const lIn = pt(landmarks, 133, width, height);
    const rOut = pt(landmarks, 263, width, height);
    const rIn = pt(landmarks, 362, width, height);

    const wingLen =
      r.linerStyle === 'siren_fox'
        ? faceSpan * 0.15
        : r.linerStyle === 'classic_black_wing' || r.linerStyle === 'winged_brown_black'
        ? faceSpan * 0.115
        : faceSpan * 0.075;

    const wingTiltY =
      r.linerStyle === 'puppy'
        ? faceSpan * 0.022
        : r.linerStyle === 'siren_fox'
        ? -faceSpan * 0.068
        : -faceSpan * 0.045;

    drawTaperedHairline(
      ctx,
      [
        lOut,
        { x: lOut.x - wingLen * 0.55, y: lOut.y + wingTiltY * 0.45 },
        { x: lOut.x - wingLen, y: lOut.y + wingTiltY },
      ],
      basePx,
      0.5,
      lColor
    );
    drawTaperedHairline(
      ctx,
      [
        rOut,
        { x: rOut.x + wingLen * 0.55, y: rOut.y + wingTiltY * 0.45 },
        { x: rOut.x + wingLen, y: rOut.y + wingTiltY },
      ],
      basePx,
      0.5,
      lColor
    );

    if (r.linerStyle === 'siren_fox') {
      drawTaperedHairline(
        ctx,
        [lIn, { x: lIn.x + faceSpan * 0.046, y: lIn.y + faceSpan * 0.017 }],
        innerPx * 1.2,
        0.5,
        lColor
      );
      drawTaperedHairline(
        ctx,
        [rIn, { x: rIn.x - faceSpan * 0.046, y: rIn.y + faceSpan * 0.017 }],
        innerPx * 1.2,
        0.5,
        lColor
      );
    }

    ctx.restore();
  }

  // 8. DOUYIN AEGYO-SAL & INNER-CORNER SHIMMER
  if (r.aegyoSalShimmer) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = hexToRgba(r.highlightTint, 0.48 * intensity);
    ctx.lineWidth = Math.max(1.5, faceSpan * 0.013);
    ctx.filter = `blur(${Math.max(1, faceSpan * 0.01)}px)`;
    traceOpenCurve(ctx, LEFT_EYE_LOWER.slice(2, 7).map((i) => pt(landmarks, i, width, height)));
    ctx.stroke();
    traceOpenCurve(ctx, RIGHT_EYE_LOWER.slice(2, 7).map((i) => pt(landmarks, i, width, height)));
    ctx.stroke();
    ctx.restore();
  }

  if (r.innerCornerSparkle) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const lIn = pt(landmarks, 133, width, height);
    const rIn = pt(landmarks, 362, width, height);
    for (const c of [lIn, rIn]) {
      fillSoftRadialEllipse(ctx, c.x, c.y, faceSpan * 0.055, faceSpan * 0.042, 0, r.highlightTint, 0.72 * intensity);
    }
    ctx.restore();
  }

  // 9. LIPS (Multiply pigment + optional soft-light velvet depth + inner-mouth cutout + gloss)
  ctx.save();
  const outerLipPts = LIPS_OUTER.map((i) => pt(landmarks, i, width, height));
  const innerLipPts = LIPS_INNER.map((i) => pt(landmarks, i, width, height));

  const traceLipMask = () => {
    ctx.beginPath();
    if (outerLipPts.length >= 3) {
      const fmX = (outerLipPts[0].x + outerLipPts[outerLipPts.length - 1].x) / 2;
      const fmY = (outerLipPts[0].y + outerLipPts[outerLipPts.length - 1].y) / 2;
      ctx.moveTo(fmX, fmY);
      for (let i = 0; i < outerLipPts.length; i++) {
        const next = outerLipPts[(i + 1) % outerLipPts.length];
        ctx.quadraticCurveTo(
          outerLipPts[i].x,
          outerLipPts[i].y,
          (outerLipPts[i].x + next.x) / 2,
          (outerLipPts[i].y + next.y) / 2
        );
      }
      ctx.closePath();
    }
    if (innerLipPts.length >= 3) {
      const imX = (innerLipPts[0].x + innerLipPts[innerLipPts.length - 1].x) / 2;
      const imY = (innerLipPts[0].y + innerLipPts[innerLipPts.length - 1].y) / 2;
      ctx.moveTo(imX, imY);
      for (let i = 0; i < innerLipPts.length; i++) {
        const next = innerLipPts[(i + 1) % innerLipPts.length];
        ctx.quadraticCurveTo(
          innerLipPts[i].x,
          innerLipPts[i].y,
          (innerLipPts[i].x + next.x) / 2,
          (innerLipPts[i].y + next.y) / 2
        );
      }
      ctx.closePath();
    }
  };

  ctx.filter = `blur(${Math.max(
    1,
    Math.round(faceSpan * (r.lipStyle === 'gradient_jelly' ? 0.022 : 0.008))
  )}px)`;
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = hexToRgba(r.lipColor, r.lipOpacity * intensity);
  traceLipMask();
  ctx.fill('evenodd');

  if (r.lipVelvetRichness > 0) {
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = hexToRgba(r.lipColor, r.lipVelvetRichness * intensity);
    traceLipMask();
    ctx.fill('evenodd');
  }

  if (r.lipStyle === 'gradient_jelly') {
    const lipCenter = pt(landmarks, 14, width, height);
    ctx.globalCompositeOperation = 'multiply';
    fillSoftRadialEllipse(
      ctx,
      lipCenter.x,
      lipCenter.y,
      faceSpan * 0.14,
      faceSpan * 0.048,
      0,
      r.lipColor,
      Math.min(0.65, r.lipOpacity * intensity)
    );
  }

  if (r.lipGloss > 0.15) {
    ctx.globalCompositeOperation = 'screen';
    const lowerLip = pt(landmarks, 17, width, height);
    const lipCenter = pt(landmarks, 14, width, height);
    fillSoftRadialEllipse(
      ctx,
      (lowerLip.x + lipCenter.x) / 2,
      (lowerLip.y + lipCenter.y) / 2,
      faceSpan * 0.085,
      faceSpan * 0.022,
      0,
      '#FFFFFF',
      0.38 * r.lipGloss * intensity
    );
  }

  ctx.restore();
  ctx.restore();
}
