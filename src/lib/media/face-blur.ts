"use client";

import {
  fileToDataUrl,
  loadImage,
  stripExifAndCompress,
} from "@/lib/media/image-processor";

export interface FaceBox {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

const LOCAL_MODEL_URL = "/models/blaze_face_short_range.tflite";
const MEDIAPIPE_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const INIT_TIMEOUT_MS = 3500;
const MIN_FACE_CONFIDENCE = 0.78;

type FaceDetectorInstance = {
  detect: (image: HTMLCanvasElement) => {
    detections: Array<{
      boundingBox?: FaceBox;
      categories?: Array<{ score?: number }>;
    }>;
  };
  close?: () => void;
};

let detectorPromise: Promise<FaceDetectorInstance | null> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

/**
 * Secondary pixel-level sanity check in YCbCr color space to reject obvious
 * non-face false positives from BlazeFace (e.g. glowing white ceiling lamps,
 * grey walls, or monochrome household objects).
 */
export function isLikelyHumanFaceRegion(
  data: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  box: FaceBox,
): boolean {
  if (box.width < 12 || box.height < 12) return false;
  const aspect = box.width / box.height;
  if (aspect < 0.45 || aspect > 2.0) return false;

  const xStart = Math.max(0, Math.floor(box.originX));
  const yStart = Math.max(0, Math.floor(box.originY));
  const xEnd = Math.min(imgWidth, Math.ceil(box.originX + box.width));
  const yEnd = Math.min(imgHeight, Math.ceil(box.originY + box.height));

  const step = Math.max(1, Math.floor(Math.min(box.width, box.height) / 16));
  let total = 0;
  let skinCount = 0;
  let blownOutWhiteCount = 0;

  for (let y = yStart; y < yEnd; y += step) {
    for (let x = xStart; x < xEnd; x += step) {
      const i = (y * imgWidth + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      total++;

      if (r >= 235 && g >= 235 && b >= 235) {
        blownOutWhiteCount++;
        continue;
      }

      // Broad YCbCr human skin-tone envelope (covers light to dark skin tones)
      const yLuma = 0.299 * r + 0.587 * g + 0.114 * b;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      if (
        yLuma >= 35 &&
        yLuma <= 235 &&
        cb >= 77 &&
        cb <= 127 &&
        cr >= 133 &&
        cr <= 175
      ) {
        skinCount++;
      }
    }
  }

  if (total === 0) return false;
  if (blownOutWhiteCount / total > 0.55) return false;
  return skinCount / total >= 0.15;
}

/**
 * Expands a detected face bounding box to cover forehead, ears, and chin,
 * clamped safely inside the image dimensions.
 */
export function expandFaceBox(
  box: FaceBox,
  canvasWidth: number,
  canvasHeight: number,
): FaceBox {
  const padX = box.width * 0.24;
  const padTop = box.height * 0.32;
  const padBottom = box.height * 0.2;

  const x1 = Math.max(0, Math.floor(box.originX - padX));
  const y1 = Math.max(0, Math.floor(box.originY - padTop));
  const x2 = Math.min(canvasWidth, Math.ceil(box.originX + box.width + padX));
  const y2 = Math.min(
    canvasHeight,
    Math.ceil(box.originY + box.height + padBottom),
  );

  return {
    originX: x1,
    originY: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
  };
}

/**
 * Irreversibly pixelates and softens all pixels inside the elliptical face region.
 * Operates directly on RGBA ImageData so it works identically on iOS Safari,
 * Android Chrome, Desktop browsers, and headless/jsdom test environments.
 */
export function pixelateEllipseInImageData(
  data: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  box: FaceBox,
  blockSize?: number,
): void {
  if (box.width < 2 || box.height < 2) return;

  const cx = box.originX + box.width / 2;
  const cy = box.originY + box.height / 2;
  const rx = box.width / 2;
  const ry = box.height / 2;
  const cell = Math.max(
    8,
    blockSize ?? Math.round(Math.max(box.width, box.height) / 7),
  );

  const xStart = Math.max(0, Math.floor(box.originX));
  const yStart = Math.max(0, Math.floor(box.originY));
  const xEnd = Math.min(imgWidth, Math.ceil(box.originX + box.width));
  const yEnd = Math.min(imgHeight, Math.ceil(box.originY + box.height));

  // Pass 1: Strong mosaic pixelation inside the face ellipse
  for (let by = yStart; by < yEnd; by += cell) {
    for (let bx = xStart; bx < xEnd; bx += cell) {
      const bxEnd = Math.min(xEnd, bx + cell);
      const byEnd = Math.min(yEnd, by + cell);

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;

      for (let y = by; y < byEnd; y++) {
        for (let x = bx; x < bxEnd; x++) {
          const i = (y * imgWidth + x) * 4;
          sumR += data[i];
          sumG += data[i + 1];
          sumB += data[i + 2];
          count++;
        }
      }

      if (count === 0) continue;
      const avgR = Math.round(sumR / count);
      const avgG = Math.round(sumG / count);
      const avgB = Math.round(sumB / count);

      for (let y = by; y < byEnd; y++) {
        const dy = (y - cy) / ry;
        for (let x = bx; x < bxEnd; x++) {
          const dx = (x - cx) / rx;
          const distSq = dx * dx + dy * dy;
          if (distSq > 1) continue;

          const i = (y * imgWidth + x) * 4;
          // Soft feathered edge on outer 15% of the ellipse
          if (distSq > 0.78) {
            const blend = (1 - distSq) / 0.22;
            data[i] = Math.round(data[i] * (1 - blend) + avgR * blend);
            data[i + 1] = Math.round(data[i + 1] * (1 - blend) + avgG * blend);
            data[i + 2] = Math.round(data[i + 2] * (1 - blend) + avgB * blend);
          } else {
            data[i] = avgR;
            data[i + 1] = avgG;
            data[i + 2] = avgB;
          }
        }
      }
    }
  }
}

async function createDetector(): Promise<FaceDetectorInstance | null> {
  if (typeof window === "undefined") return null;

  try {
    const { FaceDetector, FilesetResolver } = await import(
      "@mediapipe/tasks-vision"
    );
    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

    // Try GPU first for fast mobile inference; fall back cleanly to CPU
    try {
      return (await FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: LOCAL_MODEL_URL,
          delegate: "GPU",
        },
        runningMode: "IMAGE",
        minDetectionConfidence: MIN_FACE_CONFIDENCE,
      })) as unknown as FaceDetectorInstance;
    } catch {
      return (await FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: LOCAL_MODEL_URL,
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        minDetectionConfidence: MIN_FACE_CONFIDENCE,
      })) as unknown as FaceDetectorInstance;
    }
  } catch {
    return null;
  }
}

/**
 * Warms up the on-device MediaPipe FaceDetector in the background while
 * the child is using the Treasure Hunt camera.
 */
export function preloadFaceDetector(): Promise<FaceDetectorInstance | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!detectorPromise) {
    detectorPromise = createDetector().then((instance) => {
      if (!instance) detectorPromise = null;
      return instance;
    });
  }
  return detectorPromise;
}

/**
 * Privacy-by-design Treasure Hunt photo sanitizer:
 * 1. Strips all EXIF/GPS metadata & resizes via canvas.
 * 2. Detects accidental human faces on-device using local BlazeFace (.tflite).
 * 3. Permanently blurs any detected faces before uploading or sending to AI Vision.
 * 4. Fails gracefully (returns EXIF-stripped photo) if WASM/offline is unavailable.
 */
export async function sanitizeFindingPhoto(
  input: File | string,
  maxWidth = 1080,
  quality = 0.82,
): Promise<{ dataUrl: string; displayDataUrl: string; facesBlurred: number }> {
  const src = typeof input === "string" ? input : await fileToDataUrl(input);

  try {
    const img = await loadImage(src);
    const scale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      const fallbackUrl = await stripExifAndCompress(src, maxWidth, quality);
      return {
        dataUrl: fallbackUrl,
        displayDataUrl: fallbackUrl,
        facesBlurred: 0,
      };
    }

    ctx.drawImage(img, 0, 0, width, height);

    // Clean EXIF-stripped photo for child UI & parent album display
    const displayDataUrl = canvas.toDataURL("image/webp", quality);
    let aiDataUrl = displayDataUrl;
    let facesBlurred = 0;

    // Skip face detection on tiny placeholder/1x1 test images
    if (width >= 48 && height >= 48) {
      const detector = await withTimeout(
        preloadFaceDetector(),
        INIT_TIMEOUT_MS,
        null,
      );

      if (detector) {
        try {
          const result = detector.detect(canvas);
          const rawBoxes = (result.detections ?? [])
            .filter((d) => {
              const score = d.categories?.[0]?.score ?? 0;
              return Boolean(d.boundingBox) && score >= MIN_FACE_CONFIDENCE;
            })
            .map((d) => d.boundingBox!)
            .filter((b) => b.width >= 12 && b.height >= 12);

          if (rawBoxes.length > 0) {
            const imgData = ctx.getImageData(0, 0, width, height);
            const verifiedBoxes = rawBoxes
              .filter((raw) =>
                isLikelyHumanFaceRegion(imgData.data, width, height, raw),
              )
              .map((raw) => expandFaceBox(raw, width, height))
              .filter((b) => b.width >= 8 && b.height >= 8);

            if (verifiedBoxes.length > 0) {
              for (const box of verifiedBoxes) {
                pixelateEllipseInImageData(imgData.data, width, height, box);
              }
              ctx.putImageData(imgData, 0, 0);
              aiDataUrl = canvas.toDataURL("image/webp", quality);
              facesBlurred = verifiedBoxes.length;
            }
          }
        } catch {
          // Graceful fallback: keep EXIF-stripped photo if detection throws
        }
      }
    }

    return {
      dataUrl: aiDataUrl,
      displayDataUrl,
      facesBlurred,
    };
  } catch {
    const fallbackUrl = await stripExifAndCompress(src, maxWidth, quality);
    return {
      dataUrl: fallbackUrl,
      displayDataUrl: fallbackUrl,
      facesBlurred: 0,
    };
  }
}
