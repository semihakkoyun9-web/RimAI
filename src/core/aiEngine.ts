import {
  env,
  pipeline,
  RawImage,
  type BackgroundRemovalPipeline,
} from '@huggingface/transformers';

export type EngineStatus = 'ready' | 'downloading' | 'processing' | 'error';

export interface ModelProgressState {
  status: 'idle' | 'downloading' | 'ready' | 'error';
  progress: number; // 0..100
  file: string;
  message: string;
}

export interface AIEngineSnapshot {
  status: EngineStatus;
  statusLabel: string;
  bgRemover: ModelProgressState;
}

export interface BackgroundRemovalResult {
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
  durationMs: number;
}

const BG_MODEL_ID = 'Xenova/modnet';

let envConfigured = false;
let bgPipelinePromise: Promise<BackgroundRemovalPipeline> | null = null;
let activeBgTasks = 0;

let state: AIEngineSnapshot = {
  status: 'ready',
  statusLabel: 'Hazır',
  bgRemover: {
    status: 'idle',
    progress: 0,
    file: '',
    message: 'Xenova/modnet hazır bekliyor',
  },
};

const listeners = new Set<(snapshot: AIEngineSnapshot) => void>();

function deriveGlobalStatus(
  bg: ModelProgressState
): { status: EngineStatus; statusLabel: string } {
  if (bg.status === 'downloading') {
    return {
      status: 'downloading',
      statusLabel: bg.progress > 4 ? `Model %${bg.progress}` : 'Model İndiriliyor',
    };
  }
  if (activeBgTasks > 0) {
    return { status: 'processing', statusLabel: 'İşleniyor...' };
  }
  if (bg.status === 'error') {
    return { status: 'error', statusLabel: 'Model Hatası' };
  }
  return { status: 'ready', statusLabel: 'Hazır' };
}

function notify() {
  const snapshot: AIEngineSnapshot = {
    ...state,
    bgRemover: { ...state.bgRemover },
  };
  listeners.forEach((listener) => listener(snapshot));
}

function updateState(partial: Partial<Pick<AIEngineSnapshot, 'bgRemover'>>) {
  const nextBg = partial.bgRemover ?? state.bgRemover;
  const derived = deriveGlobalStatus(nextBg);
  state = {
    ...state,
    ...partial,
    status: derived.status,
    statusLabel: derived.statusLabel,
  };
  notify();
}

function ensureTransformersEnv() {
  if (envConfigured) return;
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  envConfigured = true;
}

export function getEngineSnapshot(): AIEngineSnapshot {
  return {
    ...state,
    bgRemover: { ...state.bgRemover },
  };
}

export function subscribeEngineState(listener: (snapshot: AIEngineSnapshot) => void): () => void {
  listeners.add(listener);
  listener(getEngineSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

interface HFProgressEvent {
  status?: string;
  progress?: number;
  file?: string;
}

async function getBackgroundRemoverPipeline(): Promise<BackgroundRemovalPipeline> {
  ensureTransformersEnv();
  if (!bgPipelinePromise) {
    updateState({
      bgRemover: {
        status: 'downloading',
        progress: 4,
        file: BG_MODEL_ID,
        message: 'Xenova/modnet indiriliyor...',
      },
    });

    bgPipelinePromise = pipeline('background-removal', BG_MODEL_ID, {
      progress_callback: (event: HFProgressEvent) => {
        if (event.status === 'progress' && typeof event.progress === 'number') {
          const pct = Math.max(1, Math.min(99, Math.round(event.progress)));
          updateState({
            bgRemover: {
              status: 'downloading',
              progress: pct,
              file: event.file ?? BG_MODEL_ID,
              message: `Xenova/modnet indiriliyor (%${pct})`,
            },
          });
        } else if (event.status === 'ready') {
          updateState({
            bgRemover: {
              status: 'ready',
              progress: 100,
              file: BG_MODEL_ID,
              message: 'Xenova/modnet tarayıcıda hazır',
            },
          });
        }
      },
    }).catch((err: unknown) => {
      bgPipelinePromise = null;
      const msg = err instanceof Error ? err.message : 'Model indirilemedi';
      updateState({
        bgRemover: {
          status: 'error',
          progress: 0,
          file: BG_MODEL_ID,
          message: `Model yüklenemedi: ${msg}`,
        },
      });
      throw err;
    });
  }
  return bgPipelinePromise;
}

async function rawImageToPngBlob(image: RawImage): Promise<Blob> {
  if (typeof image.toBlob === 'function') {
    const maybeBlob = await image.toBlob('image/png');
    if (maybeBlob instanceof Blob) {
      return maybeBlob;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D bağlamı oluşturulamadı.');
  }

  const rgba = new Uint8ClampedArray(image.width * image.height * 4);
  if (image.channels === 4) {
    rgba.set(image.data);
  } else if (image.channels === 3) {
    for (let i = 0, j = 0; i < image.data.length; i += 3, j += 4) {
      rgba[j] = image.data[i];
      rgba[j + 1] = image.data[i + 1];
      rgba[j + 2] = image.data[i + 2];
      rgba[j + 3] = 255;
    }
  }
  ctx.putImageData(new ImageData(rgba, image.width, image.height), 0, 0);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG çıktısı oluşturulamadı.'));
    }, 'image/png');
  });
}

/**
 * Removes background from an image URL / Data URL / Object URL client-side via Xenova/modnet.
 */
export async function removeImageBackground(imageSourceUrl: string): Promise<BackgroundRemovalResult> {
  const start = performance.now();
  const segmenter = await getBackgroundRemoverPipeline();

  activeBgTasks += 1;
  updateState({
    bgRemover: {
      ...state.bgRemover,
      status: 'ready',
      progress: 100,
      message: 'Segmentasyon maskesi hesaplanıyor...',
    },
  });

  try {
    const inputImage = await RawImage.fromURL(imageSourceUrl);
    const output = await segmenter(inputImage);
    const resultImage = Array.isArray(output) ? output[0] : output;
    if (!resultImage) {
      throw new Error('Segmentasyon çıktısı alınamadı.');
    }

    const blob = await rawImageToPngBlob(resultImage);
    const objectUrl = URL.createObjectURL(blob);
    const durationMs = Math.round(performance.now() - start);

    activeBgTasks = Math.max(0, activeBgTasks - 1);
    updateState({
      bgRemover: {
        status: 'ready',
        progress: 100,
        file: BG_MODEL_ID,
        message: `Tamamlandı (${(durationMs / 1000).toFixed(1)} sn)`,
      },
    });

    return {
      blob,
      objectUrl,
      width: resultImage.width,
      height: resultImage.height,
      durationMs,
    };
  } catch (err) {
    activeBgTasks = Math.max(0, activeBgTasks - 1);
    const msg = err instanceof Error ? err.message : 'Görsel işlenemedi';
    updateState({
      bgRemover: {
        ...state.bgRemover,
        status: 'error',
        message: msg,
      },
    });
    throw err;
  }
}
