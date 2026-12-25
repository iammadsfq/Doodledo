"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { getCharacterMotion } from "@/lib/motion/archetypes";
import type { CharacterAnimState, MotionArchetype } from "@/types/doodledo";

interface Character3DViewerProps {
  src: string;
  alt: string;
  archetype: MotionArchetype;
  state?: CharacterAnimState;
  onTap?: () => void;
}

const DEPTH_LAYERS = [
  -10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10,
];

export function Character3DViewer({
  src,
  alt,
  archetype,
  state = "idle",
  onTap,
}: Character3DViewerProps) {
  const [rotY, setRotY] = useState(-16);
  const [rotX, setRotX] = useState(6);
  const [hasSpun, setHasSpun] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const draggingRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const movedDistRef = useRef(0);

  // Gentle auto-orbit showcase until the child grabs & spins it
  useEffect(() => {
    if (hasSpun) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setRotY(Math.sin(t * 1.15) * 26);
      setRotX(5 + Math.cos(t * 0.9) * 5);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [hasSpun]);

  const anim = getCharacterMotion(archetype, state);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    setIsDragging(true);
    movedDistRef.current = 0;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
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

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    const wasTap = movedDistRef.current < 10;
    pointerDownPosRef.current = null;
    lastPosRef.current = null;

    if (wasTap) {
      setHasSpun(true);
      setRotY((prev) => prev + 360);
      onTap?.();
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
            setHasSpun(true);
            setRotY((prev) => prev + 360);
            onTap?.();
          }
        }}
        style={{ perspective: "920px" }}
        className="relative flex h-[250px] w-[250px] touch-none select-none cursor-grab items-center justify-center active:cursor-grabbing"
      >
        <motion.div
          animate={anim.sprite}
          className="relative h-[220px] w-[220px]"
          style={{ transformStyle: "preserve-3d" }}
        >
          <div
            className="relative h-full w-full"
            style={{
              transformStyle: "preserve-3d",
              transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
              transition: isDragging
                ? "none"
                : "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            {/* Extruded 3D thickness layers */}
            {DEPTH_LAYERS.map((z) => (
              <div
                key={z}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                style={{
                  transform: `translateZ(${z}px)`,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-contain"
                  style={{
                    filter: "brightness(0.76) contrast(1.08)",
                  }}
                />
              </div>
            ))}

            {/* Front Face */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{
                transform: "translateZ(12px)",
                backfaceVisibility: "hidden",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={alt}
                draggable={false}
                className="h-full w-full object-contain drop-shadow-[0_12px_16px_rgba(58,35,22,0.28)]"
              />
            </div>

            {/* Mirrored Back Face */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{
                transform: "translateZ(-12px) rotateY(180deg)",
                backfaceVisibility: "hidden",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt=""
                draggable={false}
                className="h-full w-full -scale-x-100 object-contain"
                style={{ filter: "brightness(0.92)" }}
              />
            </div>
          </div>
        </motion.div>
      </div>

      {!hasSpun && (
        <span className="mt-1 rounded-full border-2 border-[#3a2316] bg-[#fff7e3]/90 px-3 py-0.5 font-kid text-xs font-bold text-[#3a2316]">
          Geser untuk putar 3D
        </span>
      )}
    </div>
  );
}
