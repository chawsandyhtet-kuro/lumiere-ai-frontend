import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { FaceLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { ASSETS, getLookByKey, LookKey, MAKEUP_LOOKS } from '../data/looks';
import {
  analyzeFaceWithBackend,
  FaceAnalysisResponse,
  renderHdStudioLook,
  resolveLookKey,
} from '../services/lumiereApi';
import { renderMakeupOnCanvas } from '../utils/arMakeupRenderer';
import { createVideoFaceLandmarker, getSharedImageFaceLandmarker } from '../utils/faceLandmarker';

interface StudioViewProps {
  selectedLookKey: LookKey;
  onSelectLook: (key: LookKey) => void;
}

type InputMode = 'camera' | 'upload' | 'demo';

export function StudioView({ selectedLookKey, onSelectLook }: StudioViewProps) {
  const [inputMode, setInputMode] = useState<InputMode>('camera');
  const [intensity, setIntensity] = useState<number>(85);
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [splitEnabled, setSplitEnabled] = useState<boolean>(false);

  // Camera & MediaPipe state
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [landmarkerReady, setLandmarkerReady] = useState(false);
  const [landmarkerLoading, setLandmarkerLoading] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);

  // Upload Photo state
  const [uploadedFile, setUploadedFile] = useState<Blob | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [hdRenderedUrl, setHdRenderedUrl] = useState<string | null>(null);
  const [hdRendering, setHdRendering] = useState(false);
  const [hdError, setHdError] = useState<string | null>(null);
  const [photoLandmarks, setPhotoLandmarks] = useState<NormalizedLandmark[] | null>(null);

  // Backend Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [slowColdStart, setSlowColdStart] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<FaceAnalysisResponse | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const arCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadedImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);

  const activeLook = getLookByKey(selectedLookKey);
  const activeLookRef = useRef(activeLook);
  const intensityRef = useRef(intensity);
  const splitRef = useRef({ enabled: splitEnabled, percent: splitPercent });

  useEffect(() => {
    activeLookRef.current = activeLook;
  }, [activeLook]);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    splitRef.current = { enabled: splitEnabled, percent: splitPercent };
  }, [splitEnabled, splitPercent]);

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

  const loadDemoPortraitBlob = useCallback(async () => {
    setHdRenderedUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setHdError(null);
    setAnalysisError(null);
    setPhotoLandmarks(null);
    setUploadedPreviewUrl(ASSETS.studioDemo);

    try {
      const resp = await fetch(ASSETS.studioDemo);
      const blob = await resp.blob();
      setUploadedFile(blob);
    } catch {
      setAnalysisError('Could not load demo portrait.');
    }
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this preview—loaded Studio Demo Portrait so you can test all 7 looks and backend analysis right away.'
      );
      setInputMode('demo');
      loadDemoPortraitBlob();
      return;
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
                    vh
                  );
                  ctx.restore();
                } else {
                  renderMakeupOnCanvas(
                    ctx,
                    lm,
                    activeLookRef.current,
                    intensityRef.current,
                    vw,
                    vh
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
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera access is blocked in this preview—loaded Studio Demo Portrait so you can test all 7 looks and backend analysis right away.'
          : 'Camera unavailable right now—loaded Studio Demo Portrait so you can test all 7 looks and backend analysis right away.';
      setCameraError(message);
      setInputMode('demo');
      loadDemoPortraitBlob();
    }
  }, [ensureVideoLandmarker, loadDemoPortraitBlob, stopCamera]);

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

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl && uploadedPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedPreviewUrl);
      }
      if (hdRenderedUrl && hdRenderedUrl.startsWith('blob:')) {
        URL.revokeObjectURL(hdRenderedUrl);
      }
      videoLandmarkerRef.current?.close();
    };
  }, []);

  const detectStaticImageLandmarks = useCallback(async (imgEl: HTMLImageElement) => {
    try {
      const landmarker = await getSharedImageFaceLandmarker();
      const result = landmarker.detect(imgEl);
      setPhotoLandmarks(result.faceLandmarks?.[0] || null);
    } catch {
      setPhotoLandmarks(null);
    }
  }, []);

  // Ensure cached static/demo portraits also trigger landmark mapping immediately
  useEffect(() => {
    if (inputMode === 'camera' || !uploadedPreviewUrl || hdRenderedUrl || photoLandmarks) return;
    const img = uploadedImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      detectStaticImageLandmarks(img);
    }
  }, [inputMode, uploadedPreviewUrl, hdRenderedUrl, photoLandmarks, detectStaticImageLandmarks]);

  // Re-draw static photo / demo portrait overlay with exact same renderMakeupOnCanvas engine
  useEffect(() => {
    if (inputMode === 'camera' || !uploadedPreviewUrl || hdRenderedUrl) return;
    const canvas = photoCanvasRef.current;
    const img = uploadedImgRef.current;
    if (!canvas || !img || !img.complete || !photoLandmarks) return;

    const w = img.naturalWidth || 600;
    const h = img.naturalHeight || 800;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    renderMakeupOnCanvas(
      ctx,
      photoLandmarks,
      activeLook,
      intensity,
      w,
      h,
      splitEnabled ? splitPercent : undefined
    );
  }, [inputMode, uploadedPreviewUrl, hdRenderedUrl, photoLandmarks, activeLook, intensity, splitEnabled, splitPercent]);

  const handleFileSelected = (file: File) => {
    setHdRenderedUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setHdError(null);
    setAnalysisError(null);
    setPhotoLandmarks(null);
    setUploadedFile(file);

    const url = URL.createObjectURL(file);
    setUploadedPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return url;
    });
  };

  const handleLoadDemoPortrait = async () => {
    setCameraError(null);
    setInputMode('demo');
    await loadDemoPortraitBlob();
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
          throw new Error('Turn on your camera or switch to Upload Photo to capture a frame.');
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
        if (!uploadedFile) {
          throw new Error('Please upload a portrait photo or load the Studio Demo Portrait first.');
        }
        fileToAnalyze = uploadedFile;
      }

      const result = await analyzeFaceWithBackend(fileToAnalyze);
      setAnalysis(result);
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
    if (!uploadedFile) {
      setHdError('Upload a photo or load the Studio Demo Portrait first.');
      return;
    }
    setHdError(null);
    setHdRendering(true);
    try {
      const pngUrl = await renderHdStudioLook(uploadedFile, selectedLookKey);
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
    <div className="max-w-6xl mx-auto px-6 py-10 lg:py-14">
      {/* Studio Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] uppercase text-[#D16B8A] mb-2">
            Real-Time AR Mirror · Facial Beauty Studio
          </p>
          <h1 className="font-serif-editorial font-semibold text-3xl sm:text-5xl text-[#1E1B1C] tracking-tight leading-none">
            Live Virtual Studio
          </h1>
        </div>

        {/* Input Mode Switcher with Prominent Studio Demo Portrait Button */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <div className="inline-flex items-center p-1 bg-white rounded-full border border-[#1E1B1C]/10 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setCameraError(null);
                setInputMode('camera');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                setInputMode('upload');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                inputMode === 'demo'
                  ? 'bg-[#D16B8A] text-white'
                  : 'text-[#665E61] hover:text-[#1E1B1C]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Use Studio Demo Portrait</span>
            </button>
          </div>
        </div>
      </div>

      {cameraError && (
        <div className="mb-6 rounded-2xl bg-[#F8EBEF] border border-[#D16B8A]/25 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#1E1B1C]">
          <span>{cameraError}</span>
          <button
            type="button"
            onClick={() => {
              setCameraError(null);
              setInputMode('camera');
            }}
            className="font-semibold text-[#D16B8A] hover:text-[#BC5877] whitespace-nowrap shrink-0"
          >
            Retry Live Camera
          </button>
        </div>
      )}

      {/* Main Two-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* LEFT PANEL: Live Webcam AR Mirror & Photo Upload */}
        <section className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-[#1E1B1C]/8 shadow-[0_18px_50px_rgba(30,27,28,0.05)]">
          {/* 7-Look Pill Selector */}
          <div className="mb-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-[#1E1B1C]">
                Selected Look: <span className="text-[#D16B8A]">{activeLook.name}</span>
              </span>
              <span className="text-xs text-[#665E61]">
                {inputMode === 'camera'
                  ? landmarkerLoading
                    ? 'Loading face mesh...'
                    : faceDetected
                    ? '60fps Face Lock'
                    : landmarkerReady
                    ? 'Center face in mirror'
                    : 'Mirror ready'
                  : hdRenderedUrl
                  ? 'HD Studio Render'
                  : photoLandmarks
                  ? 'Landmarks Mapped'
                  : 'Photo Mode'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {MAKEUP_LOOKS.map((look) => {
                const isSelected = look.key === selectedLookKey;
                return (
                  <button
                    key={look.key}
                    type="button"
                    onClick={() => {
                      onSelectLook(look.key);
                      if (hdRenderedUrl) {
                        setHdRenderedUrl((prev) => {
                          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
                          return null;
                        });
                      }
                    }}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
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

          {/* Mirror / Canvas Viewport */}
          <div className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden bg-[#1E1B1C] border border-[#1E1B1C]/10">
            {inputMode === 'camera' ? (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                />
                <canvas
                  ref={arCanvasRef}
                  className="absolute inset-0 w-full h-full object-cover scale-x-[-1] pointer-events-none"
                />

                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1E1B1C] text-white p-6 text-center">
                    <div className="w-10 h-10 rounded-full border-2 border-[#D16B8A] border-t-transparent animate-spin mb-3" />
                    <p className="text-sm font-medium">Opening vanity mirror...</p>
                  </div>
                )}

                {cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF7F8] text-[#1E1B1C] p-6 text-center">
                    <Camera className="w-8 h-8 text-[#D16B8A] mb-3" />
                    <p className="text-sm font-semibold max-w-md mb-4">{cameraError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={startCamera}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1E1B1C] text-white text-xs font-semibold hover:bg-black/85 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLoadDemoPortrait}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Use Demo Portrait</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                {uploadedPreviewUrl ? (
                  <div className="relative w-full h-full bg-[#FAF7F8] flex items-center justify-center">
                    <img
                      ref={uploadedImgRef}
                      src={hdRenderedUrl || uploadedPreviewUrl}
                      crossOrigin="anonymous"
                      alt="Uploaded portrait for virtual makeup studio"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        if (!hdRenderedUrl) {
                          detectStaticImageLandmarks(e.currentTarget);
                        }
                      }}
                      className="w-full h-full object-contain"
                    />
                    {!hdRenderedUrl && (
                      <canvas
                        ref={photoCanvasRef}
                        className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                      />
                    )}
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FAF7F8] text-[#1E1B1C] p-6 text-center">
                    <div className="w-14 h-14 rounded-full bg-[#F8EBEF] flex items-center justify-center mb-4">
                      <Upload className="w-6 h-6 text-[#D16B8A]" />
                    </div>
                    <p className="text-base font-bold mb-1">Upload a Front-Facing Portrait</p>
                    <p className="text-xs text-[#665E61] max-w-sm mb-5">
                      Even lighting with hair pulled back gives the sharpest proportion and undertone analysis.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1E1B1C] text-white text-xs font-semibold hover:bg-black/85 whitespace-nowrap shrink-0"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Image</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLoadDemoPortrait}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#1E1B1C]/15 text-[#1E1B1C] text-xs font-semibold hover:border-[#D16B8A] whitespace-nowrap shrink-0"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#D16B8A]" />
                        <span>Load Demo Portrait</span>
                      </button>
                    </div>
                  </div>
                )}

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
              </>
            )}

            {/* Before / After Split Divider */}
            {splitEnabled && !hdRenderedUrl && (inputMode === 'camera' ? cameraReady : !!uploadedPreviewUrl) && (
              <div
                style={{ left: `${splitPercent}%` }}
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(30,27,28,0.45)] pointer-events-none z-20"
              >
                <span className="absolute top-3 -left-16 bg-[#1E1B1C]/85 text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
                  Before
                </span>
                <span className="absolute top-3 left-2.5 bg-[#D16B8A] text-white text-[10px] font-semibold px-2.5 py-1 rounded-full">
                  After
                </span>
              </div>
            )}
          </div>

          {/* Controls: Intensity Slider & Before / After Split */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 p-5 rounded-2xl bg-[#FAF7F8]">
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
                  <span>Before / After Split: {splitEnabled ? 'On' : 'Off'}</span>
                </button>
                {splitEnabled && (
                  <span className="font-mono-tabular text-[#665E61]">{splitPercent}%</span>
                )}
              </div>
              <input
                type="range"
                min={10}
                max={90}
                value={splitPercent}
                disabled={!splitEnabled}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                aria-label="Before and after split position"
                className={`w-full lumiere-range ${!splitEnabled ? 'opacity-40 cursor-not-allowed' : ''}`}
              />
            </div>
          </div>

          {/* Primary Studio Action Row */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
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
                    disabled={hdRendering || !uploadedFile}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1E1B1C] hover:bg-black/85 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{hdRendering ? 'Rendering Studio Look...' : 'Render Studio Look'}</span>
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
              className="inline-flex items-center justify-center gap-2.5 bg-[#D16B8A] hover:bg-[#BC5877] disabled:opacity-65 text-white font-semibold text-xs sm:text-sm px-7 py-3.5 rounded-full transition-colors shadow-sm whitespace-nowrap shrink-0 ml-auto"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? 'ANALYZING...' : 'CAPTURE & ANALYZE MY FACE'}</span>
            </button>
          </div>

          {hdError && (
            <p className="mt-3 text-xs text-[#BC5877] font-medium">{hdError}</p>
          )}
        </section>

        {/* RIGHT PANEL: Personalized Face Proportions, Color Season & Do & Don't Results */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          {/* Rose-Tinted Spinner (Handles Render Free-Tier Cold Start) */}
          {analyzing && (
            <div className="bg-white rounded-3xl p-8 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)] flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-full border-4 border-[#F8EBEF] border-t-[#D16B8A] animate-spin mb-5" />
              <h2 className="font-serif-editorial font-semibold text-xl text-[#1E1B1C] mb-2">
                Waking up studio engine &amp; analyzing facial landmarks...
              </h2>
              <p className="text-xs text-[#665E61] max-w-sm leading-relaxed">
                {slowColdStart
                  ? 'First request wakes the cloud studio engine (up to ~60 seconds). Your frame is queued and will return automatically.'
                  : 'Measuring facial proportion ratios, skin Lab* undertone coordinates, and optimal look placements.'}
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
            <div className="bg-white rounded-3xl p-8 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)]">
              <p className="text-xs font-semibold text-[#D16B8A] tracking-wide mb-2">
                Personalized Beauty Dossier
              </p>
              <h2 className="font-serif-editorial font-semibold text-3xl text-[#1E1B1C] leading-tight mb-3">
                Capture Your Frame for Bespoke Analysis
              </h2>
              <p className="text-sm text-[#665E61] leading-relaxed mb-6">
                Tap <strong className="text-[#1E1B1C]">CAPTURE &amp; ANALYZE MY FACE</strong> to evaluate your facial proportions, true skin undertone, seasonal color palette, and personalized Do&apos;s &amp; Don&apos;ts.
              </p>
              <div className="space-y-3.5 pt-5 border-t border-[#1E1B1C]/8 text-xs text-[#665E61]">
                <div className="flex items-center justify-between">
                  <span>01. Facial Geometry &amp; Ratios</span>
                  <span className="font-medium text-[#1E1B1C]">Face shape &amp; placement map</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>02. True Undertone &amp; Color Season</span>
                  <span className="font-medium text-[#1E1B1C]">L* a* b* + 4 shade hexes</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>03. Top Look Match</span>
                  <span className="font-medium text-[#1E1B1C]">One-tap live mirror wear</span>
                </div>
              </div>
            </div>
          )}

          {/* POPULATED ANALYSIS RESULTS */}
          {analysis && !analyzing && (
            <div className="flex flex-col gap-6">
              {/* 1. TOP MATCH CARD */}
              {analysis.makeup_recommendation && (
                <div className="rounded-3xl bg-[#F8EBEF] p-7 border border-[#D16B8A]/25 shadow-[0_14px_38px_rgba(209,107,138,0.1)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="inline-block bg-[#D16B8A] text-white text-[11px] font-semibold px-3 py-1 rounded-full">
                      Recommended for Your Face
                    </span>
                    {runnerUp?.name && (
                      <span className="text-xs text-[#665E61]">
                        Runner-up: <strong className="text-[#1E1B1C]">{runnerUp.name}</strong>
                      </span>
                    )}
                  </div>

                  <h2 className="font-serif-editorial font-semibold text-3xl sm:text-4xl text-[#1E1B1C] leading-none mb-3">
                    {topMatch?.name || getLookByKey(recommendedKey).name}
                  </h2>

                  {recommendationReason && (
                    <p className="text-sm text-[#665E61] leading-relaxed mb-5">
                      {recommendationReason}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectLook(recommendedKey)}
                    className="inline-flex items-center gap-2 bg-[#D16B8A] hover:bg-[#BC5877] text-white text-xs font-semibold px-5 py-3 rounded-full transition-colors whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Wear This Look Now</span>
                  </button>
                </div>
              )}

              {/* 2. FACIAL PROPORTIONS CARD */}
              {analysis.geometry && (
                <div className="bg-white rounded-3xl p-7 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)]">
                  <p className="text-xs font-semibold text-[#D16B8A] mb-1">Facial Proportions</p>
                  <div className="flex items-baseline justify-between gap-4 mb-4">
                    <h3 className="font-serif-editorial font-semibold text-2xl text-[#1E1B1C] capitalize">
                      {analysis.geometry.face_shape || 'Balanced Oval'}
                    </h3>
                    <span className="text-xs text-[#665E61]">Detected Face Shape</span>
                  </div>

                  {analysis.geometry.ratios && (
                    <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#1E1B1C]/8">
                      <div className="bg-[#FAF7F8] rounded-2xl p-3.5">
                        <p className="text-[11px] text-[#665E61] mb-1">Height to Width</p>
                        <p className="font-mono-tabular text-lg font-semibold text-[#1E1B1C]">
                          {typeof analysis.geometry.ratios.height_to_width === 'number'
                            ? analysis.geometry.ratios.height_to_width.toFixed(2)
                            : '—'}
                        </p>
                      </div>
                      <div className="bg-[#FAF7F8] rounded-2xl p-3.5">
                        <p className="text-[11px] text-[#665E61] mb-1">Jaw to Cheek</p>
                        <p className="font-mono-tabular text-lg font-semibold text-[#1E1B1C]">
                          {typeof analysis.geometry.ratios.jaw_to_cheek === 'number'
                            ? analysis.geometry.ratios.jaw_to_cheek.toFixed(2)
                            : '—'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3. COLOR SEASON & UNDERTONE CARD */}
              {colorProfile && (
                <div className="bg-white rounded-3xl p-7 border border-[#1E1B1C]/8 shadow-[0_14px_38px_rgba(30,27,28,0.04)]">
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div>
                      <p className="text-xs font-semibold text-[#D16B8A] mb-1">
                        Color Season &amp; Undertone
                      </p>
                      <h3 className="font-serif-editorial font-semibold text-2xl text-[#1E1B1C] capitalize">
                        {colorProfile.color_season || 'True Seasonal Harmony'}
                      </h3>
                      <p className="text-xs text-[#665E61] mt-0.5 capitalize">
                        Undertone: <strong className="text-[#1E1B1C]">{colorProfile.undertone || 'Neutral'}</strong>
                      </p>
                    </div>

                    {colorProfile.detected_skin_hex && (
                      <div className="flex flex-col items-end shrink-0">
                        <span
                          className="w-11 h-11 rounded-full border-2 border-white shadow-md"
                          style={{ backgroundColor: colorProfile.detected_skin_hex }}
                          title={`Detected skin tone ${colorProfile.detected_skin_hex}`}
                        />
                        <span className="font-mono-tabular text-[11px] text-[#665E61] mt-1">
                          {colorProfile.detected_skin_hex}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Tone Metrics L*, a*, b* */}
                  {(labL !== undefined || labA !== undefined || labB !== undefined) && (
                    <div className="grid grid-cols-3 gap-2.5 mb-5">
                      {[
                        ['L*', labL],
                        ['a*', labA],
                        ['b*', labB],
                      ].map(([axis, val]) => (
                        <div key={String(axis)} className="bg-[#FAF7F8] rounded-xl px-3 py-2 text-center">
                          <span className="block text-[10px] font-medium text-[#665E61]">{axis}</span>
                          <span className="font-mono-tabular text-sm font-semibold text-[#1E1B1C]">
                            {typeof val === 'number' ? val.toFixed(1) : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Clickable Recommended Palette Swatches */}
                  {colorProfile.recommended_palette && (
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <p className="text-xs font-semibold text-[#1E1B1C]">
                          Recommended Shade Hexes
                        </p>
                        {copiedHex && (
                          <span className="text-[11px] font-medium text-[#BC5877]">
                            Copied {copiedHex}
                          </span>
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
                </div>
              )}

              {/* 4. PERSONALIZED DO'S & DON'TS */}
              {analysis.geometry && (analysis.geometry.dos?.length || analysis.geometry.donts?.length) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-white rounded-3xl p-6 border border-[#1E1B1C]/8 shadow-xs">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-3">
                      Your Do&apos;s
                    </h4>
                    <ul className="space-y-2.5">
                      {(analysis.geometry.dos || []).map((item, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-[#665E61] leading-relaxed">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-white rounded-3xl p-6 border border-[#1E1B1C]/8 shadow-xs">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#BC5877] mb-3">
                      Your Don&apos;ts
                    </h4>
                    <ul className="space-y-2.5">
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
        </section>
      </div>
    </div>
  );
}
