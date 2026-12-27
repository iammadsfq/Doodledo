import type {
  CharacterRig,
  RigBone,
  RigCircle,
  RigType,
} from "@/types/doodledo";

export const GENERAL_RIG: CharacterRig = {
  rigType: "general",
  confidence: 0,
};

const VALID_RIG_TYPES = new Set<RigType>([
  "humanoid",
  "winged",
  "quadruped",
  "wheeled",
  "general",
]);

function asUnitNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  // Support 0..100 or 0..1000 normalized outputs gracefully
  if (n > 1 && n <= 100) return n / 100;
  if (n > 100 && n <= 1000) return n / 1000;
  return n;
}

function sanitizeBone(raw: unknown): RigBone | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const pivotX = asUnitNumber(obj.pivotX);
  const pivotY = asUnitNumber(obj.pivotY);
  const tipX = asUnitNumber(obj.tipX);
  const tipY = asUnitNumber(obj.tipY);
  if (
    pivotX === null ||
    pivotY === null ||
    tipX === null ||
    tipY === null
  ) {
    return undefined;
  }
  if (
    pivotX < 0.02 ||
    pivotX > 0.98 ||
    pivotY < 0.02 ||
    pivotY > 0.98 ||
    tipX < 0.01 ||
    tipX > 0.99 ||
    tipY < 0.01 ||
    tipY > 0.99
  ) {
    return undefined;
  }
  const len = Math.hypot(tipX - pivotX, tipY - pivotY);
  if (len < 0.07 || len > 0.68) return undefined;

  return { pivotX, pivotY, tipX, tipY };
}

function sanitizeCircle(raw: unknown): RigCircle | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const cx = asUnitNumber(obj.cx);
  const cy = asUnitNumber(obj.cy);
  const r = asUnitNumber(obj.r);
  if (cx === null || cy === null || r === null) return undefined;
  if (cx < 0.06 || cx > 0.94 || cy < 0.06 || cy > 0.94) return undefined;
  if (r < 0.04 || r > 0.34) return undefined;
  return { cx, cy, r };
}

/**
 * Validates and clamps an auto-detected CharacterRig from Gemini Vision.
 * If confidence is too low or no valid anatomical parts exist for the detected
 * rig type, cleanly falls back to `{ rigType: "general", confidence: 0 }`.
 */
export function sanitizeCharacterRig(raw: unknown): CharacterRig {
  if (!raw || typeof raw !== "object") return GENERAL_RIG;
  const obj = raw as Record<string, unknown>;

  const rawType =
    typeof obj.rigType === "string"
      ? (obj.rigType.trim().toLowerCase() as RigType)
      : "general";
  const rigType: RigType = VALID_RIG_TYPES.has(rawType) ? rawType : "general";

  const rawConf = asUnitNumber(obj.confidence);
  const confidence =
    rawConf === null ? 0 : Math.max(0, Math.min(1, rawConf));

  if (rigType === "general" || confidence < 0.55) {
    return GENERAL_RIG;
  }

  const head = sanitizeCircle(obj.head);
  const leftArm = sanitizeBone(obj.leftArm);
  const rightArm = sanitizeBone(obj.rightArm);
  const leftWing = sanitizeBone(obj.leftWing);
  const rightWing = sanitizeBone(obj.rightWing);
  const tail = sanitizeBone(obj.tail);
  const leftLeg = sanitizeBone(obj.leftLeg);
  const rightLeg = sanitizeBone(obj.rightLeg);
  const leftWheel = sanitizeCircle(obj.leftWheel);
  const rightWheel = sanitizeCircle(obj.rightWheel);

  if (rigType === "humanoid") {
    const hasParts = Boolean(head || leftArm || rightArm || leftLeg || rightLeg);
    if (!hasParts) return GENERAL_RIG;
    return {
      rigType,
      confidence,
      ...(head ? { head } : {}),
      ...(leftArm ? { leftArm } : {}),
      ...(rightArm ? { rightArm } : {}),
      ...(leftLeg ? { leftLeg } : {}),
      ...(rightLeg ? { rightLeg } : {}),
    };
  }

  if (rigType === "winged") {
    const hasWings = Boolean(leftWing || rightWing);
    if (!hasWings) return GENERAL_RIG;
    return {
      rigType,
      confidence,
      ...(head ? { head } : {}),
      ...(leftWing ? { leftWing } : {}),
      ...(rightWing ? { rightWing } : {}),
      ...(tail ? { tail } : {}),
    };
  }

  if (rigType === "quadruped") {
    const hasParts = Boolean(head || tail || leftLeg || rightLeg);
    if (!hasParts) return GENERAL_RIG;
    return {
      rigType,
      confidence,
      ...(head ? { head } : {}),
      ...(tail ? { tail } : {}),
      ...(leftLeg ? { leftLeg } : {}),
      ...(rightLeg ? { rightLeg } : {}),
    };
  }

  if (rigType === "wheeled") {
    const hasWheels = Boolean(leftWheel || rightWheel);
    if (!hasWheels) return GENERAL_RIG;
    return {
      rigType,
      confidence,
      ...(leftWheel ? { leftWheel } : {}),
      ...(rightWheel ? { rightWheel } : {}),
    };
  }

  return GENERAL_RIG;
}
