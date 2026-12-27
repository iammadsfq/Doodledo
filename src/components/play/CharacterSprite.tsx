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

interface CharacterSpriteProps {
  src: string;
  alt: string;
  archetype: MotionArchetype;
  rig?: CharacterRig;
  state?: CharacterAnimState;
  size?: "sm" | "md" | "lg";
  tiltX?: number;
  tiltY?: number;
  /** Increment to trigger a short happy encouragement hop (e.g. when a word turns green). */
  reactPulse?: number;
  onTap?: () => void;
}

const SIZE_MAP = {
  sm: { box: "h-16 w-16", px: 64 },
  md: { box: "h-32 w-32", px: 128 },
  lg: { box: "h-48 w-48", px: 192 },
};

export function CharacterSprite({
  src,
  alt,
  archetype,
  rig,
  state = "idle",
  size = "lg",
  tiltX = 0,
  tiltY = 0,
  reactPulse = 0,
  onTap,
}: CharacterSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const meshRef = useRef<PuppetMesh | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  const archetypeRef = useRef(archetype);
  const rigRef = useRef(rig);
  const stateRef = useRef(state);
  const tapAtRef = useRef<number | null>(null);
  const reactAtRef = useRef<number | null>(null);
  const prevReactPulseRef = useRef(reactPulse);

  useEffect(() => {
    archetypeRef.current = archetype;
    rigRef.current = rig;
    stateRef.current = state;
    if (imgRef.current) {
      meshRef.current = buildPuppetMesh(imgRef.current, rig);
    }
  }, [archetype, rig, state]);

  useEffect(() => {
    if (reactPulse > prevReactPulseRef.current) {
      reactAtRef.current = performance.now();
    }
    prevReactPulseRef.current = reactPulse;
  }, [reactPulse]);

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

  const canvasReady = loadedSrc === src;
  const dim = SIZE_MAP[size];

  useEffect(() => {
    if (!canvasReady) return;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const logical = dim.px;
    canvas.width = Math.round(logical * dpr);
    canvas.height = Math.round(logical * dpr);

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    const startMs = performance.now();

    const frame = (now: number) => {
      const t = (now - startMs) / 1000;
      const tapElapsedSec =
        tapAtRef.current !== null ? (now - tapAtRef.current) / 1000 : null;
      const reactElapsedSec =
        reactAtRef.current !== null ? (now - reactAtRef.current) / 1000 : null;

      if (tapElapsedSec !== null && tapElapsedSec > 0.75) {
        tapAtRef.current = null;
      }
      if (reactElapsedSec !== null && reactElapsedSec > 0.6) {
        reactAtRef.current = null;
      }

      const pose = evaluatePuppetPose(
        t,
        archetypeRef.current,
        stateRef.current,
        rigRef.current,
        { tapElapsedSec, reactElapsedSec },
        reducedMotion,
      );

      const mesh = meshRef.current;
      if (mesh && imgRef.current) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderPuppetFrame(
          ctx,
          imgRef.current,
          mesh,
          pose,
          logical,
          logical,
          t,
          { drawSparkles: size !== "sm" || stateRef.current === "celebrate" || reactElapsedSec !== null },
        );
        ctx.restore();
      }

      if (shadowRef.current) {
        shadowRef.current.style.transform = `scaleX(${pose.shadowScaleX.toFixed(3)})`;
        shadowRef.current.style.opacity = pose.shadowOpacity.toFixed(3);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [canvasReady, dim.px, size]);

  const handleTap = () => {
    tapAtRef.current = performance.now();
    soundEngine.playTap();
    onTap?.();
  };

  return (
    <div
      className="relative inline-flex flex-col items-center select-none"
      style={{ perspective: 600 }}
    >
      <button
        type="button"
        onClick={handleTap}
        style={{
          transform:
            tiltX || tiltY
              ? `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`
              : undefined,
        }}
        className={`relative flex items-center justify-center ${dim.box} ${
          onTap ? "cursor-pointer" : "cursor-default"
        }`}
        aria-label={alt}
      >
        <canvas
          ref={canvasRef}
          aria-hidden={!canvasReady}
          className={`sticker-outline h-full w-full ${
            canvasReady ? "block" : "hidden"
          }`}
        />
        {!canvasReady && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={src}
            alt={alt}
            draggable={false}
            className="sticker-outline max-h-full max-w-full object-contain"
          />
        )}
      </button>

      {size !== "sm" && (
        <div
          ref={shadowRef}
          className="mt-1 h-3 w-24 rounded-full bg-zinc-900/20 blur-[2px]"
        />
      )}
    </div>
  );
}
