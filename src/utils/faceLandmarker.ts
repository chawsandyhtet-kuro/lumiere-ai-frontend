import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

const WASM_PRIMARY_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';
const WASM_FALLBACK_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let cachedImageLandmarker: Promise<FaceLandmarker> | null = null;

async function resolveVisionFileset() {
  try {
    return await FilesetResolver.forVisionTasks(WASM_PRIMARY_URL);
  } catch {
    return await FilesetResolver.forVisionTasks(WASM_FALLBACK_URL);
  }
}

export async function createVideoFaceLandmarker(forceCpu = false): Promise<FaceLandmarker> {
  const vision = await resolveVisionFileset();
  const baseConfig = {
    runningMode: 'VIDEO' as const,
    numFaces: 1,
    minFaceDetectionConfidence: 0.35,
    minFacePresenceConfidence: 0.35,
    minTrackingConfidence: 0.35,
  };
  if (forceCpu) {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
      ...baseConfig,
    });
  }
  try {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
      ...baseConfig,
    });
  } catch {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
      ...baseConfig,
    });
  }
}

export function getSharedImageFaceLandmarker(forceCpu = false): Promise<FaceLandmarker> {
  if (forceCpu) {
    cachedImageLandmarker = null;
  }
  if (!cachedImageLandmarker) {
    cachedImageLandmarker = (async () => {
      const vision = await resolveVisionFileset();
      const baseConfig = {
        runningMode: 'IMAGE' as const,
        numFaces: 1,
        minFaceDetectionConfidence: 0.35,
        minFacePresenceConfidence: 0.35,
        minTrackingConfidence: 0.35,
      };
      if (forceCpu) {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
          ...baseConfig,
        });
      }
      try {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
          ...baseConfig,
        });
      } catch {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
          ...baseConfig,
        });
      }
    })();
  }
  return cachedImageLandmarker;
}
