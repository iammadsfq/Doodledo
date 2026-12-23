"use client";

function loadImage(src: string): Promise<HTMLImageElement> {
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
 * Flood-fill paper background removal + auto-crop for hand-drawn characters on white/light paper.
 * Runs in <100ms in browser without heavy WASM models, keeping white inner details (e.g. eyes) intact.
 */
export async function removePaperBackgroundAndCrop(
  input: File | string,
  maxOutputSize = 512,
): Promise<string> {
  const src = typeof input === "string" ? input : await fileToDataUrl(input);
  const img = await loadImage(src);

  const workScale = Math.min(1, 480 / Math.max(img.width, img.height, 1));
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

  // Estimate paper color from corners
  const sampleCoords = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  for (const [sx, sy] of sampleCoords) {
    const i = (sy * w + sx) * 4;
    refR += data[i];
    refG += data[i + 1];
    refB += data[i + 2];
  }
  refR /= 4;
  refG /= 4;
  refB /= 4;

  const isPaperPixel = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 20) return true;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const distToCorner = Math.hypot(r - refR, g - refG, b - refB);

    return (lum > 185 && sat < 0.22) || (distToCorner < 48 && sat < 0.28);
  };

  // BFS flood-fill from image border so inner whites stay opaque
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfPaper = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    if (isPaperPixel(p * 4)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfPaper(x, 0);
    pushIfPaper(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfPaper(0, y);
    pushIfPaper(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    data[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) pushIfPaper(x - 1, y);
    if (x < w - 1) pushIfPaper(x + 1, y);
    if (y > 0) pushIfPaper(x, y - 1);
    if (y < h - 1) pushIfPaper(x, y + 1);
  }

  ctx.putImageData(imgData, 0, 0);

  // Compute tight bounding box of remaining non-transparent pixels
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let opaqueCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 25) {
        opaqueCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Fallback if flood-fill removed too much (e.g. non-white background)
  if (opaqueCount < w * h * 0.02 || maxX <= minX || maxY <= minY) {
    return stripExifAndCompress(src, maxOutputSize, 0.9);
  }

  const pad = 12;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(w - cropX, maxX - minX + pad * 2);
  const cropH = Math.min(h - cropY, maxY - minY + pad * 2);

  const outScale = Math.min(1, maxOutputSize / Math.max(cropW, cropH));
  const outW = Math.max(1, Math.round(cropW * outScale));
  const outH = Math.max(1, Math.round(cropH * outScale));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) return canvas.toDataURL("image/png");

  outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);
  return outCanvas.toDataURL("image/png");
}
