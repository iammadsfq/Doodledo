"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, RotateCcw, Trash2 } from "lucide-react";
import { renderDieCutSticker } from "@/lib/media/image-processor";

const CRAYON_COLORS = [
  { name: "Hitam", value: "#3a2316" },
  { name: "Merah", value: "#e03c28" },
  { name: "Oranye", value: "#f58a42" },
  { name: "Kuning", value: "#ffc83d" },
  { name: "Hijau", value: "#5cb832" },
  { name: "Biru", value: "#2e7bd6" },
  { name: "Ungu", value: "#8b5cf6" },
  { name: "Merah Muda", value: "#ec4899" },
];

const BRUSH_SIZES = [
  { label: "Kecil", size: 6 },
  { label: "Sedang", size: 13 },
  { label: "Besar", size: 22 },
];

interface DrawingCanvasProps {
  disabled?: boolean;
  onFinishDrawing: (stickerDataUrl: string) => void;
}

export function DrawingCanvas({
  disabled = false,
  onFinishDrawing,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [color, setColor] = useState("#8b5cf6");
  const [brushSize, setBrushSize] = useState(13);
  const [tool, setTool] = useState<"brush" | "eraser">("brush");
  const [hasStrokes, setHasStrokes] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  const CANVAS_SIZE = 512;

  const saveSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current.push(snap);
    if (historyRef.current.length > 25) {
      historyRef.current.shift();
    }
    setCanUndo(historyRef.current.length > 1);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
  }, []);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = tool === "eraser" ? brushSize * 1.6 : brushSize;
    ctx.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = color;
    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (tool === "brush") setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = tool === "eraser" ? brushSize * 1.6 : brushSize;
    ctx.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = color;

    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    lastPointRef.current = pt;
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    saveSnapshot();
  };

  const handleUndo = () => {
    if (historyRef.current.length <= 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    historyRef.current.pop();
    const prev = historyRef.current[historyRef.current.length - 1];
    ctx.putImageData(prev, 0, 0);
    setCanUndo(historyRef.current.length > 1);
    setHasStrokes(historyRef.current.length > 1);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
    setCanUndo(false);
    setHasStrokes(false);
  };

  const handleExport = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = 0;
    let maxY = 0;
    let painted = 0;

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (data[(y * canvas.width + x) * 4 + 3] > 20) {
          painted++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (painted < 10 || maxX <= minX || maxY <= minY) return;

    const pad = 12;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(canvas.width - cropX, maxX - minX + pad * 2);
    const cropH = Math.min(canvas.height - cropY, maxY - minY + pad * 2);

    const cropCanvas = document.createElement("canvas");
    cropCanvas.width = cropW;
    cropCanvas.height = cropH;
    const cropCtx = cropCanvas.getContext("2d");
    if (!cropCtx) return;

    cropCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    const stickerDataUrl = renderDieCutSticker(cropCanvas, 512, 8);
    onFinishDrawing(stickerDataUrl);
  };

  return (
    <div className="flex flex-1 flex-col justify-between gap-3 px-4 pb-5 pt-3">
      {/* Drawing Paper Board */}
      <div className="relative flex flex-1 items-center justify-center">
        <div
          className="relative aspect-square w-full max-w-[360px] overflow-hidden rounded-[20px] border-4 border-[#3a2316] bg-[#fffdf8] shadow-[0_6px_0_#3a2316]"
          style={{
            backgroundImage:
              "radial-gradient(#e5d5b5 1.5px, transparent 1.5px)",
            backgroundSize: "18px 18px",
          }}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            aria-label="Kanvas gambar karakter"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            onContextMenu={(e) => e.preventDefault()}
            className="h-full w-full touch-none select-none cursor-crosshair"
          />

          {!hasStrokes && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
              <p className="rounded-[12px] border-2 border-dashed border-[#c7b089] bg-[#fffdf8]/85 px-4 py-2 font-kid text-[18px] font-bold text-[#8a6e4b]">
                Gambar tokohmu di sini pakai jari!
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Palette & Tools Card */}
      <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] p-3 shadow-[0_5px_0_#3a2316]">
        {/* 8 Crayon Colors */}
        <div className="grid grid-cols-8 gap-1.5">
          {CRAYON_COLORS.map((c) => {
            const active = tool === "brush" && color === c.value;
            return (
              <button
                key={c.value}
                type="button"
                aria-label={`Warna ${c.name}`}
                onClick={() => {
                  setTool("brush");
                  setColor(c.value);
                }}
                className={`h-9 w-full rounded-full border-[3px] border-[#3a2316] transition-transform ${
                  active ? "scale-110 ring-2 ring-[#3a2316] ring-offset-2" : ""
                }`}
                style={{ backgroundColor: c.value }}
              />
            );
          })}
        </div>

        {/* Brush Sizes + Eraser + Undo + Clear */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {BRUSH_SIZES.map((b) => {
              const selected = tool === "brush" && brushSize === b.size;
              return (
                <button
                  key={b.label}
                  type="button"
                  aria-label={`Kuas ${b.label}`}
                  onClick={() => {
                    setTool("brush");
                    setBrushSize(b.size);
                  }}
                  className={`flex h-10 w-10 items-center justify-center rounded-[11px] border-[3px] border-[#3a2316] ${
                    selected ? "bg-[#ffc83d]" : "bg-white"
                  }`}
                >
                  <span
                    className="rounded-full bg-[#3a2316]"
                    style={{
                      width: Math.min(20, b.size + 2),
                      height: Math.min(20, b.size + 2),
                    }}
                  />
                </button>
              );
            })}

            <button
              type="button"
              aria-label="Penghapus"
              onClick={() => setTool((t) => (t === "eraser" ? "brush" : "eraser"))}
              className={`flex h-10 w-10 items-center justify-center rounded-[11px] border-[3px] border-[#3a2316] ${
                tool === "eraser" ? "bg-[#ffc83d]" : "bg-white"
              }`}
            >
              <Eraser className="h-5 w-5 stroke-[2.5] text-[#3a2316]" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              aria-label="Urungkan"
              className="flex h-10 w-10 items-center justify-center rounded-[11px] border-[3px] border-[#3a2316] bg-white disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4 stroke-[2.5] text-[#3a2316]" />
            </button>
            <button
              type="button"
              disabled={!hasStrokes}
              onClick={handleClear}
              aria-label="Hapus kanvas"
              className="flex h-10 w-10 items-center justify-center rounded-[11px] border-[3px] border-[#3a2316] bg-[#ffe0c2] disabled:opacity-40"
            >
              <Trash2 className="h-4 w-4 stroke-[2.5] text-[#97380b]" />
            </button>
          </div>
        </div>
      </div>

      {/* Finish Drawing CTA */}
      <button
        type="button"
        disabled={!hasStrokes || disabled}
        onClick={handleExport}
        className={
          hasStrokes && !disabled
            ? "flex h-[68px] w-full items-center justify-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[26px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
            : "flex h-[68px] w-full items-center justify-center gap-2 rounded-[18px] border-4 border-[#a98f62] bg-[#f2ddb0] pb-1 font-display text-[26px] text-[#6b5138]"
        }
      >
        <span>Selesai Gambar</span>
      </button>
    </div>
  );
}
