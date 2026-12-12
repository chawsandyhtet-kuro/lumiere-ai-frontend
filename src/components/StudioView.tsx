import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { FaceLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Image as ImageIcon,
  MessageSquareHeart,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  classifySkinHexTier,
  FROZEN_MODEL_IMAGE,
  getLookByKey,
  getSkinToneById,
  LOOK_CATEGORIES,
  LookCategory,
  LookKey,
  MAKEUP_LOOKS,
  MODEL_SKIN_TONES,
  ModelSkinToneId,
  SkinCalibrationTier,
} from '../data/looks';
import {
  analyzeFaceWithBackend,
  askLumiereStylist,
  CustomAiLook,
  FaceAnalysisResponse,
  renderHdStudioLook,
  resolveLookKey,
} from '../services/lumiereApi';
import { renderMakeupOnCanvas } from '../utils/arMakeupRenderer';
import { createVideoFaceLandmarker, getSharedImageFaceLandmarker } from '../utils/faceLandmarker';
import { getRecoloredModelCanvas } from '../utils/skinRecolor';

interface StudioViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
  selectedSkinToneId: ModelSkinToneId;
  onSelectSkinTone: (id: ModelSkinToneId) => void;
  analysis: FaceAnalysisResponse | null;
  onAnalysisComplete: (result: FaceAnalysisResponse) => void;
  onOpenVanityKit: () => void;
}

type InputMode = 'camera' | 'upload' | 'demo';

interface StylistMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendedLookKey?: LookKey;
  recommendedLookName?: string;
  placementTip?: string;
  isCustomLook?: boolean;
  customLook?: CustomAiLook | null;
}

const STYLIST_QUICK_CHIPS = [
  'Give me a 90s Supermodel look',
  'Best glam for a night out?',
  'Everyday look for my face shape',
];

const staticLandmarkCache = new Map<string, NormalizedLandmark[]>();

export function StudioView({
  selectedLookKey,
  onSelectLook,
  selectedSkinToneId,
  onSelectSkinTone,
  analysis,
  onAnalysisComplete,
  onOpenVanityKit,
}: StudioViewProps) {
  const [inputMode, setInputMode] = useState<InputMode>('camera');
  const [activeCategory, setActiveCategory] = useState<LookCategory>('all');
  const [intensity, setIntensity] = useState<number>(88);
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [splitEnabled, setSplitEnabled] = useState<boolean>(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);

  // Camera & MediaPipe state
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [landmarkerReady, setLandmarkerReady] = useState(false);
  const [landmarkerLoading, setLandmarkerLoading] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);

  // Upload Portrait state (kept strictly separate from Demo Portrait)
  const [uploadedFile, setUploadedFile] = useState<Blob | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadLandmarks, setUploadLandmarks] = useState<NormalizedLandmark[] | null>(null);

  // Studio Demo Portrait state (frozen head-to-shoulders portrait)
  const [demoFile, setDemoFile] = useState<Blob | null>(null);
  const [demoLandmarks, setDemoLandmarks] = useState<NormalizedLandmark[] | null>(
    staticLandmarkCache.get(FROZEN_MODEL_IMAGE) || null
  );

  const [hdRenderedUrl, setHdRenderedUrl] = useState<string | null>(null);
  const [hdRendering, setHdRendering] = useState(false);
  const [hdError, setHdError] = useState<string | null>(null);

  // Backend Analysis & Technical Metrics state
  const [analyzing, setAnalyzing] = useState(false);
  const [slowColdStart, setSlowColdStart] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [capturedThumbUrl, setCapturedThumbUrl] = useState<string | null>(null);
  const [showTechMetrics, setShowTechMetrics] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // AI Personal Beauty Stylist state
  const [stylistMessages, setStylistMessages] = useState<StylistMessage[]>([]);
  const [stylistInput, setStylistInput] = useState('');
  const [stylistLoading, setStylistLoading] = useState(false);
  const [stylistError, setStylistError] = useState<string | null>(null);
  const [activeCustomLook, setActiveCustomLook] = useState<CustomAiLook | null>(null);

  // Refs
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const splitTargetRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const arCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const demoSkinCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadedImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);

  const activeLook = getLookByKey(selectedLookKey);
  const selectedSkinTone = getSkinToneById(selectedSkinToneId);
  const activeLookRef = useRef(activeLook);
  const activeCustomLookRef = useRef<CustomAiLook | null>(activeCustomLook);
  const intensityRef = useRef(intensity);
  const splitRef = useRef({ enabled: splitEnabled, percent: splitPercent });
  const detectedToneTierRef = useRef<SkinCalibrationTier>(
    classifySkinHexTier(analysis?.color_profile?.detected_skin_hex)
  );

  const activeStaticUrl =
    inputMode === 'demo' ? selectedSkinTone.imageUrl : inputMode === 'upload' ? uploadedPreviewUrl : null;
  const activeStaticLandmarks = inputMode === 'demo' ? demoLandmarks : uploadLandmarks;

  const filteredLooks =
    activeCategory === 'all'
      ? MAKEUP_LOOKS
      : MAKEUP_LOOKS.filter((l) => l.category === activeCategory);

  useEffect(() => {
    activeLookRef.current = activeLook;
  }, [activeLook]);

  useEffect(() => {
    activeCustomLookRef.current = activeCustomLook;
  }, [activeCustomLook]);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    splitRef.current = { enabled: splitEnabled, percent: splitPercent };
  }, [splitEnabled, splitPercent]);

  useEffect(() => {
    detectedToneTierRef.current = classifySkinHexTier(analysis?.color_profile?.detected_skin_hex);
  }, [analysis?.color_profile?.detected_skin_hex]);

  const ensureVideoLandmarker = useCallback(async () => {
    if (videoLandmarkerRef.current) return videoLandmarkerRef.current;
    setLandmarkerLoading(true);
    try {
      videoLandmarkerRef.current = await createVideoFaceLandmarker();
      setLandmarkerReady(true);
      return videoLandmarkerRef.current;
    } finally {
      setLandmarkerLoading(false);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setFaceDetected(false);
  }, []);

  const loadDemoPortraitBlob = useCallback(async (toneId: ModelSkinToneId = selectedSkinToneId) => {
    const tone = getSkinToneById(toneId);
    setHdRenderedUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setHdError(null);
    setAnalysisError(null);
    const cached = staticLandmarkCache.get(tone.imageUrl) || null;
    if (cached) setDemoLandmarks(cached);

    if (!demoFile) {
      try {
        const resp = await fetch(tone.imageUrl);
        const blob = await resp.blob();
        setDemoFile(blob);
      } catch {
        setAnalysisError('Could not load demo portrait.');
      }
    }
  }, [selectedSkinToneId, demoFile]);

  const startCamera = useCallback(async (forcePrompt = false) => {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera access is unavailable or blocked in this window.');
      return;
    }

    if (!forcePrompt && navigator.permissions?.query) {
      try {
        const perm = await navigator.permissions.query({ name: 'camera' as PermissionName });
        if (perm.state === 'denied') {
          setCameraError(
            'Camera access is blocked in your browser settings. Allow camera permission or try the Studio Demo AI or Upload Photo below.'
          );
          return;
        }
      } catch {
        // permissions.query('camera') unsupported on some browsers; fall through to getUserMedia
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
      }

      ensureVideoLandmarker().catch(() => {
        // Non-fatal if offline; camera preview continues
      });

      const renderFrame = () => {
        const video = videoRef.current;
        const canvas = arCanvasRef.current;
        if (!video || !canvas || video.readyState < 2) {
          rafRef.current = requestAnimationFrame(renderFrame);
          return;
        }

        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw;
          canvas.height = vh;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, vw, vh);
          const landmarker = videoLandmarkerRef.current;
          if (landmarker && video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            try {
              const result = landmarker.detectForVideo(video, performance.now());
              const lm = result.faceLandmarks?.[0];
              if (lm) {
                setFaceDetected(true);
                const effectiveSplit = splitRef.current.enabled
                  ? 100 - splitRef.current.percent
                  : undefined;

                if (typeof effectiveSplit === 'number') {
                  // Because both video and canvas use -scale-x-100, left of screen = [effectiveSplit..100%] in raw canvas
                  ctx.save();
                  ctx.beginPath();
                  ctx.rect(0, 0, (effectiveSplit / 100) * vw, vh);
                  ctx.clip();
                  renderMakeupOnCanvas(
                    ctx,
                    lm,
                    activeLookRef.current,
                    intensityRef.current,
                    vw,
                    vh,
                    {
                      toneTier: detectedToneTierRef.current,
                      customLook: activeCustomLookRef.current,
                    }
                  );
                  ctx.restore();
                } else {
                  renderMakeupOnCanvas(
                    ctx,
                    lm,
                    activeLookRef.current,
                    intensityRef.current,
                    vw,
                    vh,
                    {
                      toneTier: detectedToneTierRef.current,
                      customLook: activeCustomLookRef.current,
                    }
                  );
                }
              } else {
                setFaceDetected(false);
              }
            } catch {
              // ignore transient frame error
            }
          }
        }

        rafRef.current = requestAnimationFrame(renderFrame);
      };

      rafRef.current = requestAnimationFrame(renderFrame);
    } catch {
      setCameraError('Live camera access is unavailable or blocked in this window.');
    }
  }, [ensureVideoLandmarker, stopCamera]);

  useEffect(() => {
    if (inputMode === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [inputMode, startCamera, stopCamera]);

  // Keep demo portrait synchronized if user switches skin tone while in Demo mode
  useEffect(() => {
    if (inputMode === 'demo') {
      loadDemoPortraitBlob(selectedSkinToneId);
    }
  }, [inputMode, selectedSkinToneId, loadDemoPortraitBlob]);

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl && uploadedPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedPreviewUrl);
      }
      if (hdRenderedUrl && hdRenderedUrl.startsWith('blob:')) {
        URL.revokeObjectURL(hdRenderedUrl);
      }
      if (capturedThumbUrl && capturedThumbUrl.startsWith('blob:')) {
        URL.revokeObjectURL(capturedThumbUrl);
      }
      videoLandmarkerRef.current?.close();
    };
  }, []);

  const detectStaticImageLandmarks = useCallback(
    async (imgEl: HTMLImageElement, mode: 'demo' | 'upload', sourceUrl?: string) => {
      if (sourceUrl && staticLandmarkCache.has(sourceUrl)) {
        const cached = staticLandmarkCache.get(sourceUrl)!;
        if (mode === 'demo') setDemoLandmarks(cached);
        else setUploadLandmarks(cached);
        return;
      }
      try {
        const landmarker = await getSharedImageFaceLandmarker();
        const result = landmarker.detect(imgEl);
        const lm = result.faceLandmarks?.[0] || null;
        if (lm && sourceUrl && !sourceUrl.startsWith('blob:')) {
          staticLandmarkCache.set(sourceUrl, lm);
        }
        if (mode === 'demo') setDemoLandmarks(lm);
        else setUploadLandmarks(lm);
      } catch {
        if (mode === 'demo') setDemoLandmarks(null);
        else setUploadLandmarks(null);
      }
    },
    []
  );

  useEffect(() => {
    if (inputMode === 'camera' || !activeStaticUrl || hdRenderedUrl || activeStaticLandmarks) return;
    const img = uploadedImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      detectStaticImageLandmarks(img, inputMode, activeStaticUrl);
    }
  }, [inputMode, activeStaticUrl, hdRenderedUrl, activeStaticLandmarks, detectStaticImageLandmarks]);

  // Recolor ONLY masked skin & neck pixels on the frozen Studio Demo Portrait
  useEffect(() => {
    if (inputMode !== 'demo' || hdRenderedUrl) return;
    const img = uploadedImgRef.current;
    const skinCanvas = demoSkinCanvasRef.current;
    if (!img || !img.complete || img.naturalWidth === 0 || !skinCanvas || !demoLandmarks) return;

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (skinCanvas.width !== w || skinCanvas.height !== h) {
      skinCanvas.width = w;
      skinCanvas.height = h;
    }
    const sctx = skinCanvas.getContext('2d');
    if (!sctx) return;

    const recolored = getRecoloredModelCanvas(img, demoLandmarks, selectedSkinToneId);
    sctx.clearRect(0, 0, w, h);
    if (recolored) {
      sctx.drawImage(recolored, 0, 0, w, h);
    } else {
      sctx.drawImage(img, 0, 0, w, h);
    }
  }, [inputMode, hdRenderedUrl, demoLandmarks, selectedSkinToneId]);

  // Draw static photo / demo portrait overlay
  useEffect(() => {
    if (inputMode === 'camera' || !activeStaticUrl || hdRenderedUrl) return;
    const canvas = photoCanvasRef.current;
    const img = uploadedImgRef.current;
    if (!canvas || !img || !img.complete || !activeStaticLandmarks) return;

    const w = img.naturalWidth || 900;
    const h = img.naturalHeight || 1200;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    renderMakeupOnCanvas(ctx, activeStaticLandmarks, activeLook, intensity, w, h, {
      skinToneId: inputMode === 'demo' ? selectedSkinToneId : undefined,
      toneTier:
        inputMode === 'demo'
          ? selectedSkinTone.tier
          : classifySkinHexTier(analysis?.color_profile?.detected_skin_hex),
      splitPercent: splitEnabled ? splitPercent : undefined,
      customLook: activeCustomLook,
    });
  }, [
    inputMode,
    activeStaticUrl,
    hdRenderedUrl,
    activeStaticLandmarks,
    activeLook,
    activeCustomLook,
    intensity,
    splitEnabled,
    splitPercent,
    selectedSkinToneId,
    selectedSkinTone.tier,
    analysis?.color_profile?.detected_skin_hex,
  ]);

  const handleFileSelected = (file: File) => {
    setCameraError(null);
    setHdRenderedUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setHdError(null);
    setAnalysisError(null);
    setUploadLandmarks(null);
    setUploadedFile(file);

    const url = URL.createObjectURL(file);
    setUploadedPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
    setInputMode('upload');
  };

  const handleLoadDemoPortrait = async () => {
    setCameraError(null);
    setInputMode('demo');
    await loadDemoPortraitBlob(selectedSkinToneId);
  };

  const updateSplitFromClientX = (clientX: number) => {
    const el = splitTargetRef.current || viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPercent(Math.max(8, Math.min(92, Math.round(pct))));
  };

  const handleSaveLookSnapshot = () => {
    if (inputMode === 'camera') {
      const video = videoRef.current;
      const overlay = arCanvasRef.current;
      if (!video || !cameraReady || video.readyState < 2) return;
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, w, h);
      if (overlay && overlay.width > 0) {
        ctx.drawImage(overlay, 0, 0, w, h);
      }
      downloadCanvasPng(out, `lumiere-${activeCustomLook ? 'custom-ai' : activeLook.key}-live.png`);
      return;
    }

    const img = uploadedImgRef.current;
    const demoSkin = demoSkinCanvasRef.current;
    const overlay = photoCanvasRef.current;
    if (!img || !img.complete) return;
    const w = img.naturalWidth || 900;
    const h = img.naturalHeight || 1200;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    if (inputMode === 'demo' && !hdRenderedUrl && demoSkin && demoSkin.width > 0) {
      ctx.drawImage(demoSkin, 0, 0, w, h);
    } else {
      ctx.drawImage(img, 0, 0, w, h);
    }
    if (!hdRenderedUrl && overlay && overlay.width > 0) {
      ctx.drawImage(overlay, 0, 0, w, h);
    }
    downloadCanvasPng(out, `lumiere-${activeCustomLook ? 'custom-ai' : activeLook.key}-studio.png`);
  };

  const getActivePhotoBlob = async (): Promise<Blob | null> => {
    if (inputMode === 'demo') {
      if (demoSkinCanvasRef.current && demoSkinCanvasRef.current.width > 0) {
        return await new Promise<Blob | null>((resolve) => {
          demoSkinCanvasRef.current?.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
        });
      }
      return demoFile;
    }
    return uploadedFile;
  };

  const handleCaptureAndAnalyze = async () => {
    setAnalysisError(null);
    setAnalyzing(true);
    setSlowColdStart(false);

    const slowTimer = window.setTimeout(() => {
      setSlowColdStart(true);
    }, 5500);

    try {
      let fileToAnalyze: Blob | null = null;

      if (inputMode === 'camera') {
        const video = videoRef.current;
        if (!video || !cameraReady || video.readyState < 2) {
          throw new Error('Turn on your camera or switch to Studio Demo Portrait first.');
        }
        const captureCanvas = document.createElement('canvas');
        captureCanvas.width = video.videoWidth || 640;
        captureCanvas.height = video.videoHeight || 480;
        const cctx = captureCanvas.getContext('2d');
        if (!cctx) throw new Error('Could not capture camera frame.');
        cctx.translate(captureCanvas.width, 0);
        cctx.scale(-1, 1);
        cctx.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height);

        fileToAnalyze = await new Promise<Blob>((resolve, reject) => {
          captureCanvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to encode webcam frame.'))),
            'image/jpeg',
            0.92
          );
        });
      } else {
        const photoBlob = await getActivePhotoBlob();
        if (!photoBlob) {
          throw new Error('Please upload a portrait photo or load the Studio Demo Portrait first.');
        }
        fileToAnalyze = photoBlob;
      }

      const thumbUrl = URL.createObjectURL(fileToAnalyze);
      setCapturedThumbUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return thumbUrl;
      });

      const result = await analyzeFaceWithBackend(fileToAnalyze);
      onAnalysisComplete(result);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to analyze face right now. Please try again.'
      );
    } finally {
      window.clearTimeout(slowTimer);
      setAnalyzing(false);
      setSlowColdStart(false);
    }
  };

  const handleRenderHdStudioLook = async () => {
    const photoBlob = await getActivePhotoBlob();
    if (!photoBlob) {
      setHdError('Upload a photo or load the Studio Demo Portrait first.');
      return;
    }
    setHdError(null);
    setHdRendering(true);
    try {
      const pngUrl = await renderHdStudioLook(photoBlob, selectedLookKey);
      setHdRenderedUrl((prev) => {
        if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return pngUrl;
      });
    } catch (err) {
      setHdError(
        err instanceof Error ? err.message : 'Could not render Studio look. Please try again.'
      );
    } finally {
      setHdRendering(false);
    }
  };

  const handleAskStylist = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || stylistLoading) return;

    const userMsg: StylistMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      text: q,
    };
    const nextMessages = [...stylistMessages, userMsg];
    setStylistMessages(nextMessages);
    setStylistInput('');
    setStylistError(null);
    setStylistLoading(true);

    try {
      const resp = await askLumiereStylist({
        message: q,
        history: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        activeLook: selectedLookKey,
        scanContext: {
          faceShape: analysis?.geometry?.face_shape,
          undertone: analysis?.color_profile?.undertone || (inputMode === 'demo' ? selectedSkinTone.defaultUndertone : undefined),
          colorSeason: analysis?.color_profile?.color_season || (inputMode === 'demo' ? selectedSkinTone.defaultSeason : undefined),
          skinToneLabel: inputMode === 'demo' ? selectedSkinTone.label : undefined,
          detectedSkinHex: analysis?.color_profile?.detected_skin_hex,
        },
      });

      setStylistMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          text: resp.reply,
          recommendedLookKey: resp.recommendedLookKey,
          recommendedLookName: resp.recommendedLookName,
          placementTip: resp.placementTip,
          isCustomLook: resp.isCustomLook,
          customLook: resp.customLook || null,
        },
      ]);
    } catch (err) {
      setStylistError(err instanceof Error ? err.message : 'Stylist unavailable right now.');
    } finally {
      setStylistLoading(false);
    }
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
    } catch {
      // ignore
    }
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex((c) => (c === hex ? null : c)), 1600);
  };

  const colorProfile = analysis?.color_profile;
  const labL = colorProfile?.lab?.L ?? colorProfile?.lab?.l ?? colorProfile?.l_star ?? colorProfile?.L;
  const labA = colorProfile?.lab?.a ?? colorProfile?.a_star ?? colorProfile?.a;
  const labB = colorProfile?.lab?.b ?? colorProfile?.b_star ?? colorProfile?.b;
  const topMatch = analysis?.makeup_recommendation?.top_match;
  const runnerUp = analysis?.makeup_recommendation?.runner_up;
  const recommendationReason =
    analysis?.makeup_recommendation?.reason || topMatch?.reason || '';
  const recommendedKey = resolveLookKey(topMatch?.key || topMatch?.look || topMatch?.name);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
      {/* Studio Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 sm:mb-8">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-1.5">
            Real-Time AR Mirror · Personal Beauty Concierge
          </p>
          <h1 className="font-serif-editorial font-semibold text-3xl sm:text-5xl text-[#1E1B1C] tracking-tight leading-none">
            Live Virtual Studio
          </h1>
        </div>

        {/* Input Mode Switcher — Live Camera always stays clickable */}
        <div className="inline-flex items-center p-1 bg-white rounded-full border border-[#1E1B1C]/10 shadow-xs overflow-x-auto no-scrollbar max-w-full self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              setCameraError(null);
              if (inputMode === 'camera') {
                startCamera(true);
              } else {
                setInputMode('camera');
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              inputMode === 'camera'
                ? 'bg-[#D16B8A] text-white'
                : 'text-[#665E61] hover:text-[#1E1B1C]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Live Camera</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCameraError(null);
              setHdRenderedUrl((prev) => {
                if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
                return null;
              });
              setInputMode('upload');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              inputMode === 'upload'
                ? 'bg-[#D16B8A] text-white'
                : 'text-[#665E61] hover:text-[#1E1B1C]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Photo</span>
          </button>
          <button
            type="button"
            onClick={handleLoadDemoPortrait}
            className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              inputMode === 'demo'
                ? 'bg-[#D16B8A] text-white'
                : 'text-[#665E61] hover:text-[#1E1B1C]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Studio Demo Portrait</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-start">
        {/* LEFT PANEL: Full-Bleed AR Mirror / Demo + Swipeable Looks + Intensity + Capture */}
        <section className="lg:col-span-7 bg-white rounded-3xl p-4 sm:p-7 border border-[#1E1B1C]/8 shadow-[0_18px_50px_rgba(30,27,28,0.05)]">
          {/* Status & Snapshot Header */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-[#1E1B1C] truncate">
                Look:{' '}
                <span className="text-[#D16B8A]">
                  {activeCustomLook ? `Custom AI · ${activeCustomLook.name}` : activeLook.name}
                </span>
              </span>
              {activeCustomLook && (
                <button
                  type="button"
                  onClick={() => setActiveCustomLook(null)}
                  className="text-[10px] font-semibold text-[#665E61] hover:text-[#1E1B1C] underline shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-[#665E61]">
                {inputMode === 'camera'
                  ? landmarkerLoading
                    ? 'Loading face mesh...'
                    : faceDetected
                    ? '478-Point Lock'
                    : landmarkerReady
                    ? 'Center face'
                    : 'Mirror ready'
                  : hdRenderedUrl
                  ? 'Server HD Render'
                  : activeStaticLandmarks
                  ? 'Features Mapped'
                  : activeStaticUrl
                  ? 'Mapping...'
                  : 'Ready'}
              </span>
              <button
                type="button"
                onClick={handleSaveLookSnapshot}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F8] hover:bg-[#F8EBEF] text-[#1E1B1C] border border-[#1E1B1C]/10 text-[11px] font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-[#D16B8A]" />
                <span>Save Look Snapshot</span>
              </button>
            </div>
          </div>

          {/* MIRROR VIEWPORT (aspect-[3/4] on Mobile, aspect-[4/3] on Desktop) */}
          <div
            ref={viewportRef}
            onPointerDown={(e) => {
              if (!splitEnabled || hdRenderedUrl) return;
              setIsDraggingSplit(true);
              e.currentTarget.setPointerCapture(e.pointerId);
              updateSplitFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!isDraggingSplit || !splitEnabled || hdRenderedUrl) return;
              updateSplitFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              if (isDraggingSplit) {
                setIsDraggingSplit(false);
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            className={`relative w-full aspect-[3/4] md:aspect-[4/3] rounded-2xl overflow-hidden select-none flex items-center justify-center ${
              inputMode === 'camera'
                ? 'bg-[#1E1B1C] border border-[#1E1B1C]/10'
                : inputMode === 'demo'
                ? 'bg-[#F4F3EF]'
                : uploadedPreviewUrl
                ? 'bg-[#F4F3EF]'
                : 'bg-white'
            } ${splitEnabled && !hdRenderedUrl ? 'cursor-ew-resize touch-none' : ''}`}
          >
            {inputMode === 'camera' && (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover -scale-x-100"
                />
                <canvas
                  ref={arCanvasRef}
                  className="absolute inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none"
                />

                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1E1B1C] text-white p-6 text-center">
                    <div className="w-10 h-10 rounded-full border-2 border-[#D16B8A] border-t-transparent animate-spin mb-3" />
                    <p className="text-sm font-medium">Opening vanity mirror...</p>
                  </div>
                )}

                {cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF7F8] text-[#1E1B1C] p-6 sm:p-10 text-center z-10">
                    <div className="max-w-md w-full">
                      <div className="w-12 h-12 rounded-full bg-[#F8EBEF] flex items-center justify-center mx-auto mb-3.5">
                        <Camera className="w-5 h-5 text-[#D16B8A]" />
                      </div>
                      <h3 className="font-serif-editorial font-semibold text-xl text-[#1E1B1C] mb-1.5">
                        Camera Access Needed
                      </h3>
                      <p className="text-xs text-[#665E61] leading-relaxed mb-6">
                        {cameraError}
                      </p>
                      <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => startCamera(true)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Allow Camera Access</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleLoadDemoPortrait}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#1E1B1C] hover:bg-black/85 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Try Studio Demo AI</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white border border-[#1E1B1C]/15 hover:border-[#D16B8A] text-[#1E1B1C] text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#D16B8A]" />
                          <span>Upload Photo</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {inputMode === 'demo' && (
              <div className="w-full h-full flex items-center justify-center p-3 sm:p-5 bg-[#F4F3EF]">
                <div
                  ref={splitTargetRef}
                  className="relative h-full w-auto max-w-full aspect-[3/4] mx-auto"
                >
                  <div className="relative w-full h-full [mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
                    <img
                      ref={uploadedImgRef}
                      src={hdRenderedUrl || selectedSkinTone.imageUrl}
                      crossOrigin="anonymous"
                      alt="Studio head-to-shoulders demo portrait"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        if (!hdRenderedUrl) {
                          detectStaticImageLandmarks(e.currentTarget, 'demo', selectedSkinTone.imageUrl);
                        }
                      }}
                      className="w-full h-full object-contain object-center"
                    />
                    {!hdRenderedUrl && (
                      <canvas
                        ref={demoSkinCanvasRef}
                        className="absolute inset-0 w-full h-full object-contain object-center pointer-events-none"
                      />
                    )}
                    {!hdRenderedUrl && (
                      <canvas
                        ref={photoCanvasRef}
                        className="absolute inset-0 w-full h-full object-contain object-center pointer-events-none"
                      />
                    )}
                  </div>
                  {splitEnabled && !hdRenderedUrl && (
                    <div
                      style={{ left: `${splitPercent}%` }}
                      className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(30,27,28,0.45)] pointer-events-none z-20"
                    >
                      <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-[#1E1B1C] shadow-md border border-black/10 flex items-center justify-center">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#D16B8A]" />
                      </div>
                      <span className="absolute top-3 -left-16 bg-[#1E1B1C]/85 text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
                        Before
                      </span>
                      <span className="absolute top-3 left-2.5 bg-[#D16B8A] text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
                        After
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {inputMode === 'upload' && (
              <>
                {uploadedPreviewUrl ? (
                  <div
                    ref={splitTargetRef}
                    className="relative w-full h-full flex items-center justify-center"
                  >
                    <img
                      ref={uploadedImgRef}
                      src={hdRenderedUrl || uploadedPreviewUrl}
                      crossOrigin="anonymous"
                      alt="Uploaded portrait for virtual makeup"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        if (!hdRenderedUrl) {
                          detectStaticImageLandmarks(e.currentTarget, 'upload', uploadedPreviewUrl);
                        }
                      }}
                      className="w-full h-full object-contain object-center"
                    />
                    {!hdRenderedUrl && (
                      <canvas
                        ref={photoCanvasRef}
                        className="absolute inset-0 w-full h-full object-contain object-center pointer-events-none"
                      />
                    )}
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleFileSelected(file);
                    }}
                    className="w-full h-full flex flex-col items-center justify-center bg-white border-2 border-dashed border-[#E2CDD3] rounded-2xl p-6 text-center"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#FAF7F8] border border-[#E2CDD3] flex items-center justify-center mb-4">
                      <Camera className="w-5 h-5 text-[#D16B8A]" />
                    </div>
                    <p className="text-base font-semibold text-[#1E1B1C] mb-1.5">
                      Upload a front-facing selfie
                    </p>
                    <p className="text-xs text-[#665E61] max-w-xs mb-5 leading-relaxed">
                      Choose a clear, evenly lit portrait or drag and drop a JPG, PNG, or WebP photo here.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Choose Photo</span>
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Shared hidden file input accessible from Upload Photo & Camera Fallback */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelected(file);
                e.target.value = '';
              }}
            />

            {/* Draggable Before / After Split Handle (Camera & Upload) */}
            {splitEnabled &&
              !hdRenderedUrl &&
              inputMode !== 'demo' &&
              (inputMode === 'camera' ? cameraReady : Boolean(uploadedPreviewUrl)) && (
                <div
                  style={{ left: `${splitPercent}%` }}
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(30,27,28,0.45)] pointer-events-none z-20"
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-[#1E1B1C] shadow-md border border-black/10 flex items-center justify-center">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#D16B8A]" />
                  </div>
                  <span className="absolute top-3 -left-16 bg-[#1E1B1C]/85 text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
                    Before
                  </span>
                  <span className="absolute top-3 left-2.5 bg-[#D16B8A] text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
                    After
                  </span>
                </div>
              )}
          </div>

          {/* Demo Model Skin Tone 4-Swatch Selector (in Demo Mode) */}
          {inputMode === 'demo' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-[#FAF7F8] border border-[#1E1B1C]/6">
              <span className="text-xs font-semibold text-[#1E1B1C]">
                Demo Skin Tone: <span className="text-[#D16B8A]">{selectedSkinTone.label}</span>
              </span>
              <div className="flex items-center gap-2.5">
                {MODEL_SKIN_TONES.map((tone) => {
                  const isToneActive = tone.id === selectedSkinToneId;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => onSelectSkinTone(tone.id)}
                      title={tone.label}
                      aria-label={`Use ${tone.label} studio demo portrait`}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        isToneActive
                          ? 'border-[#D16B8A] scale-110 ring-2 ring-[#D16B8A]/30'
                          : 'border-white shadow-xs hover:scale-105'
                      }`}
                      style={{ backgroundColor: tone.swatchHex }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Category Filter Underline Bar + Swipeable 12-Look Selector Directly Below Mirror */}
          <div className="mt-4">
            <div className="flex items-center gap-5 overflow-x-auto no-scrollbar border-b border-[#1E1B1C]/10 mb-3">
              {LOOK_CATEGORIES.map((cat) => {
                const isCatActive = cat.id === activeCategory;
                const count =
                  cat.id === 'all'
                    ? MAKEUP_LOOKS.length
                    : MAKEUP_LOOKS.filter((l) => l.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`pb-2.5 -mb-px border-b-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      isCatActive
                        ? 'border-[#D16B8A] text-[#1E1B1C]'
                        : 'border-transparent text-[#665E61] hover:text-[#1E1B1C]'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span className="text-[11px] font-normal text-[#665E61]/75">· {count}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-nowrap md:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-1 snap-x">
              {filteredLooks.map((look) => {
                const isSelected = !activeCustomLook && look.key === selectedLookKey;
                return (
                  <button
                    key={look.key}
                    type="button"
                    onClick={() => {
                      setActiveCustomLook(null);
                      onSelectLook(look.key);
                      if (hdRenderedUrl) {
                        setHdRenderedUrl((prev) => {
                          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
                          return null;
                        });
                      }
                    }}
                    className={`snap-start px-3.5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#D16B8A] text-white shadow-xs'
                        : 'bg-[#FAF7F8] text-[#665E61] hover:bg-[#F8EBEF] hover:text-[#1E1B1C]'
                    }`}
                  >
                    {look.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Intensity Slider & Drag Before/After Toggle */}
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#FAF7F8]">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[#1E1B1C] mb-2">
                <span>Intensity</span>
                <span className="font-mono-tabular text-[#D16B8A]">{intensity}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                aria-label="Makeup intensity"
                className="w-full lumiere-range"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-[#1E1B1C] mb-2">
                <button
                  type="button"
                  onClick={() => setSplitEnabled((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E1B1C] hover:text-[#D16B8A]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#D16B8A]" />
                  <span>Before / After Slider: {splitEnabled ? 'On' : 'Off'}</span>
                </button>
                {splitEnabled && (
                  <span className="font-mono-tabular text-[#665E61]">{splitPercent}%</span>
                )}
              </div>
              <input
                type="range"
                min={8}
                max={92}
                value={splitPercent}
                disabled={!splitEnabled}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                aria-label="Before and after split position"
                className={`w-full lumiere-range ${!splitEnabled ? 'opacity-40 cursor-not-allowed' : ''}`}
              />
            </div>
          </div>

          {/* Primary Action Row */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {inputMode !== 'camera' && (
                <>
                  {inputMode === 'upload' && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FAF7F8] hover:bg-[#F8EBEF] text-[#1E1B1C] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadedPreviewUrl ? 'Change Photo' : 'Upload Photo'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleRenderHdStudioLook}
                    disabled={hdRendering || (inputMode === 'demo' ? !demoFile : !uploadedFile)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1E1B1C] hover:bg-black/85 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{hdRendering ? 'Rendering HD...' : 'Render Studio HD'}</span>
                  </button>

                  {hdRenderedUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        if (hdRenderedUrl.startsWith('blob:')) URL.revokeObjectURL(hdRenderedUrl);
                        setHdRenderedUrl(null);
                      }}
                      className="text-xs font-semibold text-[#D16B8A] hover:underline whitespace-nowrap shrink-0"
                    >
                      Back to Live Mesh
                    </button>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={handleCaptureAndAnalyze}
              disabled={analyzing}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] disabled:opacity-65 text-white font-semibold text-xs sm:text-sm px-7 py-3.5 rounded-full transition-colors shadow-sm whitespace-nowrap shrink-0 ml-auto"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? 'ANALYZING...' : 'CAPTURE & ANALYZE MY FACE'}</span>
            </button>
          </div>

          {hdError && (
            <p className="mt-3 text-xs text-[#BC5877] font-medium">{hdError}</p>
          )}
        </section>

        {/* RIGHT PANEL: Clean Beauty Dossier + AI Personal Beauty Stylist */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          {/* Rose-Tinted Spinner */}
          {analyzing && (
            <div className="bg-white rounded-3xl p-8 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)] flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-full border-4 border-[#F8EBEF] border-t-[#D16B8A] animate-spin mb-5" />
              <h2 className="font-serif-editorial font-semibold text-xl text-[#1E1B1C] mb-2">
                Waking studio engine &amp; reading your proportions...
              </h2>
              <p className="text-xs text-[#665E61] max-w-sm leading-relaxed">
                {slowColdStart
                  ? 'First request wakes the cloud studio engine (up to ~60 seconds). Your frame is queued and will return automatically.'
                  : 'Mapping face shape geometry, true skin undertone, and signature shade placement.'}
              </p>
            </div>
          )}

          {/* Error State */}
          {analysisError && !analyzing && (
            <div className="bg-white rounded-3xl p-6 border border-[#D16B8A]/40 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#D16B8A] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-[#1E1B1C] mb-1">Analysis Couldn&apos;t Complete</h3>
                  <p className="text-xs text-[#665E61] leading-relaxed mb-4">{analysisError}</p>
                  <button
                    type="button"
                    onClick={handleCaptureAndAnalyze}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Try Again</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Ready State */}
          {!analysis && !analyzing && !analysisError && (
            <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)]">
              <p className="text-xs font-semibold text-[#D16B8A] tracking-wide mb-1.5">
                Personalized Beauty Dossier
              </p>
              <h2 className="font-serif-editorial font-semibold text-2xl sm:text-3xl text-[#1E1B1C] leading-tight mb-3">
                Capture Your Frame for Bespoke Analysis
              </h2>
              <p className="text-sm text-[#665E61] leading-relaxed mb-5">
                Tap <strong className="text-[#1E1B1C]">CAPTURE &amp; ANALYZE MY FACE</strong> to evaluate your facial proportions, detected skin swatch, seasonal palette, and tailored Yes / Skip placement notes.
              </p>
              <div className="space-y-3 pt-4 border-t border-[#1E1B1C]/8 text-xs text-[#665E61]">
                <div className="flex items-center justify-between">
                  <span>01. Facial Shape &amp; Placement</span>
                  <span className="font-medium text-[#1E1B1C]">Yes &amp; Skip guide</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>02. True Undertone &amp; Season</span>
                  <span className="font-medium text-[#1E1B1C]">Skin swatch + 4 hexes</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>03. Top Signature Match</span>
                  <span className="font-medium text-[#1E1B1C]">One-tap mirror wear</span>
                </div>
              </div>
            </div>
          )}

          {/* CLEAN BEAUTY DOSSIER RESULTS */}
          {analysis && !analyzing && (
            <div className="flex flex-col gap-5">
              {/* Visual Summary Strip: Captured Thumbnail + Skin Swatch + Season + Face Shape */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)]">
                <div className="flex items-center gap-4">
                  {capturedThumbUrl && (
                    <img
                      src={capturedThumbUrl}
                      alt="Captured frame"
                      className="w-16 h-20 rounded-2xl object-cover border border-[#1E1B1C]/10 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      {analysis.geometry?.face_shape && (
                        <span className="px-3 py-1 rounded-full bg-[#F8EBEF] text-[#BC5877] text-[11px] font-semibold capitalize">
                          {analysis.geometry.face_shape} Face
                        </span>
                      )}
                      {colorProfile?.undertone && (
                        <span className="px-3 py-1 rounded-full bg-[#FAF7F8] border border-[#1E1B1C]/10 text-[#1E1B1C] text-[11px] font-semibold capitalize">
                          {colorProfile.undertone} Undertone
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif-editorial font-semibold text-xl sm:text-2xl text-[#1E1B1C] capitalize truncate">
                      {colorProfile?.color_season || 'Seasonal Harmony'}
                    </h3>
                  </div>

                  {colorProfile?.detected_skin_hex && (
                    <div className="flex flex-col items-center shrink-0">
                      <span
                        className="w-11 h-11 rounded-full border-2 border-white shadow-md"
                        style={{ backgroundColor: colorProfile.detected_skin_hex }}
                        title={`Detected skin tone ${colorProfile.detected_skin_hex}`}
                      />
                      <span className="font-mono-tabular text-[10px] text-[#665E61] mt-1">
                        {colorProfile.detected_skin_hex}
                      </span>
                    </div>
                  )}
                </div>

                {/* Collapsible Technical Metrics Toggle */}
                {(labL !== undefined || labA !== undefined || labB !== undefined || analysis.geometry?.ratios) && (
                  <div className="mt-4 pt-3 border-t border-[#1E1B1C]/8">
                    <button
                      type="button"
                      onClick={() => setShowTechMetrics((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#665E61] hover:text-[#1E1B1C]"
                    >
                      {showTechMetrics ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{showTechMetrics ? 'Hide Technical Metrics' : 'View Technical Metrics'}</span>
                    </button>

                    {showTechMetrics && (
                      <div className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {analysis.geometry?.ratios && (
                          <>
                            <div className="bg-[#FAF7F8] rounded-xl px-2.5 py-2 text-center">
                              <span className="block text-[10px] text-[#665E61]">H / W</span>
                              <span className="font-mono-tabular text-xs font-semibold text-[#1E1B1C]">
                                {typeof analysis.geometry.ratios.height_to_width === 'number'
                                  ? analysis.geometry.ratios.height_to_width.toFixed(2)
                                  : '—'}
                              </span>
                            </div>
                            <div className="bg-[#FAF7F8] rounded-xl px-2.5 py-2 text-center">
                              <span className="block text-[10px] text-[#665E61]">Jaw / Cheek</span>
                              <span className="font-mono-tabular text-xs font-semibold text-[#1E1B1C]">
                                {typeof analysis.geometry.ratios.jaw_to_cheek === 'number'
                                  ? analysis.geometry.ratios.jaw_to_cheek.toFixed(2)
                                  : '—'}
                              </span>
                            </div>
                          </>
                        )}
                        {[
                          ['L*', labL],
                          ['a*', labA],
                          ['b*', labB],
                        ].map(([axis, val]) => (
                          <div key={String(axis)} className="bg-[#FAF7F8] rounded-xl px-2.5 py-2 text-center">
                            <span className="block text-[10px] text-[#665E61]">{axis}</span>
                            <span className="font-mono-tabular text-xs font-semibold text-[#1E1B1C]">
                              {typeof val === 'number' ? val.toFixed(1) : '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* TOP MATCH CARD */}
              {analysis.makeup_recommendation && (
                <div className="rounded-3xl bg-[#F8EBEF] p-6 border border-[#D16B8A]/25 shadow-[0_14px_38px_rgba(209,107,138,0.1)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span className="inline-block bg-[#D16B8A] text-white text-[11px] font-semibold px-3 py-1 rounded-full">
                      Top Match for Your Face
                    </span>
                    {runnerUp?.name && (
                      <span className="text-xs text-[#665E61]">
                        Runner-up: <strong className="text-[#1E1B1C]">{runnerUp.name}</strong>
                      </span>
                    )}
                  </div>

                  <h2 className="font-serif-editorial font-semibold text-2xl sm:text-3xl text-[#1E1B1C] leading-none mb-2.5">
                    {topMatch?.name || getLookByKey(recommendedKey).name}
                  </h2>

                  {recommendationReason && (
                    <p className="text-xs sm:text-sm text-[#665E61] leading-relaxed mb-4">
                      {recommendationReason}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCustomLook(null);
                        onSelectLook(recommendedKey);
                      }}
                      className="inline-flex items-center gap-2 bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold px-5 py-3 rounded-full transition-colors whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Apply Top Match to Mirror</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCustomLook(null);
                        onSelectLook(recommendedKey);
                        onOpenVanityKit();
                      }}
                      className="inline-flex items-center gap-1.5 bg-white hover:bg-[#FAF7F8] text-[#1E1B1C] text-xs font-semibold px-4 py-3 rounded-full border border-[#1E1B1C]/12 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Shop Vanity Kit →</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Tap-to-Copy Recommended Shade Swatches */}
              {colorProfile?.recommended_palette && (
                <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#1E1B1C]/8 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-semibold text-[#1E1B1C]">Recommended Shade Swatches</p>
                    {copiedHex && (
                      <span className="text-[11px] font-medium text-[#BC5877]">Copied {copiedHex}</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(['blush', 'lip', 'highlight', 'contour'] as const).map((slot) => {
                      const hex = colorProfile.recommended_palette?.[slot];
                      if (!hex) return null;
                      const isCopied = copiedHex === hex;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => handleCopyHex(hex)}
                          className="flex flex-col items-start p-2.5 rounded-xl bg-[#FAF7F8] hover:bg-[#F8EBEF] transition-colors text-left"
                        >
                          <div className="w-full flex items-center justify-between mb-1.5">
                            <span
                              className="w-6 h-6 rounded-full border border-black/10"
                              style={{ backgroundColor: hex }}
                            />
                            {isCopied ? (
                              <Check className="w-3 h-3 text-[#BC5877]" />
                            ) : (
                              <Copy className="w-3 h-3 text-[#665E61]/50" />
                            )}
                          </div>
                          <span className="text-[11px] font-semibold capitalize text-[#1E1B1C]">
                            {slot}
                          </span>
                          <span className="font-mono-tabular text-[10px] text-[#665E61]">
                            {hex}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Two-Column Yes (Placement Do's) & Skip (Placement Don'ts) */}
              {analysis.geometry && (analysis.geometry.dos?.length || analysis.geometry.donts?.length) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-white rounded-3xl p-5 border border-[#1E1B1C]/8 shadow-xs">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
                      Yes · Placement Do&apos;s
                    </h4>
                    <ul className="space-y-2">
                      {(analysis.geometry.dos || []).map((item, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-[#665E61] leading-relaxed">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-white rounded-3xl p-5 border border-[#1E1B1C]/8 shadow-xs">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#BC5877] mb-3">
                      Skip · Placement Don&apos;ts
                    </h4>
                    <ul className="space-y-2">
                      {(analysis.geometry.donts || []).map((item, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-[#665E61] leading-relaxed">
                          <AlertTriangle className="w-4 h-4 text-[#D16B8A] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* AI PERSONAL BEAUTY STYLIST CHAT CARD */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#F8EBEF] flex items-center justify-center">
                  <MessageSquareHeart className="w-4 h-4 text-[#D16B8A]" />
                </div>
                <div>
                  <h3 className="font-serif-editorial font-semibold text-lg text-[#1E1B1C] leading-none">
                    LUMIÈRE Personal Stylist
                  </h3>
                  <p className="text-[11px] text-[#665E61] mt-0.5">
                    {analysis?.geometry?.face_shape
                      ? `Synced with ${analysis.geometry.face_shape} · ${colorProfile?.undertone || 'your tone'}`
                      : 'Ask for occasion pairing, shade advice, or look swaps'}
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Suggestion Chips */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {STYLIST_QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={stylistLoading}
                  onClick={() => handleAskStylist(chip)}
                  className="px-3 py-1.5 rounded-full bg-[#FAF7F8] hover:bg-[#F8EBEF] border border-[#1E1B1C]/8 text-[11px] font-medium text-[#1E1B1C] transition-colors text-left"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Message Thread */}
            {stylistMessages.length > 0 && (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1 mb-3">
                {stylistMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#1E1B1C] text-white ml-8'
                        : 'bg-[#FAF7F8] text-[#1E1B1C] border border-[#1E1B1C]/6 mr-4'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.role === 'assistant' && msg.placementTip && (
                      <p className="mt-2 text-[11px] text-[#665E61] italic">
                        Tip: {msg.placementTip}
                      </p>
                    )}
                    {msg.role === 'assistant' && msg.isCustomLook && msg.customLook ? (
                      <div className="mt-2.5 pt-2.5 border-t border-[#1E1B1C]/8">
                        <div className="flex items-center gap-1.5 mb-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#665E61] mr-1">
                            Custom Palette:
                          </span>
                          {[
                            msg.customLook.lipLinerHex,
                            msg.customLook.lipFillHex,
                            msg.customLook.blushHex,
                            msg.customLook.bronzerHex,
                            msg.customLook.shadowHex,
                          ].map((hex, i) => (
                            <span
                              key={`${hex}-${i}`}
                              title={hex}
                              className="w-3.5 h-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (msg.recommendedLookKey) onSelectLook(msg.recommendedLookKey);
                            setActiveCustomLook(msg.customLook!);
                            if (hdRenderedUrl) {
                              setHdRenderedUrl((prev) => {
                                if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
                                return null;
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1E1B1C] hover:bg-black/85 text-white text-[11px] font-semibold transition-colors"
                        >
                          <Sparkles className="w-3 h-3 text-[#F5B8CB]" />
                          <span>✨ Try Custom AI Look on Face</span>
                        </button>
                      </div>
                    ) : (
                      msg.role === 'assistant' &&
                      msg.recommendedLookKey && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCustomLook(null);
                            onSelectLook(msg.recommendedLookKey!);
                            if (hdRenderedUrl) {
                              setHdRenderedUrl((prev) => {
                                if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
                                return null;
                              });
                            }
                          }}
                          className="mt-2.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-[11px] font-semibold transition-colors"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>
                            Try {msg.recommendedLookName || getLookByKey(msg.recommendedLookKey).shortName} on Mirror →
                          </span>
                        </button>
                      )
                    )}
                  </div>
                ))}
                {stylistLoading && (
                  <div className="rounded-2xl px-4 py-3 bg-[#FAF7F8] text-xs text-[#665E61] mr-8">
                    Curating your personalized look recommendation...
                  </div>
                )}
              </div>
            )}

            {stylistError && (
              <p className="text-xs text-[#BC5877] mb-2">{stylistError}</p>
            )}

            {/* Stylist Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskStylist(stylistInput);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={stylistInput}
                onChange={(e) => setStylistInput(e.target.value)}
                placeholder="Ask LUMIÈRE Stylist..."
                className="flex-1 min-w-0 px-4 py-2.5 rounded-full bg-[#FAF7F8] border border-[#1E1B1C]/12 text-xs text-[#1E1B1C] placeholder:text-[#665E61]/70 focus:outline-none focus:border-[#D16B8A]"
              />
              <button
                type="submit"
                disabled={stylistLoading || !stylistInput.trim()}
                aria-label="Send message to LUMIÈRE Stylist"
                className="w-9 h-9 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}

function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string) {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
