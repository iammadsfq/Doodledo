"use client";

import { motion } from "framer-motion";
import { getCharacterMotion } from "@/lib/motion/archetypes";
import type { CharacterAnimState, MotionArchetype } from "@/types/doodledo";

interface CharacterSpriteProps {
  src: string;
  alt: string;
  archetype: MotionArchetype;
  state?: CharacterAnimState;
  size?: "sm" | "md" | "lg";
  tiltX?: number;
  tiltY?: number;
  onTap?: () => void;
}

const SIZE_MAP = {
  sm: "h-14 w-14",
  md: "h-28 w-28",
  lg: "h-44 w-44",
};

export function CharacterSprite({
  src,
  alt,
  archetype,
  state = "idle",
  size = "lg",
  tiltX = 0,
  tiltY = 0,
  onTap,
}: CharacterSpriteProps) {
  const anim = getCharacterMotion(archetype, state);

  return (
    <div
      className="relative inline-flex flex-col items-center select-none"
      style={{ perspective: 600 }}
    >
      <motion.button
        type="button"
        onClick={onTap}
        animate={anim.sprite}
        whileTap={{ scale: 0.92 }}
        style={{
          rotateX: tiltX,
          rotateY: tiltY,
        }}
        className={`relative flex items-center justify-center ${SIZE_MAP[size]} ${
          onTap ? "cursor-pointer" : "cursor-default"
        }`}
        aria-label={alt}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="sticker-outline max-h-full max-w-full object-contain"
        />
      </motion.button>

      {size !== "sm" && (
        <motion.div
          animate={anim.shadow}
          className="mt-2 h-3 w-24 rounded-full bg-zinc-900/20 blur-[2px]"
        />
      )}
    </div>
  );
}
