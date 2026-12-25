"use client";

import { useEffect, useRef, useState } from "react";

interface ParentalGateProps {
  label: string;
  mode?: "hold" | "slide";
  holdMs?: number;
  variant?: "default" | "danger";
  onUnlock: () => void;
}

export function ParentalGate({
  label,
  mode = "hold",
  holdMs = 1800,
  variant = "default",
  onUnlock,
}: ParentalGateProps) {
  const [progress, setProgress] = useState(0);
  const [slideValue, setSlideValue] = useState(0);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const unlockedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  if (mode === "slide") {
    return (
      <div className="w-full rounded-lg border border-zinc-300 bg-zinc-50 p-3">
        <div className="mb-2 flex items-center justify-between text-xs text-zinc-600">
          <span>{label}</span>
          <span>{slideValue >= 95 ? "Unlocked" : "Slide →"}</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={slideValue}
          onChange={(e) => {
            const val = Number(e.target.value);
            setSlideValue(val);
            if (val >= 95) {
              setSlideValue(0);
              onUnlock();
            }
          }}
          onPointerUp={() => {
            if (slideValue < 95) setSlideValue(0);
          }}
          aria-label={label}
          className="h-2 w-full cursor-pointer accent-zinc-900"
        />
      </div>
    );
  }

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    unlockedRef.current = false;
    startRef.current = Date.now();
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - startRef.current) / holdMs) * 100);
      setProgress(pct);
      if (pct >= 100 && !unlockedRef.current) {
        unlockedRef.current = true;
        if (timerRef.current) window.clearInterval(timerRef.current);
        setProgress(0);
        onUnlock();
      }
    }, 30);
  };

  const cancelHold = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setProgress(0);
  };

  const borderStyle =
    variant === "danger"
      ? "border-red-300 text-red-700"
      : "border-zinc-300 text-zinc-900";
  const fillStyle = variant === "danger" ? "bg-red-100" : "bg-zinc-200";

  return (
    <button
      type="button"
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onLostPointerCapture={cancelHold}
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      className={`relative w-full touch-none select-none overflow-hidden rounded-lg border bg-white px-4 py-3 text-sm font-medium ${borderStyle}`}
    >
      <span
        className={`pointer-events-none absolute inset-y-0 left-0 transition-none ${fillStyle}`}
        style={{ width: `${progress}%` }}
      />
      <span className="relative z-10">{label} (Tahan 2d)</span>
    </button>
  );
}
