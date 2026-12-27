"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseHoldActionOptions {
  durationMs?: number;
  disabled?: boolean;
  onStart?: () => void;
  onComplete: () => void | Promise<void>;
}

/**
 * Hardened press-and-hold hook (3s default) with pointer capture so mobile
 * touch drift and long-press gestures do not prematurely cancel the hold.
 */
export function useHoldAction({
  durationMs = 3000,
  disabled = false,
  onStart,
  onComplete,
}: UseHoldActionOptions) {
  const [holdProgress, setHoldProgress] = useState(0);
  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const onStartRef = useRef(onStart);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onStartRef.current = onStart;
    onCompleteRef.current = onComplete;
  }, [onStart, onComplete]);

  useEffect(() => {
    return () => {
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    };
  }, []);

  const cancelHold = useCallback((e?: React.PointerEvent<HTMLElement>) => {
    if (
      e &&
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    activePointerIdRef.current = null;
    holdStartRef.current = null;
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setHoldProgress(0);
  }, []);

  const startHold = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (disabled) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
      onStartRef.current?.();
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
      holdStartRef.current = performance.now();
      const tick = (now: number) => {
        if (holdStartRef.current === null) return;
        const pct = Math.min(
          100,
          ((now - holdStartRef.current) / durationMs) * 100,
        );
        setHoldProgress(pct);
        if (pct >= 100) {
          holdStartRef.current = null;
          holdRafRef.current = null;
          activePointerIdRef.current = null;
          void onCompleteRef.current();
        } else {
          holdRafRef.current = requestAnimationFrame(tick);
        }
      };
      holdRafRef.current = requestAnimationFrame(tick);
    },
    [disabled, durationMs],
  );

  const holdButtonProps = {
    onPointerDown: startHold,
    onPointerUp: cancelHold,
    onPointerCancel: cancelHold,
    onLostPointerCapture: cancelHold,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    style: {
      WebkitTouchCallout: "none" as const,
      WebkitUserSelect: "none" as const,
    },
  };

  return { holdProgress, cancelHold, holdButtonProps };
}
