"use client";

import { useEffect, useRef, useState } from "react";
import {
  buildPuppetMesh,
  evaluatePuppetPose,
  renderPuppetFrame,
  type PuppetMesh,
} from "@/lib/motion/puppet-engine";
import { soundEngine } from "@/lib/audio/sound-engine";
import type {
  CharacterAnimState,
  CharacterRig,
  MotionArchetype,
} from "@/types/doodledo";

interface Character3DViewerProps {
  src: string;
  alt: string;
  archetype: MotionArchetype;
  rig?: CharacterRig;
  state?: CharacterAnimState;
  onTap?: () => void;
}

const DEPTH_LAYERS = [-8, -4, 0, 4, 8];
const LOGICAL_SIZE = 236;

export function Character3DViewer({
  src,
  alt,
  archetype,
  rig,
  state = "idle",
  onTap,
}: Character3DViewerProps) {
  const [rotY, setRotY] = useState(-16);
  const [rotX, setRotX] = useState(6);
  const [hasSpun, setHasSpun] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const draggingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const movedDistRef = useRef(0);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const meshRef = useRef<PuppetMesh | null>(null);
  const archetypeRef = useRef(archetype);
  const rigRef = useRef(rig);
  const stateRef = useRef(state);
  const tapAtRef = useRef<number | null>(null);

  const depthCanvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    archetypeRef.current = archetype;
    rigRef.current = rig;
    stateRef.current = state;
    if (imgRef.current) {
      meshRef.current = buildPuppetMesh(imgRef.current, rig);
    }
  }, [archetype, rig, state]);

  useEffect(() => {
    let cancelled = false;

    const load = (withCors: boolean) => {
      const img = new Image();
      if (withCors && !src.startsWith("data:")) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => {
        if (cancelled) return;
        imgRef.current = img;
        meshRef.current = buildPuppetMesh(img, rigRef.current);
        setLoadedSrc(src);
      };
      img.onerror = () => {
        if (cancelled) return;
        if (withCors && !src.startsWith("data:")) {
          load(false);
        }
      };
      img.src = src;
    };

    load(true);
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Gentle auto-orbit showcase until the child grabs & spins it
  useEffect(() => {
    if (hasSpun) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setRotY(Math.sin(t * 1.1) * 24);
      setRotX(5 + Math.cos(t * 0.85) * 5);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [hasSpun]);

  const canvasReady = loadedSrc === src;

  // Render the elastic + auto-rigged puppet ONCE per frame to an offscreen canvas,
  // then blit to front, mirrored back, and extruded 3D thickness layers.
  useEffect(() => {
    if (!canvasReady) return;
    const img = imgRef.current;
    if (!img) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.round(LOGICAL_SIZE * dpr);

    const master = document.createElement("canvas");
    master.width = px;
    master.height = px;
    const masterCtx = master.getContext("2d");
    if (!masterCtx) return;

    const layerCanvases = [
      frontCanvasRef.current,
      backCanvasRef.current,
      ...depthCanvasRefs.current,
    ];
    for (const c of layerCanvases) {
      if (c) {
        c.width = px;
        c.height = px;
      }
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    const startMs = performance.now();

    const frame = (now: number) => {
      const t = (now - startMs) / 1000;
      const tapElapsedSec =
        tapAtRef.current !== null ? (now - tapAtRef.current) / 1000 : null;
      if (tapElapsedSec !== null && tapElapsedSec > 0.75) {
        tapAtRef.current = null;
      }

      const mesh = meshRef.current;
      if (mesh && imgRef.current) {
        const pose = evaluatePuppetPose(
          t,
          archetypeRef.current,
          stateRef.current,
          rigRef.current,
          { tapElapsedSec, reactElapsedSec: null },
          reducedMotion,
        );

        // 1. Draw body only (without sparkles) for extruded thickness + back
        masterCtx.save();
        masterCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderPuppetFrame(
          masterCtx,
          imgRef.current,
          mesh,
          pose,
          LOGICAL_SIZE,
          LOGICAL_SIZE,
          t,
          { drawSparkles: false },
        );
        masterCtx.restore();

        for (let i = 0; i < DEPTH_LAYERS.length; i++) {
          const dc = depthCanvasRefs.current[i];
          const dctx = dc?.getContext("2d");
          if (dctx && dc) {
            dctx.clearRect(0, 0, px, px);
            dctx.drawImage(master, 0, 0);
          }
        }

        const backCtx = backCanvasRef.current?.getContext("2d");
        if (backCtx) {
          backCtx.clearRect(0, 0, px, px);
          backCtx.drawImage(master, 0, 0);
        }

        // 2. Front face includes subtle celebratory/tap sparkles
        const frontCtx = frontCanvasRef.current?.getContext("2d");
        if (frontCtx) {
          frontCtx.save();
          frontCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderPuppetFrame(
            frontCtx,
            imgRef.current,
            mesh,
            pose,
            LOGICAL_SIZE,
            LOGICAL_SIZE,
            t,
            { drawSparkles: true },
          );
          frontCtx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [canvasReady]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    setIsDragging(true);
    movedDistRef.current = 0;
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !lastPosRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    movedDistRef.current += Math.hypot(dx, dy);
    if (movedDistRef.current > 6 && !hasSpun) {
      setHasSpun(true);
    }
    setRotY((prev) => prev + dx * 0.95);
    setRotX((prev) => Math.max(-28, Math.min(28, prev - dy * 0.45)));
    lastPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const triggerTap = () => {
    tapAtRef.current = performance.now();
    soundEngine.playTap();
    setHasSpun(true);
    setRotY((prev) => prev + 360);
    onTap?.();
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    const wasTap = movedDistRef.current < 10;
    lastPosRef.current = null;

    if (wasTap) {
      triggerTap();
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div
        role="button"
        tabIndex={0}
        aria-label={`Karakter 3D ${alt}, geser untuk memutar`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            triggerTap();
          }
        }}
        style={{ perspective: "920px" }}
        className="relative flex h-[256px] w-[256px] touch-none select-none cursor-grab items-center justify-center active:cursor-grabbing"
      >
        <div
          className="relative h-[236px] w-[236px]"
          style={{
            transformStyle: "preserve-3d",
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
            transition: isDragging
              ? "none"
              : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {/* Extruded 3D thickness layers */}
          {DEPTH_LAYERS.map((z, idx) => (
            <div
              key={z}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ transform: `translateZ(${z}px)` }}
            >
              <canvas
                ref={(el) => {
                  depthCanvasRefs.current[idx] = el;
                }}
                className={`h-full w-full ${canvasReady ? "block" : "hidden"}`}
                style={{ filter: "brightness(0.76) contrast(1.08)" }}
              />
              {!canvasReady && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-contain"
                  style={{ filter: "brightness(0.76) contrast(1.08)" }}
                />
              )}
            </div>
          ))}

          {/* Front Face */}
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            style={{
              transform: "translateZ(11px)",
              backfaceVisibility: "hidden",
            }}
          >
            <canvas
              ref={frontCanvasRef}
              className={`h-full w-full drop-shadow-[0_12px_16px_rgba(58,35,22,0.28)] ${
                canvasReady ? "block" : "hidden"
              }`}
            />
            {!canvasReady && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={src}
                alt={alt}
                draggable={false}
                className="h-full w-full object-contain drop-shadow-[0_12px_16px_rgba(58,35,22,0.28)]"
              />
            )}
          </div>

          {/* Mirrored Back Face */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            style={{
              transform: "translateZ(-11px) rotateY(180deg)",
              backfaceVisibility: "hidden",
            }}
          >
            <canvas
              ref={backCanvasRef}
              className={`h-full w-full -scale-x-100 ${
                canvasReady ? "block" : "hidden"
              }`}
              style={{ filter: "brightness(0.92)" }}
            />
            {!canvasReady && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={src}
                alt=""
                draggable={false}
                className="h-full w-full -scale-x-100 object-contain"
                style={{ filter: "brightness(0.92)" }}
              />
            )}
          </div>
        </div>
      </div>

      {!hasSpun && (
        <span className="mt-1 rounded-full border-2 border-[#3a2316] bg-[#fff7e3]/90 px-3 py-0.5 font-kid text-xs font-bold text-[#3a2316]">
          Geser untuk putar 3D
        </span>
      )}
    </div>
  );
}
