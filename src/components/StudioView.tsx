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
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  SwitchCamera,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  classifySkinHexTier,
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
import { renderMakeupOnCanvas, ZoneOpacities } from '../utils/arMakeupRenderer';
import { DEMO_PORTRAIT_FALLBACK_LANDMARKS } from '../utils/demoFallbackLandmarks';
import {
  createVideoFaceLandmarker,
  getSharedImageFaceLandmarker,
  resetVideoFaceLandmarkerCache,
} from '../utils/faceLandmarker';

interface StudioViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
  selectedSkinToneId: ModelSkinToneId;
  onSelectSkinTone: (id: ModelSkinToneId) => void;
  analysis: FaceAnalysisResponse | null;
  onAnalysisComplete: (result: FaceAnalysisResponse) => void;
  activeCustomLook: CustomAiLook | null;
  onSelectCustomLook: (look: CustomAiLook | null) => void;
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

const DEFAULT_ZONE_OPACITIES: ZoneOpacities = {
  base: 0.55,
  brows: 0.9,
  eyes: 1,
  blush: 1,
  lips: 1,
};

const staticLandmarkCache = new Map<string, NormalizedLandmark[]>();

export function StudioView({
  selectedLookKey,
  onSelectLook,
  selectedSkinToneId,
  onSelectSkinTone,
  analysis,
  onAnalysisComplete,
  activeCustomLook,
  onSelectCustomLook,
  onOpenVanityKit,
}: StudioViewProps) {
  const [inputMode, setInputMode] = useState<InputMode>('camera');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [activeCategory, setActiveCategory] = useState<LookCategory>('all');
  const [intensity, setIntensity] = useState<number>(88);
  const [zoneOpacities, setZoneOpacities] = useState<ZoneOpacities>(DEFAULT_ZONE_OPACITIES);
  const [showZoneControls, setShowZoneControls] = useState<boolean>(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState<boolean>(false);
  const [lightingLabel, setLightingLabel] = useState<string>('Balanced Light');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [splitEnabled, setSplitEnabled] = useState<boolean>(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);

  // Camera & MediaPipe state
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [landmarkerReady, setLandmarkerReady] = useState(false);
  const [landmarkerLoading, setLandmarkerLoading] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);

  // Upload Portrait state
  const [uploadedFile, setUploadedFile] = useState<Blob | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadLandmarks, setUploadLandmarks] = useState<NormalizedLandmark[] | null>(null);

  // Studio Demo Portrait state (initialized immediately with calibrated fallback landmarks)
  const [demoFile, setDemoFile] = useState<Blob | null>(null);
  const [demoLandmarks, setDemoLandmarks] = useState<NormalizedLandmark[] | null>(
    staticLandmarkCache.get(getSkinToneById(selectedSkinToneId).imageUrl) ||
      DEMO_PORTRAIT_FALLBACK_LANDMARKS
  );
  const [staticImgVersion, setStaticImgVersion] = useState(0);
  const [staticLayoutVersion, setStaticLayoutVersion] = useState(0);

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

  // Refs
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const splitTargetRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const arCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lumaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const demoBlobCacheRef = useRef<Map<string, Blob>>(new Map());
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadedImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastLumaSampleAtRef = useRef<number>(0);
  const lightingBoostRef = useRef<number>(1.0);
  const faceDetectedRef = useRef<boolean>(false);
  const smoothedLandmarksRef = useRef<NormalizedLandmark[] | null>(null);
  const lostFramesRef = useRef<number>(0);
  const detectCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastDetectTimestampRef = useRef<number>(0);
  const manualCameraGestureRef = useRef<boolean>(false);
  const webcamDirtyRef = useRef<boolean>(false);

  const activeLook = getLookByKey(selectedLookKey);
  const selectedSkinTone = getSkinToneById(selectedSkinToneId);
  const activeLookRef = useRef(activeLook);
  const activeCustomLookRef = useRef<CustomAiLook | null>(activeCustomLook);
  const intensityRef = useRef(intensity);
  const zoneOpacitiesRef = useRef<ZoneOpacities>(zoneOpacities);
  const splitRef = useRef({ enabled: splitEnabled, percent: splitPercent });
  const facingModeRef = useRef<'user' | 'environment'>(facingMode);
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
    setIsInAppBrowser(/Line|Instagram|FBAN|FBAV|TikTok/i.test(navigator.userAgent || ''));
  }, []);

  useEffect(() => {
    activeLookRef.current = activeLook;
    webcamDirtyRef.current = true;
  }, [activeLook]);

  useEffect(() => {
    activeCustomLookRef.current = activeCustomLook;
    webcamDirtyRef.current = true;
  }, [activeCustomLook]);

  useEffect(() => {
    intensityRef.current = intensity;
    webcamDirtyRef.current = true;
  }, [intensity]);

  useEffect(() => {
    zoneOpacitiesRef.current = zoneOpacities;
    webcamDirtyRef.current = true;
  }, [zoneOpacities]);

  useEffect(() => {
    splitRef.current = { enabled: splitEnabled, percent: splitPercent };
    webcamDirtyRef.current = true;
  }, [splitEnabled, splitPercent]);

  useEffect(() => {
    facingModeRef.current = facingMode;
    webcamDirtyRef.current = true;
  }, [facingMode]);

  useEffect(() => {
    detectedToneTierRef.current = classifySkinHexTier(analysis?.color_profile?.detected_skin_hex);
  }, [analysis?.color_profile?.detected_skin_hex]);

  const ensureVideoLandmarker = useCallback(async () => {
    if (videoLandmarkerRef.current) return videoLandmarkerRef.current;
    setLandmarkerLoading(true);
    try {
      const lm = await createVideoFaceLandmarker();
      videoLandmarkerRef.current = lm;
      setLandmarkerReady(true);
      webcamDirtyRef.current = true;
      return lm;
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
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (arCanvasRef.current) {
      const ctx = arCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, arCanvasRef.current.width, arCanvasRef.current.height);
    }
    smoothedLandmarksRef.current = null;
    lostFramesRef.current = 0;
    faceDetectedRef.current = false;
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
    setDemoLandmarks(staticLandmarkCache.get(tone.imageUrl) || DEMO_PORTRAIT_FALLBACK_LANDMARKS);

    const cachedBlob = demoBlobCacheRef.current.get(tone.imageUrl);
    if (cachedBlob) {
      setDemoFile(cachedBlob);
      return;
    }

    setDemoFile(null);
    try {
      const resp = await fetch(tone.imageUrl);
      if (!resp.ok) throw new Error('Failed to load demo portrait.');
      const blob = await resp.blob();
      demoBlobCacheRef.current.set(tone.imageUrl, blob);
      setDemoFile(blob);
    } catch {
      setAnalysisError('Could not load demo portrait.');
    }
  }, [selectedSkinToneId]);

  const startCamera = useCallback(
    async (_forcePrompt = false, requestedFacing: 'user' | 'environment' = facingModeRef.current) => {
      setCameraError(null);
      stopCamera();
      lastVideoTimeRef.current = -1;

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Live camera blocked by browser — tap 'Open in Safari' or use Upload Photo below"
        );
        return;
      }

      try {
        // Call getUserMedia immediately without awaiting permissions.query so iOS Safari preserves user tap activation
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch (constraintErr) {
          const isPermissionOrHardwareLock =
            constraintErr instanceof DOMException &&
            (constraintErr.name === 'NotAllowedError' ||
              constraintErr.name === 'PermissionDeniedError' ||
              constraintErr.name === 'NotReadableError');
          if (isPermissionOrHardwareLock) {
            throw constraintErr;
          }
          // Safari / iOS fallback if specific resolution or facingMode constraints fail
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        streamRef.current = stream;

        // Wait briefly for <video> to mount if triggered synchronously during mode switch tap
        let video = videoRef.current;
        if (!video) {
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          video = videoRef.current;
        }

        if (video) {
          video.autoplay = true;
          video.playsInline = true;
          video.muted = true;
          video.setAttribute('autoplay', 'true');
          video.setAttribute('playsinline', 'true');
          video.setAttribute('webkit-playsinline', 'true');
          video.srcObject = stream;
          if (video.readyState < 1) {
            await new Promise<void>((resolve) => {
              const onMeta = () => {
                video.removeEventListener('loadedmetadata', onMeta);
                resolve();
              };
              video.addEventListener('loadedmetadata', onMeta);
              window.setTimeout(resolve, 1400);
            });
          }
          await video.play();
          setCameraReady(true);
        }

        ensureVideoLandmarker().catch(() => {
          // Non-fatal if offline; canvas remains transparent over live video
        });

        const renderFrame = () => {
          const vid = videoRef.current;
          const displayCanvas = arCanvasRef.current;
          const container = viewportRef.current;

          if (!vid || !displayCanvas || !container || vid.readyState < 2 || vid.videoWidth === 0) {
            rafRef.current = requestAnimationFrame(renderFrame);
            return;
          }

          const vw = vid.videoWidth;
          const vh = vid.videoHeight;
          const rect = container.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cw = Math.max(240, Math.min(1280, Math.round(rect.width * dpr)));
          const ch = Math.max(240, Math.min(1280, Math.round(rect.height * dpr)));

          // Size overlay canvas 1:1 to the container CSS box so portrait object-cover crop matches video exactly
          if (displayCanvas.width !== cw || displayCanvas.height !== ch) {
            displayCanvas.width = cw;
            displayCanvas.height = ch;
            webcamDirtyRef.current = true;
          }

          const now = performance.now();
          if (now - lastLumaSampleAtRef.current > 1000) {
            lastLumaSampleAtRef.current = now;
            try {
              if (!lumaCanvasRef.current) {
                lumaCanvasRef.current = document.createElement('canvas');
                lumaCanvasRef.current.width = 24;
                lumaCanvasRef.current.height = 24;
              }
              const lctx = lumaCanvasRef.current.getContext('2d', { willReadFrequently: true });
              if (lctx) {
                lctx.drawImage(vid, vw * 0.3, vh * 0.2, vw * 0.4, vh * 0.4, 0, 0, 24, 24);
                const px = lctx.getImageData(0, 0, 24, 24).data;
                let sumL = 0;
                const count = px.length / 4;
                for (let i = 0; i < px.length; i += 4) {
                  sumL += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
                }
                const avgL = sumL / Math.max(1, count);
                if (avgL < 85) {
                  lightingBoostRef.current = 1.24;
                  setLightingLabel('Low-Light +Boost');
                } else if (avgL < 115) {
                  lightingBoostRef.current = 1.12;
                  setLightingLabel('Soft Indoor');
                } else if (avgL > 185) {
                  lightingBoostRef.current = 0.92;
                  setLightingLabel('Bright Daylight');
                } else {
                  lightingBoostRef.current = 1.0;
                  setLightingLabel('Balanced Light');
                }
              }
            } catch {
              // ignore luma sampling errors
            }
          }

          const landmarker = videoLandmarkerRef.current;
          let shouldRedrawOverlay = false;

          if (
            landmarker &&
            vid.readyState >= 2 &&
            vid.videoWidth > 0 &&
            (vid.currentTime !== lastVideoTimeRef.current || now - lastDetectTimestampRef.current > 66)
          ) {
            lastVideoTimeRef.current = vid.currentTime;
            // Strictly monotonic millisecond timestamp prevents iOS Safari 1ms clock rounding errors
            const detectTs = Math.max(lastDetectTimestampRef.current + 1, Math.round(now));
            lastDetectTimestampRef.current = detectTs;

            // Downscale detection frame to maxDimension=640px for fast mobile MediaPipe CPU inference
            if (!detectCanvasRef.current) {
              detectCanvasRef.current = document.createElement('canvas');
            }
            const detectCanvas = detectCanvasRef.current;
            const maxDetectDim = 640;
            const detectScale = Math.min(1, maxDetectDim / Math.max(vw, vh));
            const detW = Math.max(1, Math.round(vw * detectScale));
            const detH = Math.max(1, Math.round(vh * detectScale));
            if (detectCanvas.width !== detW || detectCanvas.height !== detH) {
              detectCanvas.width = detW;
              detectCanvas.height = detH;
            }
            const detCtx = detectCanvas.getContext('2d');
            if (detCtx) {
              detCtx.drawImage(vid, 0, 0, detW, detH);
            }

            try {
              const results = landmarker.detectForVideo(detCtx ? detectCanvas : vid, detectTs);
              if (results.faceLandmarks && results.faceLandmarks.length > 0) {
                lostFramesRef.current = 0;
                const raw = results.faceLandmarks[0];
                const prev = smoothedLandmarksRef.current;
                if (!prev || prev.length !== raw.length) {
                  smoothedLandmarksRef.current = raw.map((p) => ({ ...p }));
                } else {
                  const alpha = 0.42;
                  for (let i = 0; i < raw.length; i++) {
                    prev[i].x += alpha * (raw[i].x - prev[i].x);
                    prev[i].y += alpha * (raw[i].y - prev[i].y);
                    prev[i].z += alpha * (raw[i].z - prev[i].z);
                  }
                }
                shouldRedrawOverlay = true;
                if (!faceDetectedRef.current) {
                  faceDetectedRef.current = true;
                  setFaceDetected(true);
                }
              } else {
                lostFramesRef.current += 1;
                if (lostFramesRef.current > 10) {
                  // Face lost > 10 frames: reset smoothing and keep canvas transparent
                  if (smoothedLandmarksRef.current !== null) {
                    smoothedLandmarksRef.current = null;
                    shouldRedrawOverlay = true;
                  }
                  if (faceDetectedRef.current) {
                    faceDetectedRef.current = false;
                    setFaceDetected(false);
                  }
                } else if (smoothedLandmarksRef.current) {
                  shouldRedrawOverlay = true;
                }
              }
            } catch {
              lostFramesRef.current += 1;
              if (lostFramesRef.current > 10) {
                if (smoothedLandmarksRef.current !== null) {
                  smoothedLandmarksRef.current = null;
                  shouldRedrawOverlay = true;
                }
                if (faceDetectedRef.current) {
                  faceDetectedRef.current = false;
                  setFaceDetected(false);
                }
              }
            }
          } else if (webcamDirtyRef.current) {
            shouldRedrawOverlay = true;
          }

          if (shouldRedrawOverlay) {
            webcamDirtyRef.current = false;
            const dctx = displayCanvas.getContext('2d');
            if (dctx) {
              dctx.clearRect(0, 0, cw, ch);
              const activeLm = smoothedLandmarksRef.current;
              if (activeLm && activeLm.length > 0) {
                // Exact CSS object-cover crop mapping from raw video [vw x vh] into container [cw x ch]
                const coverScale = Math.max(cw / vw, ch / vh);
                const dw = vw * coverScale;
                const dh = vh * coverScale;
                const dx = (cw - dw) * 0.5;
                const dy = (ch - dh) * 0.5;

                const mappedLandmarks = activeLm.map((p) => ({
                  ...p,
                  x: (p.x * dw + dx) / cw,
                  y: (p.y * dh + dy) / ch,
                }));

                dctx.save();
                if (splitRef.current.enabled) {
                  const frac = splitRef.current.percent / 100;
                  dctx.beginPath();
                  if (facingModeRef.current === 'user') {
                    // Mirrored via CSS -scale-x-100: screen right ("After") maps to raw canvas [0 .. (1 - frac) * cw]
                    const rightBound = Math.max(0, Math.min(cw, (1 - frac) * cw));
                    dctx.rect(0, 0, rightBound, ch);
                  } else {
                    const leftBound = Math.max(0, Math.min(cw, frac * cw));
                    dctx.rect(leftBound, 0, Math.max(0, cw - leftBound), ch);
                  }
                  dctx.clip();
                }

                renderMakeupOnCanvas(
                  dctx,
                  mappedLandmarks,
                  activeLookRef.current,
                  intensityRef.current,
                  cw,
                  ch,
                  {
                    toneTier: detectedToneTierRef.current,
                    customLook: activeCustomLookRef.current,
                    zoneOpacities: zoneOpacitiesRef.current,
                    lightingBoost: lightingBoostRef.current,
                  }
                );
                dctx.restore();
              }
            }
          }

          rafRef.current = requestAnimationFrame(renderFrame);
        };

        rafRef.current = requestAnimationFrame(renderFrame);
      } catch {
        setCameraError(
          "Live camera blocked by browser — tap 'Open in Safari' or use Upload Photo below"
        );
      }
    },
    [ensureVideoLandmarker, stopCamera]
  );

  useEffect(() => {
    if (inputMode === 'camera') {
      if (manualCameraGestureRef.current) {
        manualCameraGestureRef.current = false;
        return () => {
          stopCamera();
        };
      }
      startCamera(false, facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [inputMode, facingMode, startCamera, stopCamera]);

  // Recover iOS Safari video playback & canvas context after app backgrounding
  useEffect(() => {
    const canvas = arCanvasRef.current;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      webcamDirtyRef.current = true;
    };
    const handleContextRestored = () => {
      lastVideoTimeRef.current = -1;
      webcamDirtyRef.current = true;
    };
    canvas?.addEventListener('webglcontextlost', handleContextLost);
    canvas?.addEventListener('webglcontextrestored', handleContextRestored);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && inputMode === 'camera') {
        const vid = videoRef.current;
        if (vid && vid.srcObject) {
          lastVideoTimeRef.current = -1;
          webcamDirtyRef.current = true;
          vid.play().catch(() => {
            // ignore autoplay resume guard if stream needs re-tap
          });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      canvas?.removeEventListener('webglcontextlost', handleContextLost);
      canvas?.removeEventListener('webglcontextrestored', handleContextRestored);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [inputMode]);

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
      try {
        videoLandmarkerRef.current?.close();
      } catch {
        // ignore close error
      }
      videoLandmarkerRef.current = null;
      resetVideoFaceLandmarkerCache();
    };
  }, []);

  const detectStaticImageLandmarks = useCallback(
    async (imgEl: HTMLImageElement, mode: 'demo' | 'upload', sourceUrl?: string) => {
      setStaticImgVersion((v) => v + 1);
      if (sourceUrl && staticLandmarkCache.has(sourceUrl)) {
        const cached = staticLandmarkCache.get(sourceUrl)!;
        if (mode === 'demo') setDemoLandmarks(cached);
        else setUploadLandmarks(cached);
        return;
      }
      const runDetect = async (forceCpu: boolean) => {
        const landmarker = await getSharedImageFaceLandmarker(forceCpu);
        const result = landmarker.detect(imgEl);
        return result.faceLandmarks?.[0] || null;
      };
      try {
        let lm = await runDetect(false);
        if (!lm && mode === 'upload') {
          lm = await runDetect(true);
        }
        if (lm && sourceUrl && !sourceUrl.startsWith('blob:')) {
          staticLandmarkCache.set(sourceUrl, lm);
        }
        if (mode === 'demo') {
          setDemoLandmarks(lm || DEMO_PORTRAIT_FALLBACK_LANDMARKS);
        } else {
          setUploadLandmarks(lm);
        }
      } catch {
        try {
          const lmCpu = await runDetect(true);
          if (lmCpu && sourceUrl && !sourceUrl.startsWith('blob:')) {
            staticLandmarkCache.set(sourceUrl, lmCpu);
          }
          if (mode === 'demo') {
            setDemoLandmarks(lmCpu || DEMO_PORTRAIT_FALLBACK_LANDMARKS);
          } else {
            setUploadLandmarks(lmCpu);
          }
        } catch {
          if (mode === 'demo') setDemoLandmarks(DEMO_PORTRAIT_FALLBACK_LANDMARKS);
          else setUploadLandmarks(null);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (inputMode === 'camera' || !activeStaticUrl || hdRenderedUrl) return;
    const img = uploadedImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      detectStaticImageLandmarks(img, inputMode, activeStaticUrl);
    }
  }, [inputMode, activeStaticUrl, hdRenderedUrl, detectStaticImageLandmarks]);

  // Keep static portrait overlay crisp at devicePixelRatio when viewport resizes
  useEffect(() => {
    if (inputMode === 'camera') return;
    const el = splitTargetRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      setStaticLayoutVersion((v) => v + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [inputMode, uploadedPreviewUrl, hdRenderedUrl]);

  // Draw DPR-synced static photo / demo portrait overlay
  useEffect(() => {
    if (inputMode === 'camera' || !activeStaticUrl || hdRenderedUrl) return;
    const canvas = photoCanvasRef.current;
    const img = uploadedImgRef.current;
    const container = splitTargetRef.current;
    const lm = inputMode === 'demo' ? activeStaticLandmarks || DEMO_PORTRAIT_FALLBACK_LANDMARKS : activeStaticLandmarks;
    if (!canvas || !lm) return;

    const rect = container?.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const natW = img && img.naturalWidth > 0 ? img.naturalWidth : 900;
    const natH = img && img.naturalHeight > 0 ? img.naturalHeight : 1200;
    const targetW =
      rect && rect.width > 20
        ? Math.max(natW, Math.min(1800, Math.round(rect.width * dpr)))
        : natW;
    const targetH = Math.round((targetW * natH) / Math.max(1, natW));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, targetW, targetH);
    renderMakeupOnCanvas(ctx, lm, activeLook, intensity, targetW, targetH, {
      skinToneId: inputMode === 'demo' ? selectedSkinToneId : undefined,
      toneTier:
        inputMode === 'demo'
          ? selectedSkinTone.tier
          : classifySkinHexTier(analysis?.color_profile?.detected_skin_hex),
      splitPercent: splitEnabled ? splitPercent : undefined,
      customLook: activeCustomLook,
      zoneOpacities,
    });
  }, [
    inputMode,
    activeStaticUrl,
    hdRenderedUrl,
    activeStaticLandmarks,
    activeLook,
    activeCustomLook,
    intensity,
    zoneOpacities,
    splitEnabled,
    splitPercent,
    selectedSkinToneId,
    selectedSkinTone.tier,
    analysis?.color_profile?.detected_skin_hex,
    staticImgVersion,
    staticLayoutVersion,
  ]);

  const handleFileSelected = async (file: File) => {
    setCameraError(null);
    setHdRenderedUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setHdError(null);
    setAnalysisError(null);
    setUploadLandmarks(null);

    let normalizedBlob: Blob = file;
    try {
      // Decode preserving EXIF orientation on iPhone Safari/Photos and downscale > 1280px to prevent WebKit memory crashes
      let sourceWidth = 0;
      let sourceHeight = 0;
      let bitmap: ImageBitmap | null = null;
      let fallbackImg: HTMLImageElement | null = null;

      if (typeof createImageBitmap === 'function') {
        try {
          bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
          sourceWidth = bitmap.width;
          sourceHeight = bitmap.height;
        } catch {
          bitmap = null;
        }
      }

      if (!bitmap) {
        const tempUrl = URL.createObjectURL(file);
        try {
          fallbackImg = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Failed to decode photo.'));
            img.src = tempUrl;
          });
          sourceWidth = fallbackImg.naturalWidth;
          sourceHeight = fallbackImg.naturalHeight;
        } finally {
          URL.revokeObjectURL(tempUrl);
        }
      }

      const maxDim = Math.max(sourceWidth, sourceHeight);
      if (maxDim > 0 && (maxDim > 1280 || /heic|heif/i.test(file.type || file.name))) {
        const scale = maxDim > 1280 ? 1280 / maxDim : 1;
        const outW = Math.max(1, Math.round(sourceWidth * scale));
        const outH = Math.max(1, Math.round(sourceHeight * scale));
        const resizeCanvas = document.createElement('canvas');
        resizeCanvas.width = outW;
        resizeCanvas.height = outH;
        const rctx = resizeCanvas.getContext('2d');
        if (rctx) {
          if (bitmap) rctx.drawImage(bitmap, 0, 0, outW, outH);
          else if (fallbackImg) rctx.drawImage(fallbackImg, 0, 0, outW, outH);
          const jpegBlob = await new Promise<Blob | null>((resolve) =>
            resizeCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
          );
          if (jpegBlob) {
            normalizedBlob = jpegBlob;
          }
        }
      }
      bitmap?.close();
    } catch {
      // Fallback to original file if browser cannot pre-decode
      normalizedBlob = file;
    }

    setUploadedFile(normalizedBlob);
    const url = URL.createObjectURL(normalizedBlob);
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
      const vid = videoRef.current;
      const overlay = arCanvasRef.current;
      if (!vid || !overlay || !cameraReady || overlay.width === 0 || vid.videoWidth === 0) return;

      const vw = vid.videoWidth;
      const vh = vid.videoHeight;
      const cw = overlay.width;
      const ch = overlay.height;
      const out = document.createElement('canvas');
      out.width = cw;
      out.height = ch;
      const octx = out.getContext('2d');
      if (!octx) return;

      const mirrorX = facingModeRef.current === 'user';
      const coverScale = Math.max(cw / vw, ch / vh);
      const dw = vw * coverScale;
      const dh = vh * coverScale;
      const dx = (cw - dw) * 0.5;
      const dy = (ch - dh) * 0.5;

      octx.save();
      if (mirrorX) {
        octx.translate(cw, 0);
        octx.scale(-1, 1);
      }
      octx.drawImage(vid, dx, dy, dw, dh);
      octx.drawImage(overlay, 0, 0, cw, ch);
      octx.restore();

      downloadCanvasPng(out, `lumiere-${activeCustomLook ? 'custom-ai' : activeLook.key}-live.png`);
      return;
    }

    const img = uploadedImgRef.current;
    const overlay = photoCanvasRef.current;
    if (!img || !img.complete) return;
    const w = img.naturalWidth || 900;
    const h = img.naturalHeight || 1200;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(img, 0, 0, w, h);
    if (!hdRenderedUrl && overlay && overlay.width > 0) {
      ctx.drawImage(overlay, 0, 0, w, h);
    }
    downloadCanvasPng(out, `lumiere-${activeCustomLook ? 'custom-ai' : activeLook.key}-studio.png`);
  };

  const getActivePhotoBlob = async (): Promise<Blob | null> => {
    if (inputMode === 'demo') {
      const cached = demoBlobCacheRef.current.get(selectedSkinTone.imageUrl);
      if (cached) return cached;
      if (demoFile) return demoFile;
      try {
        const resp = await fetch(selectedSkinTone.imageUrl);
        if (!resp.ok) return null;
        const blob = await resp.blob();
        demoBlobCacheRef.current.set(selectedSkinTone.imageUrl, blob);
        setDemoFile(blob);
        return blob;
      } catch {
        return null;
      }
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
        if (!video || !cameraReady || video.readyState < 2 || video.videoWidth === 0) {
          throw new Error('Turn on your camera or switch to Studio Demo Portrait first.');
        }
        const captureCanvas = document.createElement('canvas');
        captureCanvas.width = video.videoWidth;
        captureCanvas.height = video.videoHeight;
        const cctx = captureCanvas.getContext('2d');
        if (!cctx) throw new Error('Could not capture camera frame.');
        if (facingModeRef.current === 'user') {
          cctx.translate(captureCanvas.width, 0);
          cctx.scale(-1, 1);
        }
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
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pb-8 md:pb-16">
      {/* Studio Header (compact on mobile so 54dvh mirror + preset pills sit above bottom dock) */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-2 md:gap-4 mb-2.5 sm:mb-8">
        <div>
          <p className="hidden sm:block text-xs font-semibold tracking-[0.14em] uppercase text-[#BE2E5B] mb-1">
            Real-Time AR Mirror · Personal Beauty Concierge
          </p>
          <h1 className="font-serif-editorial font-semibold text-xl sm:text-5xl text-[#181517] tracking-tight leading-none">
            Live Virtual Studio
          </h1>
        </div>

        {/* Input Mode Switcher + Flip Camera */}
        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 self-start md:self-auto w-full md:w-auto overflow-x-auto no-scrollbar">
          <div className="inline-flex items-center p-1 bg-white/85 backdrop-blur-md rounded-full border border-[#1E1B1C]/10 shadow-xs overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => {
                setCameraError(null);
                if (inputMode !== 'camera') {
                  manualCameraGestureRef.current = true;
                  setInputMode('camera');
                }
                startCamera(true, facingMode);
              }}
              className={`min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inputMode === 'demo'
                  ? 'bg-[#D16B8A] text-white'
                  : 'text-[#665E61] hover:text-[#1E1B1C]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Demo</span>
            </button>
          </div>

          {inputMode === 'camera' && (
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
              title={facingMode === 'user' ? 'Switch to rear camera' : 'Switch to front selfie camera'}
              className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/85 hover:bg-white border border-[#1E1B1C]/10 text-xs font-semibold text-[#1E1B1C] shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SwitchCamera className="w-3.5 h-3.5 text-[#D16B8A]" />
              <span>Flip</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Responsive Workspace: Pinned 54dvh Mobile Mirror + Reachable Preset Bar + Dossier/Stylist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 lg:gap-7 items-start">
        {/* BLOCK A: AR Mirror Card */}
        <section className="lg:col-start-1 lg:col-span-7 bg-white/95 md:bg-white/85 backdrop-blur-xl rounded-3xl p-2.5 sm:p-6 border border-[#181517]/8 shadow-[0_18px_50px_rgba(24,21,23,0.06)]">
          {/* Status & Snapshot Header */}
          <div className="flex items-center justify-between gap-2 mb-2 sm:mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-[#181517] truncate">
                Look:{' '}
                <span className="text-[#BE2E5B]">
                  {activeCustomLook ? `Custom AI · ${activeCustomLook.name}` : activeLook.name}
                </span>
              </span>
              {activeCustomLook && (
                <button
                  type="button"
                  onClick={() => onSelectCustomLook(null)}
                  className="text-[10px] font-semibold text-[#665E61] hover:text-[#181517] underline shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {inputMode === 'camera' && cameraReady && (
                <span className="hidden sm:inline-block text-[10px] font-medium text-[#665E61] bg-[#FAF7F5] px-2.5 py-1 rounded-full border border-[#181517]/8">
                  {lightingLabel}
                </span>
              )}
              <span className="text-[11px] text-[#665E61]">
                {inputMode === 'camera'
                  ? landmarkerLoading
                    ? 'Loading mesh...'
                    : faceDetected
                    ? '478-Point Lock'
                    : 'Align face in frame...'
                  : hdRenderedUrl
                  ? 'Server HD'
                  : activeStaticLandmarks
                  ? 'Mapped'
                  : activeStaticUrl
                  ? 'Mapping...'
                  : 'Ready'}
              </span>
              <button
                type="button"
                onClick={handleSaveLookSnapshot}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#FAF7F5] hover:bg-[#F8EBEF] text-[#181517] border border-[#181517]/10 text-[11px] font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-[#BE2E5B]" />
                <span className="hidden sm:inline">Save Look Snapshot</span>
                <span className="sm:hidden">Save</span>
              </button>
            </div>
          </div>

          {/* MIRROR VIEWPORT */}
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
            className={`relative w-full ${
              cameraError && inputMode === 'camera'
                ? 'min-h-[300px] md:min-h-0 md:aspect-[4/3]'
                : 'h-[54dvh] min-h-[260px] md:h-auto md:max-h-none md:aspect-[4/3]'
            } rounded-2xl overflow-hidden select-none flex items-center justify-center ${
              inputMode === 'camera'
                ? 'bg-[#181517] border border-[#181517]/10'
                : inputMode === 'demo'
                ? 'bg-[#F4F2F0]'
                : uploadedPreviewUrl
                ? 'bg-[#F4F2F0]'
                : 'bg-white'
            } ${splitEnabled && !hdRenderedUrl ? 'cursor-ew-resize touch-none' : ''}`}
          >
            {inputMode === 'camera' && (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  {...({ 'webkit-playsinline': 'true' } as Record<string, string>)}
                  className={`absolute inset-0 z-10 w-full h-full object-cover block pointer-events-none ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  }`}
                />
                <canvas
                  ref={arCanvasRef}
                  className={`absolute inset-0 z-20 w-full h-full block pointer-events-none ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  }`}
                />

                {cameraReady && !cameraError && !faceDetected && (
                  <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#181517]/75 backdrop-blur-md text-white text-[11px] font-medium whitespace-nowrap">
                    <span>Align face in frame...</span>
                  </div>
                )}

                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#1E1B1C] text-white p-6 text-center">
                    <div className="w-10 h-10 rounded-full border-2 border-[#D16B8A] border-t-transparent animate-spin mb-3" />
                    <p className="text-sm font-medium">Opening vanity mirror...</p>
                  </div>
                )}

                {cameraError && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#FAF7F8] text-[#1E1B1C] p-5 sm:p-10 text-center">
                    <div className="max-w-md w-full">
                      <div className="w-11 h-11 rounded-full bg-[#F8EBEF] flex items-center justify-center mx-auto mb-3">
                        <Camera className="w-5 h-5 text-[#D16B8A]" />
                      </div>
                      <h3 className="font-serif-editorial font-semibold text-lg sm:text-xl text-[#1E1B1C] mb-1.5">
                        Camera Access Unavailable
                      </h3>
                      <p className="text-xs font-medium text-[#BC5877] bg-[#F8EBEF] rounded-xl px-3.5 py-2 mb-3 leading-relaxed">
                        {cameraError}
                      </p>
                      <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#BE2E5B] hover:bg-[#A4244C] text-white text-xs font-semibold transition-colors shadow-xs whitespace-nowrap cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startCamera(true, facingMode)}
                          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white border border-[#1E1B1C]/15 hover:border-[#D16B8A] text-[#1E1B1C] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#D16B8A]" />
                          <span>Retry Live Camera</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleLoadDemoPortrait}
                          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#1E1B1C] hover:bg-black/85 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Try Studio Demo AI</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {inputMode === 'demo' && (
              <div className="w-full h-full flex items-center justify-center bg-[#F4F2F0]">
                <div
                  ref={splitTargetRef}
                  className="relative h-full w-auto max-w-full aspect-[3/4] mx-auto overflow-hidden"
                >
                  <img
                    ref={uploadedImgRef}
                    src={hdRenderedUrl || selectedSkinTone.imageUrl}
                    crossOrigin="anonymous"
                    alt={`${selectedSkinTone.label} studio head-to-shoulders demo portrait`}
                    referrerPolicy="no-referrer"
                    onLoad={(e) => {
                      if (!hdRenderedUrl) {
                        detectStaticImageLandmarks(e.currentTarget, 'demo', selectedSkinTone.imageUrl);
                      }
                    }}
                    className="w-full h-full object-cover object-top"
                  />
                  {!hdRenderedUrl && (
                    <canvas
                      ref={photoCanvasRef}
                      className="absolute inset-0 w-full h-full object-cover object-top pointer-events-none"
                    />
                  )}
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
              accept="image/*"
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
                  <span className="absolute top-3 left-2.5 bg-[#BE2E5B] text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
                    After
                  </span>
                </div>
              )}
          </div>
        </section>

        {/* BLOCK B: Horizontal Preset Bar, Collapsible Controls Accordion & Capture Action */}
        <section className="lg:col-start-1 lg:col-span-7 bg-white/85 backdrop-blur-xl rounded-3xl p-3 sm:p-6 border border-[#181517]/8 shadow-[0_14px_38px_rgba(24,21,23,0.05)]">
          {/* Demo Model Skin Tone 4-Swatch Selector (in Demo Mode) */}
          {inputMode === 'demo' && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#FAF7F5] border border-[#181517]/6">
              <span className="text-xs font-semibold text-[#1E1B1C]">
                Demo Skin Tone: <span className="text-[#D16B8A]">{selectedSkinTone.label}</span>
              </span>
              <div className="flex items-center gap-0.5 sm:gap-1.5">
                {MODEL_SKIN_TONES.map((tone) => {
                  const isToneActive = tone.id === selectedSkinToneId;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => onSelectSkinTone(tone.id)}
                      title={tone.label}
                      aria-label={`Use ${tone.label} studio demo portrait`}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full cursor-pointer"
                    >
                      <span
                        className={`w-6 h-6 rounded-full border-2 transition-transform block ${
                          isToneActive
                            ? 'border-[#D16B8A] scale-110 ring-2 ring-[#D16B8A]/30'
                            : 'border-white shadow-xs hover:scale-105'
                        }`}
                        style={{ backgroundColor: tone.swatchHex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Swipeable 12-Look Preset Pill Bar Directly Below Mirror (One-Handed Mobile Access) */}
          <div className="flex flex-col">
            <div className="order-1 md:order-2 flex flex-nowrap md:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-1 snap-x mb-2.5 md:mb-0">
              {filteredLooks.map((look) => {
                const isSelected = !activeCustomLook && look.key === selectedLookKey;
                return (
                  <button
                    key={look.key}
                    type="button"
                    onClick={() => {
                      onSelectCustomLook(null);
                      onSelectLook(look.key);
                      if (hdRenderedUrl) {
                        setHdRenderedUrl((prev) => {
                          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
                          return null;
                        });
                      }
                    }}
                    className={`snap-start min-h-[44px] md:min-h-0 px-3.5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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

            <div className="order-2 md:order-1 flex items-center gap-5 overflow-x-auto no-scrollbar border-b border-[#1E1B1C]/10 md:mb-3">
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
                    className={`min-h-[44px] md:min-h-0 pb-2 -mb-px border-b-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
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
          </div>

          {/* Collapsible Controls Accordion on Mobile (< 768px), Always Visible on Desktop (md+) */}
          <div className="mt-3.5 md:mt-4 rounded-2xl bg-[#FAF7F5] border border-[#181517]/6 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileControlsOpen((v) => !v)}
              className="md:hidden w-full flex items-center justify-between px-4 py-3 text-left"
            >
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#181517]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#BE2E5B]" />
                <span>Mirror Controls &amp; Zones</span>
                <span className="font-mono-tabular text-[11px] font-normal text-[#665E61]">
                  ({intensity}%{splitEnabled ? ' · Split' : ''})
                </span>
              </span>
              {mobileControlsOpen ? (
                <ChevronUp className="w-4 h-4 text-[#665E61]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#665E61]" />
              )}
            </button>

            <div className={`${mobileControlsOpen ? 'block' : 'hidden'} md:block p-4 pt-2 md:pt-4 space-y-3.5`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            <div className="pt-2 border-t border-[#1E1B1C]/8">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowZoneControls((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#665E61] hover:text-[#1E1B1C]"
                >
                  {showZoneControls ? (
                    <ChevronUp className="w-3.5 h-3.5 text-[#D16B8A]" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-[#D16B8A]" />
                  )}
                  <span>Fine-Tune Zones (Base · Brows · Eyes · Blush · Lips)</span>
                </button>
                {showZoneControls && (
                  <button
                    type="button"
                    onClick={() => setZoneOpacities(DEFAULT_ZONE_OPACITIES)}
                    className="text-[11px] font-semibold text-[#D16B8A] hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>

              {showZoneControls && (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(
                    [
                      ['base', 'Base'],
                      ['brows', 'Brows'],
                      ['eyes', 'Eyes & Lash'],
                      ['blush', 'Blush & Glow'],
                      ['lips', 'Lip Combo'],
                    ] as const
                  ).map(([zoneKey, zoneLabel]) => (
                    <div key={zoneKey}>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#1E1B1C] mb-1">
                        <span>{zoneLabel}</span>
                        <span className="font-mono-tabular text-[#D16B8A]">
                          {Math.round(zoneOpacities[zoneKey] * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(zoneOpacities[zoneKey] * 100)}
                        onChange={(e) => {
                          const val = Number(e.target.value) / 100;
                          setZoneOpacities((prev) => ({ ...prev, [zoneKey]: val }));
                        }}
                        aria-label={`${zoneLabel} opacity`}
                        className="w-full lumiere-range"
                      />
                    </div>
                  ))}
                </div>
              )}
              </div>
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

        {/* BLOCK C: Clean Beauty Dossier + AI Personal Beauty Stylist */}
        <section className="lg:col-start-8 lg:col-span-5 lg:row-start-1 lg:row-span-2 flex flex-col gap-6">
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
                        onSelectCustomLook(null);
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
                        onSelectCustomLook(null);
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
                  className="min-h-[44px] md:min-h-0 px-3 py-1.5 rounded-full bg-[#FAF7F8] hover:bg-[#F8EBEF] border border-[#1E1B1C]/8 text-[11px] font-medium text-[#1E1B1C] transition-colors text-left cursor-pointer"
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
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (msg.recommendedLookKey) onSelectLook(msg.recommendedLookKey);
                              onSelectCustomLook(msg.customLook!);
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
                          <button
                            type="button"
                            onClick={() => {
                              if (msg.recommendedLookKey) onSelectLook(msg.recommendedLookKey);
                              onSelectCustomLook(msg.customLook!);
                              onOpenVanityKit();
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-[#F8EBEF] border border-[#1E1B1C]/12 text-[#1E1B1C] text-[11px] font-semibold transition-colors"
                          >
                            <ShoppingBag className="w-3 h-3 text-[#D16B8A]" />
                            <span>Shop 8-Step Kit →</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      msg.role === 'assistant' &&
                      msg.recommendedLookKey && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectCustomLook(null);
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
                className="w-11 h-11 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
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
