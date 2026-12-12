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

export async function createVideoFaceLandmarker(): Promise<FaceLandmarker> {
  const vision = await resolveVisionFileset();
  try {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
    });
  } catch {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
    });
  }
}

export function getSharedImageFaceLandmarker(): Promise<FaceLandmarker> {
  if (!cachedImageLandmarker) {
    cachedImageLandmarker = (async () => {
      const vision = await resolveVisionFileset();
      try {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
          runningMode: 'IMAGE',
          numFaces: 1,
        });
      } catch {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
          runningMode: 'IMAGE',
          numFaces: 1,
        });
      }
    })();
  }
  return cachedImageLandmarker;
}
