import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

const WASM_PRIMARY_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';
const WASM_FALLBACK_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task';

let cachedImageLandmarker: Promise<FaceLandmarker> | null = null;
let cachedVideoLandmarker: Promise<FaceLandmarker> | null = null;

async function resolveVisionFileset() {
  try {
    return await FilesetResolver.forVisionTasks(WASM_PRIMARY_URL);
  } catch {
    return await FilesetResolver.forVisionTasks(WASM_FALLBACK_URL);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function createVideoFaceLandmarker(): Promise<FaceLandmarker> {
  if (!cachedVideoLandmarker) {
    cachedVideoLandmarker = withTimeout(
      (async () => {
        const vision = await resolveVisionFileset();
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          minFaceDetectionConfidence: 0.35,
          minFacePresenceConfidence: 0.35,
          minTrackingConfidence: 0.35,
        });
      })(),
      20000,
      'FaceLandmarker initialization timed out.'
    ).catch((err) => {
      cachedVideoLandmarker = null;
      throw err;
    });
  }
  return cachedVideoLandmarker;
}

export function resetVideoFaceLandmarkerCache() {
  cachedVideoLandmarker = null;
}

export function getSharedImageFaceLandmarker(forceCpu = true): Promise<FaceLandmarker> {
  if (forceCpu && cachedImageLandmarker) {
    return cachedImageLandmarker;
  }
  if (!cachedImageLandmarker) {
    cachedImageLandmarker = withTimeout(
      (async () => {
        const vision = await resolveVisionFileset();
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          numFaces: 1,
          minFaceDetectionConfidence: 0.35,
          minFacePresenceConfidence: 0.35,
          minTrackingConfidence: 0.35,
        });
      })(),
      20000,
      'Image FaceLandmarker initialization timed out.'
    ).catch((err) => {
      cachedImageLandmarker = null;
      throw err;
    });
  }
  return cachedImageLandmarker;
}

