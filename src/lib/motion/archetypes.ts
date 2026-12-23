import type { TargetAndTransition } from "framer-motion";
import type { CharacterAnimState, MotionArchetype } from "@/types/doodledo";

export const ARCHETYPE_LABELS: Record<MotionArchetype, string> = {
  flyer: "Flyer",
  bouncy: "Bouncy",
  walker: "Walker",
  roller: "Roller",
  floater: "Floater",
};

export function getCharacterMotion(
  archetype: MotionArchetype,
  state: CharacterAnimState,
): { sprite: TargetAndTransition; shadow: TargetAndTransition } {
  if (state === "celebrate") {
    return {
      sprite: {
        y: [0, -28, 0, -18, 0],
        rotate: [0, -8, 8, -4, 0],
        scale: [1, 1.08, 0.94, 1.05, 1],
        transition: { duration: 1.1, repeat: Infinity, ease: "easeInOut" },
      },
      shadow: {
        scaleX: [1, 0.65, 1.08, 0.78, 1],
        opacity: [0.24, 0.12, 0.28, 0.16, 0.24],
        transition: { duration: 1.1, repeat: Infinity, ease: "easeInOut" },
      },
    };
  }

  if (state === "talking") {
    return {
      sprite: {
        y: [0, -5, 0],
        scaleY: [1, 1.04, 0.97, 1],
        rotate: [-2, 2, -2],
        transition: { duration: 0.55, repeat: Infinity, ease: "easeInOut" },
      },
      shadow: {
        scaleX: [1, 0.95, 1],
        opacity: [0.22, 0.19, 0.22],
        transition: { duration: 0.55, repeat: Infinity, ease: "easeInOut" },
      },
    };
  }

  if (state === "curious") {
    return {
      sprite: {
        rotate: [0, 8, 6, 8, 0],
        y: [0, -3, 0],
        transition: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
      },
      shadow: {
        scaleX: [1, 0.96, 1],
        opacity: [0.22, 0.2, 0.22],
        transition: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
      },
    };
  }

  // Idle presets per MotionArchetype
  switch (archetype) {
    case "flyer":
      return {
        sprite: {
          y: [-6, -22, -6],
          rotate: [-4, 4, -4],
          transition: { duration: 2.8, repeat: Infinity, ease: "easeInOut" },
        },
        shadow: {
          scaleX: [0.85, 0.62, 0.85],
          opacity: [0.2, 0.11, 0.2],
          transition: { duration: 2.8, repeat: Infinity, ease: "easeInOut" },
        },
      };

    case "bouncy":
      return {
        sprite: {
          y: [0, -16, 0],
          scaleX: [1.05, 0.95, 1.05],
          scaleY: [0.94, 1.06, 0.94],
          transition: { duration: 1.4, repeat: Infinity, ease: "easeInOut" },
        },
        shadow: {
          scaleX: [1.06, 0.74, 1.06],
          opacity: [0.26, 0.14, 0.26],
          transition: { duration: 1.4, repeat: Infinity, ease: "easeInOut" },
        },
      };

    case "walker":
      return {
        sprite: {
          rotate: [-4, 4, -4],
          y: [0, -5, 0, -5, 0],
          transition: { duration: 1.8, repeat: Infinity, ease: "easeInOut" },
        },
        shadow: {
          scaleX: [1, 0.92, 1, 0.92, 1],
          opacity: [0.24, 0.19, 0.24, 0.19, 0.24],
          transition: { duration: 1.8, repeat: Infinity, ease: "easeInOut" },
        },
      };

    case "roller":
      return {
        sprite: {
          x: [-8, 8, -8],
          y: [0, -2, 0, -2, 0],
          transition: { duration: 2.4, repeat: Infinity, ease: "easeInOut" },
        },
        shadow: {
          x: [-8, 8, -8],
          opacity: [0.24, 0.24, 0.24],
          transition: { duration: 2.4, repeat: Infinity, ease: "easeInOut" },
        },
      };

    case "floater":
    default:
      return {
        sprite: {
          y: [-4, -14, -4],
          rotate: [-2, 2, -2],
          scale: [1, 1.03, 1],
          transition: { duration: 3.6, repeat: Infinity, ease: "easeInOut" },
        },
        shadow: {
          scaleX: [0.9, 0.78, 0.9],
          opacity: [0.18, 0.12, 0.18],
          transition: { duration: 3.6, repeat: Infinity, ease: "easeInOut" },
        },
      };
  }
}
