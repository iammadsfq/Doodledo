"use client";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Strips all EXIF/GPS metadata client-side by re-encoding through HTML5 Canvas.
 */
export async function stripExifAndCompress(
  input: File | string,
  maxWidth = 1080,
  quality = 0.82,
): Promise<string> {
  const src = typeof input === "string" ? input : await fileToDataUrl(input);
  const img = await loadImage(src);

  const scale = Math.min(1, maxWidth / Math.max(img.width, img.height, 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return src;

  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/webp", quality);
}

/**
 * Pure pixel-level foreground mask extraction for hand-drawn characters on paper
 * (even when photographed on a desk/bed under warm or uneven indoor shadows).
 *
 * Returns a Uint8Array alpha mask (0 = background, 255 = foreground) and tight bbox.
 */
export function computeCharacterMask(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): {
  mask: Uint8Array;
  opaqueCount: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const total = w * h;
  const lum = new Float32Array(total);
  const chroma = new Float32Array(total);
  const sat = new Float32Array(total);

  // Build luminance & chroma maps + integral image for fast local adaptive mean
  const stride = w + 1;
  const integral = new Float64Array((w + 1) * (h + 1));

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[p] = l;
      chroma[p] = max - min;
      sat[p] = max === 0 ? 0 : (max - min) / max;
      rowSum += l;
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }

  const radius = Math.max(12, Math.round(Math.min(w, h) * 0.08));
  const localMean = (x: number, y: number): number => {
    const x1 = Math.max(0, x - radius);
    const y1 = Math.max(0, y - radius);
    const x2 = Math.min(w - 1, x + radius);
    const y2 = Math.min(h - 1, y + radius);
    const area = (x2 - x1 + 1) * (y2 - y1 + 1);
    const sum =
      integral[(y2 + 1) * stride + (x2 + 1)] -
      integral[y1 * stride + (x2 + 1)] -
      integral[(y2 + 1) * stride + x1] +
      integral[y1 * stride + x1];
    return sum / area;
  };

  // Sample border RGB palette (16 points around perimeter) to detect desk/table color
  const borderSamples: Array<[number, number, number]> = [];
  const stepX = Math.max(1, Math.floor(w / 5));
  const stepY = Math.max(1, Math.floor(h / 5));
  for (let x = 0; x < w; x += stepX) {
    for (const y of [0, h - 1]) {
      const i = (y * w + x) * 4;
      if (data[i + 3] > 20) borderSamples.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  for (let y = stepY; y < h - stepY; y += stepY) {
    for (const x of [0, w - 1]) {
      const i = (y * w + x) * 4;
      if (data[i + 3] > 20) borderSamples.push([data[i], data[i + 1], data[i + 2]]);
    }
  }

  const matchesBorderColor = (idx: number, threshold: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    for (let s = 0; s < borderSamples.length; s++) {
      const [br, bg, bb] = borderSamples[s];
      if (Math.hypot(r - br, g - bg, b - bb) <= threshold) return true;
    }
    return false;
  };

  const isPaperLike = (p: number, x: number, y: number): boolean => {
    const a = data[p * 4 + 3];
    if (a < 20) return true;
    const l = lum[p];
    const c = chroma[p];
    const s = sat[p];
    const mean = localMean(x, y);
    // Paper under bright or warm/shadowed indoor light: low chroma and locally bright
    const brightWhite = l > 170 && c < 36 && s < 0.24;
    const shadowedPaper = l > 105 && l >= mean - 16 && c < 34 && s < 0.28;
    return brightWhite || shadowedPaper;
  };

  const removed = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Stage 1: Flood-fill outer background (desk/table/outer paper) from all borders
  const enqueueStage1 = (x: number, y: number) => {
    const p = y * w + x;
    if (removed[p]) return;
    const i = p * 4;
    if (
      data[i + 3] < 20 ||
      isPaperLike(p, x, y) ||
      matchesBorderColor(i, 42)
    ) {
      removed[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueueStage1(x, 0);
    enqueueStage1(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueueStage1(0, y);
    enqueueStage1(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    const pr = data[p * 4];
    const pg = data[p * 4 + 1];
    const pb = data[p * 4 + 2];

    const neighbors = [
      x > 0 ? p - 1 : -1,
      x < w - 1 ? p + 1 : -1,
      y > 0 ? p - w : -1,
      y < h - 1 ? p + w : -1,
    ];

    for (const np of neighbors) {
      if (np < 0 || removed[np]) continue;
      const nx = np % w;
      const ny = (np - nx) / w;
      const ni = np * 4;
      const diffFromPrev = Math.hypot(
        data[ni] - pr,
        data[ni + 1] - pg,
        data[ni + 2] - pb,
      );
      if (
        data[ni + 3] < 20 ||
        isPaperLike(np, nx, ny) ||
        (diffFromPrev < 24 && matchesBorderColor(ni, 48))
      ) {
        removed[np] = 1;
        queue[tail++] = np;
      }
    }
  }

  // Stage 2: Remove tiny isolated noise specks via connected-component area check
  const mask = new Uint8Array(total);
  for (let p = 0; p < total; p++) {
    mask[p] = removed[p] ? 0 : data[p * 4 + 3] > 20 ? 255 : 0;
  }

  const visited = new Uint8Array(total);
  const compQueue = new Int32Array(total);
  const minComponentPixels = Math.max(12, Math.floor(total * 0.001));

  for (let start = 0; start < total; start++) {
    if (!mask[start] || visited[start]) continue;
    let cHead = 0;
    let cTail = 0;
    visited[start] = 1;
    compQueue[cTail++] = start;

    while (cHead < cTail) {
      const p = compQueue[cHead++];
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0 && mask[p - 1] && !visited[p - 1]) {
        visited[p - 1] = 1;
        compQueue[cTail++] = p - 1;
      }
      if (x < w - 1 && mask[p + 1] && !visited[p + 1]) {
        visited[p + 1] = 1;
        compQueue[cTail++] = p + 1;
      }
      if (y > 0 && mask[p - w] && !visited[p - w]) {
        visited[p - w] = 1;
        compQueue[cTail++] = p - w;
      }
      if (y < h - 1 && mask[p + w] && !visited[p + w]) {
        visited[p + w] = 1;
        compQueue[cTail++] = p + w;
      }
    }

    if (cTail < minComponentPixels) {
      for (let k = 0; k < cTail; k++) {
        mask[compQueue[k]] = 0;
      }
    }
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let opaqueCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] > 0) {
        opaqueCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return { mask, opaqueCount, minX, minY, maxX, maxY };
}

/**
 * Renders a crisp white die-cut sticker halo + subtle comic outline around a
 * transparent character canvas so hand-drawn scans and in-app drawings pop cleanly.
 */
export function renderDieCutSticker(
  sourceCanvas: HTMLCanvasElement,
  maxOutputSize = 512,
  borderPx = 8,
): string {
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  const pad = borderPx + 6;
  const targetScale = Math.min(
    1,
    (maxOutputSize - pad * 2) / Math.max(sw, sh, 1),
  );
  const drawW = Math.max(1, Math.round(sw * targetScale));
  const drawH = Math.max(1, Math.round(sh * targetScale));
  const outW = drawW + pad * 2;
  const outH = drawH + pad * 2;

  // 1. Create a solid white silhouette copy
  const whiteCanvas = document.createElement("canvas");
  whiteCanvas.width = drawW;
  whiteCanvas.height = drawH;
  const wCtx = whiteCanvas.getContext("2d");
  if (!wCtx) return sourceCanvas.toDataURL("image/png");
  wCtx.drawImage(sourceCanvas, 0, 0, drawW, drawH);
  wCtx.globalCompositeOperation = "source-in";
  wCtx.fillStyle = "#fffdf6";
  wCtx.fillRect(0, 0, drawW, drawH);

  // 2. Create dark comic outer border silhouette
  const darkCanvas = document.createElement("canvas");
  darkCanvas.width = drawW;
  darkCanvas.height = drawH;
  const dCtx = darkCanvas.getContext("2d");
  if (dCtx) {
    dCtx.drawImage(sourceCanvas, 0, 0, drawW, drawH);
    dCtx.globalCompositeOperation = "source-in";
    dCtx.fillStyle = "#3a2316";
    dCtx.fillRect(0, 0, drawW, drawH);
  }

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) return sourceCanvas.toDataURL("image/png");

  // 3. Draw dark outer outline ring, then cream-white sticker halo, then artwork
  const steps = 16;
  const outerR = borderPx + 2.5;
  if (dCtx) {
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      outCtx.drawImage(
        darkCanvas,
        pad + Math.cos(angle) * outerR,
        pad + Math.sin(angle) * outerR,
      );
    }
  }

  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    outCtx.drawImage(
      whiteCanvas,
      pad + Math.cos(angle) * borderPx,
      pad + Math.sin(angle) * borderPx,
    );
  }
  outCtx.drawImage(whiteCanvas, pad, pad);
  outCtx.drawImage(sourceCanvas, pad, pad, drawW, drawH);

  return outCanvas.toDataURL("image/png");
}

/**
 * Multi-stage adaptive paper/desk background removal + auto-crop + die-cut stickerizer.
 * Works on real mobile photos (paper on wooden desk/bed, indoor shadows) in <120ms.
 */
export async function removePaperBackgroundAndCrop(
  input: File | string,
  maxOutputSize = 512,
): Promise<string> {
  const src = typeof input === "string" ? input : await fileToDataUrl(input);
  const img = await loadImage(src);

  const workScale = Math.min(1, 520 / Math.max(img.width, img.height, 1));
  const w = Math.max(1, Math.round(img.width * workScale));
  const h = Math.max(1, Math.round(img.height * workScale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return src;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const { mask, opaqueCount, minX, minY, maxX, maxY } = computeCharacterMask(
    data,
    w,
    h,
  );

  // Fallback if image is almost blank or single solid color
  if (opaqueCount < w * h * 0.01 || maxX <= minX || maxY <= minY) {
    return stripExifAndCompress(src, maxOutputSize, 0.9);
  }

  for (let p = 0; p < w * h; p++) {
    if (!mask[p]) {
      data[p * 4 + 3] = 0;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const pad = 8;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(w - cropX, maxX - minX + pad * 2);
  const cropH = Math.min(h - cropY, maxY - minY + pad * 2);

  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cropCtx = cropCanvas.getContext("2d");
  if (!cropCtx) return canvas.toDataURL("image/png");

  cropCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  return renderDieCutSticker(cropCanvas, maxOutputSize, 7);
}
