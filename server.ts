import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_LOOK_KEYS = [
  'clean_girl',
  'soft_glam',
  'latte',
  'thai_glam',
  'douyin',
  'cherry_cola',
  'first_frost',
  'siren',
  'dark_romantic',
  'igari_blush',
  'strawberry',
  'y2k_frost',
] as const;

const LOOK_CATALOG_SUMMARY = `
1. clean_girl ("Clean Girl / Glass Skin", Everyday & Dewy): Soft warm bronzer, subtle outer-corner cluster lashes, pearl highlight, sheer peach-nude lip oil.
2. soft_glam ("Bronzed Soft Glam", Soft & Sculpted): Warm diffused bronzer & contour, champagne-bronze shimmer lid, wispy lashes, rosewood satin lip.
3. latte ("Espresso Latte", Soft & Sculpted): Rich bronzed terracotta contour, matte dark-espresso crease shadow, warm caramel-nude lip.
4. thai_glam ("Thai Editorial Glam", Soft & Sculpted): Lifted warm-terracotta bronzer & temple contour, defined brown-gold crease, crisp winged liner, full wispy cluster lashes, toasted-coral satin lip.
5. douyin ("Douyin Editorial", Everyday & Dewy): Diffused rose under-eye & cheek blush, champagne aegyo-sal shimmer, spiky manga cluster lashes, bitten berry gradient lip.
6. cherry_cola ("Cherry Cola / Bitten Berry", Bold & Editorial): Warm bronzed cheek contour, soft espresso tightline & wispy lashes, blurred oxblood-cherry stained lip (#6B1426) with glossy center.
7. first_frost ("First Frost / Icy Shimmer", Everyday & Dewy): Translucent icy pearl-silver lid shimmer (#EBF3FA), cool baby-pink high cheekbone blush, delicate wispy lashes, clear glass gloss.
8. siren ("Dark Siren / Fox Eye", Bold & Editorial): Charcoal-espresso smoky outer-V shadow, razor-sharp fox-eye wing, flared cat-eye cluster lashes, cool contour, deep plum lip.
9. dark_romantic ("Dark Romantic / Whimsigoth", Bold & Editorial): Smudged charcoal-plum kohl shadow, full dark cluster lashes, chiseled cool-taupe contour, deep garnet velvet lip (#4A0E1C).
10. igari_blush ("Igari High-Flush", Everyday & Dewy): High under-eye coral-rose watercolor blush across upper cheeks & nose bridge, spiky upper/lower lash accents, glossy peach lip.
11. strawberry ("Sunlit Berry", Everyday & Dewy): Sun-kissed bronzer + berry cheek/nose flush, tiny soft-brown freckles, light wispy lashes, juicy berry lip tint.
12. y2k_frost ("Y2K Frosted Chrome", Bold & Editorial): Cool silver-lilac shimmer lid, sculpted cool-taupe contour, spiky lashes, frosted rose-brown lip gloss.
`.trim();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /\b(503|429)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|try again/i.test(msg);
}

function shouldFallbackModel(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    isRetryableGeminiError(err) ||
    /\b404\b|NOT_FOUND|not found|unsupported|deprecated/i.test(msg)
  );
}

async function generateWithResilience(
  ai: GoogleGenAI,
  request: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
  }
) {
  const candidates: Array<{ model: string; thinkingLevel?: ThinkingLevel }> = [
    { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-2.5-flash' },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastErr: unknown;
  for (const candidate of candidates) {
    const retryDelays = [800, 1600];
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        return await ai.models.generateContent({
          model: candidate.model,
          contents: request.contents,
          config: {
            ...(candidate.thinkingLevel
              ? { thinkingConfig: { thinkingLevel: candidate.thinkingLevel } }
              : {}),
            systemInstruction: request.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: request.responseSchema,
          },
        });
      } catch (err) {
        lastErr = err;
        if (isRetryableGeminiError(err) && attempt < retryDelays.length) {
          await sleep(retryDelays[attempt]);
          continue;
        }
        if (shouldFallbackModel(err)) {
          break;
        }
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Studio stylist is temporarily busy.');
}

interface LocalCustomLook {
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

function buildLocalStylistFallback(
  message: string,
  scanContext: { faceShape?: string; undertone?: string; skinToneLabel?: string }
) {
  const q = message.toLowerCase();
  const faceNote = scanContext.faceShape ? ` for your ${scanContext.faceShape} proportions` : '';
  const toneNote = scanContext.undertone ? ` and ${scanContext.undertone} undertone` : '';
  const wantsMatte = /\b(matte|velvet|blur|blurred|suede|powder)\b/.test(q);
  const wantsGloss = /\b(gloss|glossy|jelly|glass|dewy|balm|oil|shiny|wet)\b/.test(q);
  const lipFinish: 'glossy' | 'velvet' = wantsMatte && !wantsGloss ? 'velvet' : 'glossy';

  let recommendedLookKey: (typeof VALID_LOOK_KEYS)[number] = 'soft_glam';
  let customLook: LocalCustomLook = {
    name: 'Bespoke Editorial Glow',
    lipLinerHex: '#592A22',
    lipFillHex: '#B6635E',
    lipFinish,
    blushHex: '#D87279',
    blushPlacement: 'cheekbones',
    bronzerHex: '#945B3B',
    shadowHex: '#7A4F3E',
    lashStyle: 'wispy',
  };
  let reply = `I curated a custom editorial look${faceNote}${toneNote} featuring soft terracotta-rose cheeks, defined lash clusters, and a blended lip combo.`;
  let placementTip = 'Sweep blush upward toward the temple and press the center lip shade into a blurred edge.';

  if (/\b(burmese|myanmar|thanaka|yangon|mandalay)\b/.test(q)) {
    recommendedLookKey = 'thai_glam';
    customLook = {
      name: 'Burmese Thanaka Sunlit Glam',
      lipLinerHex: '#5E2421',
      lipFillHex: '#9C383B',
      lipFinish: wantsMatte ? 'velvet' : 'glossy',
      blushHex: '#C95D5B',
      blushPlacement: 'cheekbones',
      bronzerHex: '#A66A38',
      shadowHex: '#B87A42',
      lashStyle: 'wispy',
    };
    reply = `Warm golden-tan thanaka radiance pairs effortlessly${faceNote}${toneNote} with terracotta-rose blush, rich espresso tightline lashes, and a glossy brick-berry lip combo.`;
    placementTip = 'Press warm golden-tan bronze lightly over cheekbones and bridge, then blur espresso liner at the outer corners.';
  } else if (/\b(thai|bangkok|bkk|sawadee|bridal)\b/.test(q)) {
    recommendedLookKey = 'thai_glam';
    customLook = {
      name: 'Bangkok Editorial Sunset',
      lipLinerHex: '#63291F',
      lipFillHex: '#BE5B4F',
      lipFinish,
      blushHex: '#D46E5A',
      blushPlacement: 'cheekbones',
      bronzerHex: '#9B5B35',
      shadowHex: '#844F34',
      lashStyle: 'wispy',
    };
    reply = `This warm Thai editorial palette${faceNote}${toneNote} sculpts the cheekbones with toasted terracotta warmth, lifted wispy lashes, and a sunset coral lip melt.`;
    placementTip = 'Angle bronzer upward from the tragus toward the outer cheekbone and flare longest lashes at the outer third.';
  } else if (/\b(douyin|manga|cbeauty|sugarplum|aegyo)\b/.test(q)) {
    recommendedLookKey = 'douyin';
    customLook = {
      name: 'Douyin Petal Shimmer',
      lipLinerHex: '#6E273B',
      lipFillHex: '#C75873',
      lipFinish: 'glossy',
      blushHex: '#E06E8B',
      blushPlacement: 'under-eye-igari',
      bronzerHex: '#946251',
      shadowHex: '#C98A99',
      lashStyle: 'douyin-spikes',
    };
    reply = `A luminous Douyin look${faceNote} highlights the under-eye apples with watercolor petal blush, spiky manga clusters, and a bitten rose-berry jelly lip.`;
    placementTip = 'Dab blush across the upper cheek apples and nose tip, then focus deeper berry tint inside the center seam.';
  } else if (/\b(90s|supermodel|cindy|naomi|mocha|espresso|brown)\b/.test(q)) {
    recommendedLookKey = 'latte';
    customLook = {
      name: '90s Supermodel Mocha',
      lipLinerHex: '#422019',
      lipFillHex: '#A06253',
      lipFinish: wantsGloss ? 'glossy' : 'velvet',
      blushHex: '#C27462',
      blushPlacement: 'cheekbones',
      bronzerHex: '#8A5236',
      shadowHex: '#684336',
      lashStyle: 'wispy',
    };
    reply = `Inspired by 90s runway glam${faceNote}${toneNote}, this palette pairs sculpted cocoa-brown contour and warm latte eyeshadow with a soft blurred mocha lip combo.`;
    placementTip = 'Blend espresso lip liner slightly inward at the mouth corners to create a pillowy 90s supermodel ombré.';
  } else if (/\b(cherry|cola|oxblood|wine|burgundy|bitten)\b/.test(q)) {
    recommendedLookKey = 'cherry_cola';
    customLook = {
      name: 'Cherry Cola Vinyl',
      lipLinerHex: '#3D1519',
      lipFillHex: '#871F31',
      lipFinish,
      blushHex: '#C2515E',
      blushPlacement: 'cheekbones',
      bronzerHex: '#8E5338',
      shadowHex: '#6B3B3A',
      lashStyle: 'wispy',
    };
    reply = `This Cherry Cola glaze${faceNote}${toneNote} melts deep espresso liner into translucent oxblood-cherry pigment and plush glass shine.`;
    placementTip = 'Keep eyes soft with tightlined espresso lashes so the stained cherry-berry lip stays the focal point.';
  } else if (/\b(siren|fox|cat|office|night|smoky|goth|dark|vampy)\b/.test(q)) {
    recommendedLookKey = 'siren';
    customLook = {
      name: 'Smoky Fox Siren',
      lipLinerHex: '#381520',
      lipFillHex: '#7A273B',
      lipFinish: wantsGloss ? 'glossy' : 'velvet',
      blushHex: '#B85C6E',
      blushPlacement: 'cheekbones',
      bronzerHex: '#7F5243',
      shadowHex: '#4D3639',
      lashStyle: 'siren-wing',
    };
    reply = `Sleek siren-wing lashes and smoky charcoal-espresso outer shading elongate your gaze${faceNote}, balanced by cool taupe sculpt and plum-berry lips.`;
    placementTip = 'Extend liner horizontally from the outer corner and sweep contour toward the upper temple.';
  } else if (/\b(clean|minimal|natural|everyday|dewy|glass)\b/.test(q)) {
    recommendedLookKey = 'clean_girl';
    customLook = {
      name: 'Glass Skin Dewy Glow',
      lipLinerHex: '#7B4C43',
      lipFillHex: '#C98578',
      lipFinish: 'glossy',
      blushHex: '#DE8885',
      blushPlacement: 'cheekbones',
      bronzerHex: '#9C694B',
      shadowHex: '#A67C68',
      lashStyle: 'wispy',
    };
    reply = `An effortless everyday glass-skin glow${faceNote}${toneNote} with whisper-soft bronzer, delicate outer lashes, and sheer peach-rose lip oil.`;
    placementTip = 'Keep pigment concentrated high on the cheekbones and sheer out the lip tint with a soft gloss center.';
  } else if (/\b(latte|caramel|toffee|gold|golden|bronze|warm)\b/.test(q)) {
    recommendedLookKey = 'latte';
    customLook = {
      name: 'Golden Honey Latte',
      lipLinerHex: '#592B1E',
      lipFillHex: '#B8694C',
      lipFinish,
      blushHex: '#D1765A',
      blushPlacement: 'sun-kissed-nose',
      bronzerHex: '#9B5D36',
      shadowHex: '#A16C3F',
      lashStyle: 'wispy',
    };
    reply = `Warm sunlit gold and caramel tones${faceNote}${toneNote} bring out golden radiance across lids, cheeks, and toasted terracotta lips.`;
    placementTip = 'Dust golden bronze softly across the nose bridge and outer orbital bone for seamless sunlit warmth.';
  } else if (/\b(strawberry|berry|igari|flush|sunlit|peach|coral|rose|pink)\b/.test(q)) {
    recommendedLookKey = q.includes('igari') ? 'igari_blush' : 'strawberry';
    const isBerry = /\b(berry|strawberry)\b/.test(q);
    customLook = {
      name: isBerry ? 'Sunlit Berry Flush' : 'Soft Rosewater Flush',
      lipLinerHex: isBerry ? '#682236' : '#733845',
      lipFillHex: isBerry ? '#BE4766' : '#D17386',
      lipFinish,
      blushHex: isBerry ? '#D45672' : '#E37C8E',
      blushPlacement: q.includes('igari') ? 'under-eye-igari' : 'sun-kissed-nose',
      bronzerHex: '#966248',
      shadowHex: '#AD6F7A',
      lashStyle: q.includes('igari') ? 'douyin-spikes' : 'wispy',
    };
    reply = `A fresh berry-rose watercolor flush${faceNote}${toneNote} sweeps across the upper cheeks and nose bridge with juicy ${lipFinish} lips.`;
    placementTip = 'Tap blush slightly higher on the malar cheek pad and carry a light whisper across the nose tip.';
  } else if (/\b(frost|icy|y2k|silver|lilac|chrome|cool)\b/.test(q)) {
    recommendedLookKey = 'y2k_frost';
    customLook = {
      name: 'Frosted Sugarplum Chrome',
      lipLinerHex: '#5E3848',
      lipFillHex: '#B67A92',
      lipFinish: 'glossy',
      blushHex: '#D684A4',
      blushPlacement: 'cheekbones',
      bronzerHex: '#84656E',
      shadowHex: '#9A88A8',
      lashStyle: 'douyin-spikes',
    };
    reply = `Cool sugarplum-silver shimmer and frosted rose-mauve gloss brighten the eyes and lips${faceNote} with soft cool-toned cheekbone sculpt.`;
    placementTip = 'Tap frosted pearl shimmer right onto the inner corner and center lid while keeping liner crisp.';
  }

  return {
    reply,
    recommendedLookKey,
    recommendedLookName: customLook.name,
    placementTip,
    isCustomLook: true,
    customLook,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/stylist', async (req, res) => {
    const body = req.body ?? {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Please enter a question for the LUMIÈRE Stylist.' });
      return;
    }

    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const activeLook = typeof body.activeLook === 'string' ? body.activeLook : 'clean_girl';
    const scanContext = body.scanContext && typeof body.scanContext === 'object' ? body.scanContext : {};

    try {
      const contextLines = [
        `Active Mirror Look Key: ${activeLook}`,
        scanContext.faceShape ? `Scanned Face Shape: ${scanContext.faceShape}` : null,
        scanContext.undertone ? `Scanned Undertone: ${scanContext.undertone}` : null,
        scanContext.colorSeason ? `Color Season: ${scanContext.colorSeason}` : null,
        scanContext.skinToneLabel ? `Model / Selected Skin Depth: ${scanContext.skinToneLabel}` : null,
        scanContext.detectedSkinHex ? `Detected Skin Hex: ${scanContext.detectedSkinHex}` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const transcript = history
        .map((item: { role?: string; text?: string }) =>
          `${item?.role === 'assistant' ? 'Stylist' : 'Client'}: ${String(item?.text || '').slice(0, 400)}`
        )
        .join('\n');

      const ai = getGeminiClient();
      const response = await generateWithResilience(ai, {
        contents: `Client Profile & Studio State:\n${contextLines || 'No face scan run yet — personalize gently based on their question and selected studio depth.'}\n\n${
          transcript ? `Recent conversation:\n${transcript}\n\n` : ''
        }Client Message: ${message}`,
        systemInstruction: `You are LUMIÈRE Stylist, a luxury editorial makeup artist and beauty concierge inside the LUMIÈRE.AI virtual studio.
Available 12 signature studio looks (always choose the closest anchor key from these exact IDs for recommendedLookKey):
${LOOK_CATALOG_SUMMARY}

Rules:
- Keep replies warm, concise, and tailored (2–4 crisp sentences). Never mention AI models, prompts, code, or backend systems.
- Always reference the user's face shape, undertone, color season, or skin depth when provided so the advice feels bespoke.
- Include one practical placement tip (for bronzer, cluster lashes, liner angle, or blush).
- Decide whether one of the 12 signature studio looks is a direct match (isCustomLook: false) OR if the user is asking for a vibe, era, color story, or hybrid aesthetic outside the 12 presets—such as "90s Supermodel", "Office Siren", "Burmese Girl / Thanaka Glam", "Thai Bridal Glam", "Coquette Balletcore", "Peach Fuzz", "Goth Grunge", or custom shade tweaks—in which case set isCustomLook: true and design a tailored bespoke palette in customLook!
- Even when isCustomLook is false, still fill customLook with harmonious hex codes matching recommendedLookKey so the schema is always complete.`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Concise, luxury editorial stylist answer (2-4 sentences).',
            },
            recommendedLookKey: {
              type: Type.STRING,
              description: `Closest anchor look key from: ${VALID_LOOK_KEYS.join(', ')}`,
            },
            recommendedLookName: {
              type: Type.STRING,
              description: 'Human-readable display title of the recommended or custom look.',
            },
            placementTip: {
              type: Type.STRING,
              description: 'One short actionable application tip tailored to the client.',
            },
            isCustomLook: {
              type: Type.BOOLEAN,
              description: 'True when creating a bespoke custom AI look tailored outside the 12 presets; false when directly matching one of the 12 signature presets.',
            },
            customLook: {
              type: Type.OBJECT,
              description: 'Custom pigment & placement spec to render directly onto the user face in the live mirror.',
              properties: {
                name: { type: Type.STRING, description: 'Editorial name of the bespoke look, e.g. "90s Supermodel Matte".' },
                lipLinerHex: { type: Type.STRING, description: 'Strict 6-digit hex color for outer lip liner, e.g. "#4A241D".' },
                lipFillHex: { type: Type.STRING, description: 'Strict 6-digit hex color for inner lip pigment, e.g. "#A65E53".' },
                lipFinish: { type: Type.STRING, description: 'Exact value: "glossy" or "velvet".' },
                blushHex: { type: Type.STRING, description: 'Strict 6-digit hex color for cheek blush, e.g. "#D16B7A".' },
                blushPlacement: { type: Type.STRING, description: 'Exact value: "cheekbones", "under-eye-igari", or "sun-kissed-nose".' },
                bronzerHex: { type: Type.STRING, description: 'Strict 6-digit hex color for bronzer & contour, e.g. "#8A5032".' },
                shadowHex: { type: Type.STRING, description: 'Strict 6-digit hex color for eyeshadow lid/crease, e.g. "#6E4438".' },
                lashStyle: { type: Type.STRING, description: 'Exact value: "wispy", "douyin-spikes", or "siren-wing".' },
              },
              required: [
                'name',
                'lipLinerHex',
                'lipFillHex',
                'lipFinish',
                'blushHex',
                'blushPlacement',
                'bronzerHex',
                'shadowHex',
                'lashStyle',
              ],
            },
          },
          required: ['reply', 'recommendedLookKey', 'recommendedLookName', 'placementTip', 'isCustomLook', 'customLook'],
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      const safeKey = VALID_LOOK_KEYS.includes(parsed.recommendedLookKey)
        ? parsed.recommendedLookKey
        : 'clean_girl';

      res.json({
        reply: parsed.reply || 'Here is a bespoke editorial pairing for your features.',
        recommendedLookKey: safeKey,
        recommendedLookName: parsed.recommendedLookName || safeKey,
        placementTip: parsed.placementTip || '',
        isCustomLook: Boolean(parsed.isCustomLook),
        customLook: parsed.customLook || null,
      });
    } catch (err) {
      // Never dump raw 503/JSON error payloads to UI; provide tailored keyword-calibrated palette fallback
      console.warn('Stylist fallback activated:', err instanceof Error ? err.message : err);
      res.json(buildLocalStylistFallback(message, scanContext));
    }
  });

  const normalizeRetailer = (candidate: unknown, fallbackStore: string): 'Konvy' | 'Eveandboy' | 'Sephora Thailand' => {
    const raw = String(candidate || '').toLowerCase();
    if (raw.includes('sephora')) return 'Sephora Thailand';
    if (raw.includes('eveandboy') || raw.includes('eve')) return 'Eveandboy';
    if (raw.includes('konvy')) return 'Konvy';
    if (fallbackStore === 'Sephora Thailand' || fallbackStore === 'Eveandboy' || fallbackStore === 'Konvy') {
      return fallbackStore;
    }
    return 'Konvy';
  };

  app.post('/api/vanity-kit', async (req, res) => {
    try {
      const body = req.body ?? {};
      const lookKey = typeof body.lookKey === 'string' ? body.lookKey : 'clean_girl';
      const lookName = typeof body.lookName === 'string' ? body.lookName : 'Clean Girl / Glass Skin';
      const lookVibe = typeof body.lookVibe === 'string' ? body.lookVibe : '';
      const skinToneLabel = typeof body.skinToneLabel === 'string' ? body.skinToneLabel : 'Light-Medium Warm';
      const undertone = typeof body.undertone === 'string' ? body.undertone : 'Neutral';
      const colorSeason = typeof body.colorSeason === 'string' ? body.colorSeason : 'True Autumn / Soft Harmony';
      const store = typeof body.store === 'string' ? body.store : 'Any Store (Best Match)';
      const budgetTier = typeof body.budgetTier === 'string' ? body.budgetTier : 'mid';
      const ownedProducts = typeof body.ownedProducts === 'string' ? body.ownedProducts.trim() : '';
      const customLookSummary =
        typeof body.customLookSummary === 'string' ? body.customLookSummary.trim() : '';

      const budgetDesc =
        budgetTier === 'budget'
          ? 'Budget / Drugstore (total under ฿1,500 THB — prioritize Thai drugstore, K-beauty, C-beauty, and accessible gems like 4U2, Srichand, Charmiss, Cathy Doll, Meilinda, La Glace, Peripera, Rom&nd, Bohktoh)'
          : budgetTier === 'luxury'
          ? 'Luxury Editorial (total ฿3,500+ THB — prestige & luxury artistry brands such as Rare Beauty, NARS, Dior, Charlotte Tilbury, Fenty Beauty, Hourglass, Makeup By Mario, YSL, Giorgio Armani)'
          : 'Mid-Range Studio (total between ฿1,500 and ฿3,500 THB — curated mix of cult mid-tier brands and standout Thai/Asian beauty icons like Rare Beauty minis, Clio, Rom&nd, 4U2, NARS, MAC, Inglot, Judydoll, Nessychoice)';

      const storeGuidance =
        store === 'Any Store (Best Match)'
          ? 'Mix and match the strongest Thai drugstore, K-beauty, and prestige picks across Konvy (konvy.com), Eveandboy (eveandboy.com), and Sephora Thailand (sephora.co.th) to optimize performance for the budget tier. On every step, set recommendedStore to the exact best store among Konvy, Eveandboy, or Sephora Thailand.'
          : store === 'Sephora Thailand'
          ? 'All 8 products should be realistically stocked at Sephora Thailand (sephora.co.th). Set recommendedStore to "Sephora Thailand" on each step.'
          : store === 'Eveandboy'
          ? 'All 8 products should be realistically stocked at Eveandboy Thailand (eveandboy.com). Set recommendedStore to "Eveandboy" on each step.'
          : 'All 8 products should be realistically stocked at Konvy Thailand (konvy.com). Set recommendedStore to "Konvy" on each step.';

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `Build a complete 8-step product routine in Thai Baht (THB) for:
- Look: ${lookName} (key: ${lookKey})
- Aesthetic Details: ${customLookSummary || lookVibe}
- Complexion / Skin Depth: ${skinToneLabel}
- Undertone: ${undertone}
- Color Season: ${colorSeason}
- Target Retailer: ${store} (${storeGuidance})
- Budget Tier: ${budgetDesc}
${ownedProducts ? `- Products Client Already Owns: ${ownedProducts}` : '- Products Client Already Owns: None listed'}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction: `You are LUMIÈRE.AI's luxury Thai & global beauty buyer and editorial makeup artist.
Return a complete, accurate 8-step real-world makeup routine in Thai Baht (THB ฿) tailored to the requested look, complexion, undertone, store, and budget tier.

You MUST return exactly 8 steps in this exact order:
1. Primer & Skin Prep
2. Foundation / Skin Tint
3. Concealer
4. Brows
5. Eyeshadow
6. Eyeliner & Wispy Lashes
7. Blush, Bronzer & Highlighter
8. Lip Liner & Gloss

${
  ownedProducts
    ? `CRITICAL — HONOR PRODUCTS CLIENT ALREADY OWNS (INCLUDING BROAD INPUTS):
The client listed owned products: "${ownedProducts}".
Check each of the 8 steps carefully. If ANY product in their owned list clearly covers that step's category (e.g. primer/sunscreen/serum -> Step 1; foundation/cushion/skin tint -> Step 2; concealer -> Step 3; brow gel/pencil -> Step 4; eyeshadow -> Step 5; eyeliner/lashes/mascara/lash glue -> Step 6; blush/bronzer/contour/highlighter -> Step 7; lip liner/lipstick/lip oil/gloss/tint -> Step 8):
- Set isOwned: true, estimatedThb: 0, and priceDisplay: "฿0".
- Set brandAndProduct to the client's exact owned product name (e.g. "Dior Foundation" or "4U2 Blush").
- Set shade to "From Your Bag" (or the exact shade they typed).
- Write formula-aware placementTip specifically explaining how to apply THEIR product to achieve the ${lookName} look (e.g., if they entered a broad name like "Dior Foundation", explain whether to sheer it out with hydrating prep or stipple lightly for skin-like coverage without caking).
- For broad or unspecified owned items (such as "Dior Foundation", "NARS Concealer", "4U2 Blush" without a shade/formula specified), populate optionalShadeMatch with a helpful one-line optional shade-match pick tailored to ${skinToneLabel} (${undertone}), e.g. "Optional Shade-Match Pick: Dior Forever Skin Glow in 2W Warm (~฿2,450 at Sephora Thailand)". Otherwise leave optionalShadeMatch as "".
For steps NOT covered by their owned list, set isOwned: false, optionalShadeMatch: "", and recommend a real store product.`
    : 'Set isOwned: false and optionalShadeMatch: "" on all 8 steps.'
}

Rules:
- Every estimatedThb must be an integer in Thai Baht (THB) realistic for Thailand retail (and strictly 0 for isOwned steps), and totalEstimatedThb must equal the sum of ONLY the non-owned steps where estimatedThb > 0.
- Provide exact shade names suited for ${skinToneLabel} (${undertone} undertone).
- Keep searchQuery short and clean (e.g. "4U2 Serum Tint" or "Rare Beauty Warm Wishes Bronzer Stick") so searching on the recommendedStore finds real product listings.
- Never mention code or AI models. If ownedProducts are supplied, give a concise, practical ownedTip summarizing how their owned items anchor the look.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: '1-2 sentence overview explaining why these 8 shades & textures suit the look and skin tone.',
              },
              ownedTip: {
                type: Type.STRING,
                description: 'If the user listed products they already own, a short tip on how to use them first; otherwise empty string.',
              },
              totalEstimatedThb: {
                type: Type.INTEGER,
                description: 'Sum of the non-owned step estimatedThb integers (excluding ฿0 owned steps).',
              },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.INTEGER },
                    stepTitle: { type: Type.STRING },
                    brandAndProduct: { type: Type.STRING },
                    shade: { type: Type.STRING },
                    estimatedThb: { type: Type.INTEGER },
                    priceDisplay: {
                      type: Type.STRING,
                      description: 'Formatted estimated price e.g. "~฿299" or "฿0" if owned.',
                    },
                    placementTip: {
                      type: Type.STRING,
                      description: 'Concise 1-2 line formula-aware application & placement tip.',
                    },
                    optionalShadeMatch: {
                      type: Type.STRING,
                      description: 'For broad owned inputs (e.g. "Dior Foundation"), an optional curated shade-match pick; empty string otherwise.',
                    },
                    searchQuery: {
                      type: Type.STRING,
                      description: 'Clean brand + product search query for store search.',
                    },
                    recommendedStore: {
                      type: Type.STRING,
                      description: 'Exact retailer name from: Konvy, Eveandboy, Sephora Thailand',
                    },
                    isOwned: {
                      type: Type.BOOLEAN,
                      description: 'True if covered by Products Client Already Owns; false otherwise.',
                    },
                  },
                  required: [
                    'stepNumber',
                    'stepTitle',
                    'brandAndProduct',
                    'shade',
                    'estimatedThb',
                    'priceDisplay',
                    'placementTip',
                    'optionalShadeMatch',
                    'searchQuery',
                    'recommendedStore',
                    'isOwned',
                  ],
                },
              },
            },
            required: ['summary', 'ownedTip', 'totalEstimatedThb', 'steps'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      const steps = (Array.isArray(parsed.steps) ? parsed.steps.slice(0, 8) : []).map(
        (s: Record<string, unknown>) => {
          const isOwned = Boolean(s?.isOwned);
          const est = isOwned ? 0 : Math.max(0, Number(s?.estimatedThb) || 0);
          return {
            ...s,
            isOwned,
            estimatedThb: est,
            priceDisplay: isOwned ? '฿0' : String(s?.priceDisplay || `~฿${est}`),
            optionalShadeMatch: typeof s?.optionalShadeMatch === 'string' ? s.optionalShadeMatch.trim() : '',
            recommendedStore: normalizeRetailer(s?.recommendedStore, store),
          };
        }
      );
      const computedTotal = steps.reduce(
        (acc: number, s: { estimatedThb?: number; isOwned?: boolean }) =>
          acc + (s.isOwned ? 0 : Number(s?.estimatedThb) || 0),
        0
      );

      res.json({
        summary: parsed.summary || `Curated 8-step ${lookName} routine for ${skinToneLabel}.`,
        ownedTip: parsed.ownedTip || '',
        totalEstimatedThb: computedTotal,
        steps,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to build vanity kit right now.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/vanity-kit/swap', async (req, res) => {
    try {
      const body = req.body ?? {};
      const stepNumber = Number(body.stepNumber) || 1;
      const stepTitle = typeof body.stepTitle === 'string' ? body.stepTitle : 'Base';
      const currentBrandAndProduct =
        typeof body.currentBrandAndProduct === 'string' ? body.currentBrandAndProduct : '';
      const lookKey = typeof body.lookKey === 'string' ? body.lookKey : 'clean_girl';
      const lookName = typeof body.lookName === 'string' ? body.lookName : 'Clean Girl / Glass Skin';
      const lookVibe = typeof body.lookVibe === 'string' ? body.lookVibe : '';
      const skinToneLabel = typeof body.skinToneLabel === 'string' ? body.skinToneLabel : 'Light-Medium Warm';
      const undertone = typeof body.undertone === 'string' ? body.undertone : 'Neutral';
      const colorSeason = typeof body.colorSeason === 'string' ? body.colorSeason : 'Soft Autumn';
      const store = typeof body.store === 'string' ? body.store : 'Any Store (Best Match)';
      const budgetTier = typeof body.budgetTier === 'string' ? body.budgetTier : 'mid';
      const ownedProducts = typeof body.ownedProducts === 'string' ? body.ownedProducts.trim() : '';

      const budgetDesc =
        budgetTier === 'budget'
          ? 'Budget / Everyday (Thailand drugstore, K-beauty, C-beauty — roughly ฿150–฿450 THB per single step)'
          : budgetTier === 'luxury'
          ? 'Luxury Editorial (Sephora prestige artistry — roughly ฿900–฿2,400 THB per single step)'
          : 'Mid-Range Studio (balanced Asian beauty & mid-tier cult picks — roughly ฿350–฿950 THB per single step)';

      const storeGuidance =
        store === 'Any Store (Best Match)'
          ? 'Pick the best single alternative stocked at Konvy, Eveandboy, or Sephora Thailand and set recommendedStore accordingly.'
          : `Pick a product realistically stocked at ${store} and set recommendedStore to "${store}".`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `Recommend ONE fresh alternative product + shade for Step ${stepNumber} (${stepTitle}):
- Currently Shown Product (DO NOT repeat this): ${currentBrandAndProduct || 'None'}
- Look: ${lookName} (key: ${lookKey}) — ${lookVibe}
- Complexion: ${skinToneLabel} (${undertone} undertone, ${colorSeason})
- Store Preference: ${store} (${storeGuidance})
- Budget Tier: ${budgetDesc}
${ownedProducts ? `- Client Already Owns: ${ownedProducts}` : ''}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction: `You are LUMIÈRE.AI's Thai & global beauty buyer. Return ONE replacement purchasable product for the requested step that is clearly different from "${currentBrandAndProduct}" (choose a different brand or formula). Match the shade to ${skinToneLabel} (${undertone} undertone), keep estimatedThb realistic in Thai Baht (integer > 0), and set recommendedStore to one of: Konvy, Eveandboy, Sephora Thailand.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              stepNumber: { type: Type.INTEGER },
              stepTitle: { type: Type.STRING },
              brandAndProduct: { type: Type.STRING },
              shade: { type: Type.STRING },
              estimatedThb: { type: Type.INTEGER },
              priceDisplay: { type: Type.STRING },
              placementTip: { type: Type.STRING },
              searchQuery: { type: Type.STRING },
              recommendedStore: { type: Type.STRING },
            },
            required: [
              'stepNumber',
              'stepTitle',
              'brandAndProduct',
              'shade',
              'estimatedThb',
              'priceDisplay',
              'placementTip',
              'searchQuery',
              'recommendedStore',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      const est = Math.max(1, Number(parsed.estimatedThb) || 0);
      res.json({
        stepNumber,
        stepTitle: parsed.stepTitle || stepTitle,
        brandAndProduct: parsed.brandAndProduct,
        shade: parsed.shade,
        estimatedThb: est,
        priceDisplay: parsed.priceDisplay || `~฿${est}`,
        placementTip: parsed.placementTip || '',
        optionalShadeMatch: '',
        searchQuery: parsed.searchQuery || parsed.brandAndProduct || stepTitle,
        recommendedStore: normalizeRetailer(parsed.recommendedStore, store),
        isOwned: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to swap item right now.';
      res.status(500).json({ error: msg });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LUMIÈRE.AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
