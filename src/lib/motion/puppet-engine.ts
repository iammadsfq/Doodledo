import type {
  CharacterAnimState,
  CharacterRig,
  MotionArchetype,
  RigBone,
  RigCircle,
} from "@/types/doodledo";
import { GENERAL_RIG } from "@/lib/motion/rig";

export type RigPartKey =
  | "head"
  | "leftArm"
  | "rightArm"
  | "leftWing"
  | "rightWing"
  | "tail"
  | "leftLeg"
  | "rightLeg"
  | "leftWheel"
  | "rightWheel";

interface VertexBinding {
  u: number;
  v: number;
  part: RigPartKey | null;
  weight: number;
  pivotX: number;
  pivotY: number;
}

export interface PuppetMesh {
  grid: number;
  cols: number;
  rows: number;
  vertices: VertexBinding[];
  activeCells: Array<[number, number]>;
}

export interface PuppetImpulses {
  tapElapsedSec: number | null;
  reactElapsedSec: number | null;
}

export interface PuppetPose {
  xOffset: number; // fraction of box width
  yOffset: number; // fraction of box height (negative = up)
  scaleX: number;
  scaleY: number;
  bend: number; // horizontal soft curvature at top (fraction of box width)
  lean: number; // subtle global rotation around bottom pivot (radians)
  partAngles: Partial<Record<RigPartKey, number>>;
  shadowScaleX: number;
  shadowOpacity: number;
  sparkleIntensity: number; // 0..1
  curiousMarkAlpha: number; // 0..1
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function computeBoneInfluence(
  u: number,
  v: number,
  bone: RigBone,
): { weight: number; pivotX: number; pivotY: number } {
  const bx = bone.tipX - bone.pivotX;
  const by = bone.tipY - bone.pivotY;
  const lenSq = bx * bx + by * by;
  if (lenSq < 1e-5) {
    return { weight: 0, pivotX: bone.pivotX, pivotY: bone.pivotY };
  }
  const len = Math.sqrt(lenSq);
  const t = clamp(((u - bone.pivotX) * bx + (v - bone.pivotY) * by) / lenSq, 0, 1);
  const projX = bone.pivotX + bx * t;
  const projY = bone.pivotY + by * t;
  const dist = Math.hypot(u - projX, v - projY);

  const radius = Math.max(0.11, len * 0.54);
  const radial = smoothstep(radius, 0, dist);
  // Zero right at the torso seam so limb bends smoothly with no tearing
  const along = smoothstep(0.04, 0.36, t);
  return {
    weight: radial * along,
    pivotX: bone.pivotX,
    pivotY: bone.pivotY,
  };
}

function computeHeadInfluence(
  u: number,
  v: number,
  head: RigCircle,
): { weight: number; pivotX: number; pivotY: number } {
  const dist = Math.hypot(u - head.cx, v - head.cy);
  const weight = smoothstep(head.r * 1.32, head.r * 0.5, dist);
  const pivotX = head.cx;
  const pivotY = clamp(head.cy + head.r * 0.85, 0.1, 0.95);
  return { weight, pivotX, pivotY };
}

function computeWheelInfluence(
  u: number,
  v: number,
  wheel: RigCircle,
): { weight: number; pivotX: number; pivotY: number } {
  const dist = Math.hypot(u - wheel.cx, v - wheel.cy);
  const weight = smoothstep(wheel.r * 1.12, wheel.r * 0.72, dist);
  return { weight, pivotX: wheel.cx, pivotY: wheel.cy };
}

/**
 * Builds a lightweight 2D triangle mesh with smooth single-bone skinning weights
 * and culls empty transparent cells so per-frame Canvas 2D rendering stays <0.5ms.
 */
export function buildPuppetMesh(
  img: HTMLImageElement | null,
  rigInput?: CharacterRig,
  grid = 14,
): PuppetMesh {
  const rig = rigInput ?? GENERAL_RIG;
  const cols = grid + 1;
  const rows = grid + 1;

  const vertices: VertexBinding[] = [];
  for (let gy = 0; gy < rows; gy++) {
    const v = gy / grid;
    for (let gx = 0; gx < cols; gx++) {
      const u = gx / grid;
      let bestPart: RigPartKey | null = null;
      let bestWeight = 0;
      let bestPivotX = 0.5;
      let bestPivotY = 0.5;

      const consider = (
        part: RigPartKey,
        inf: { weight: number; pivotX: number; pivotY: number },
      ) => {
        if (inf.weight > bestWeight) {
          bestWeight = inf.weight;
          bestPart = part;
          bestPivotX = inf.pivotX;
          bestPivotY = inf.pivotY;
        }
      };

      if (rig.rigType !== "general") {
        if (rig.head) consider("head", computeHeadInfluence(u, v, rig.head));
        if (rig.leftArm)
          consider("leftArm", computeBoneInfluence(u, v, rig.leftArm));
        if (rig.rightArm)
          consider("rightArm", computeBoneInfluence(u, v, rig.rightArm));
        if (rig.leftWing)
          consider("leftWing", computeBoneInfluence(u, v, rig.leftWing));
        if (rig.rightWing)
          consider("rightWing", computeBoneInfluence(u, v, rig.rightWing));
        if (rig.tail) consider("tail", computeBoneInfluence(u, v, rig.tail));
        if (rig.leftLeg)
          consider("leftLeg", computeBoneInfluence(u, v, rig.leftLeg));
        if (rig.rightLeg)
          consider("rightLeg", computeBoneInfluence(u, v, rig.rightLeg));
        if (rig.leftWheel)
          consider("leftWheel", computeWheelInfluence(u, v, rig.leftWheel));
        if (rig.rightWheel)
          consider("rightWheel", computeWheelInfluence(u, v, rig.rightWheel));
      }

      vertices.push({
        u,
        v,
        part: bestWeight > 0.015 ? bestPart : null,
        weight: bestWeight > 0.015 ? bestWeight : 0,
        pivotX: bestPivotX,
        pivotY: bestPivotY,
      });
    }
  }

  // Cull completely transparent cells once on image load
  const activeCells: Array<[number, number]> = [];
  let culled = false;

  if (img && typeof document !== "undefined" && img.naturalWidth > 0) {
    try {
      const sampleRes = grid * 4;
      const probe = document.createElement("canvas");
      probe.width = sampleRes;
      probe.height = sampleRes;
      const pctx = probe.getContext("2d", { willReadFrequently: true });
      if (pctx) {
        pctx.drawImage(img, 0, 0, sampleRes, sampleRes);
        const data = pctx.getImageData(0, 0, sampleRes, sampleRes).data;
        for (let gy = 0; gy < grid; gy++) {
          for (let gx = 0; gx < grid; gx++) {
            let opaque = false;
            const y0 = gy * 4;
            const x0 = gx * 4;
            for (let py = y0; py < y0 + 4 && !opaque; py++) {
              for (let px = x0; px < x0 + 4; px++) {
                if (data[(py * sampleRes + px) * 4 + 3] > 10) {
                  opaque = true;
                  break;
                }
              }
            }
            if (opaque) activeCells.push([gx, gy]);
          }
        }
        culled = activeCells.length > 0;
      }
    } catch {
      // Cross-origin image without CORS header: fall back to drawing all cells
    }
  }

  if (!culled) {
    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        activeCells.push([gx, gy]);
      }
    }
  }

  return { grid, cols, rows, vertices, activeCells };
}

/**
 * Evaluates expressive body language (Pixar Luxo-Jr. principles: squash & stretch,
 * bottom-pivoted soft body bend, anticipation, reactive word-hit hops, touch squish)
 * combined with articulated auto-rig part rotations whenever a rig is available.
 */
export function evaluatePuppetPose(
  t: number,
  archetype: MotionArchetype,
  state: CharacterAnimState,
  rigInput?: CharacterRig,
  impulses?: PuppetImpulses,
  reducedMotion = false,
): PuppetPose {
  const rig = rigInput ?? GENERAL_RIG;
  const partAngles: Partial<Record<RigPartKey, number>> = {};

  if (reducedMotion) {
    return {
      xOffset: 0,
      yOffset: 0,
      scaleX: 1,
      scaleY: 1,
      bend: 0,
      lean: 0,
      partAngles,
      shadowScaleX: 1,
      shadowOpacity: 0.22,
      sparkleIntensity: state === "celebrate" ? 0.6 : 0,
      curiousMarkAlpha: 0,
    };
  }

  let xOffset = 0;
  let yOffset = 0;
  let scaleX = 1;
  let scaleY = 1;
  let bend = 0;
  let lean = 0;
  let sparkleIntensity = 0;
  let curiousMarkAlpha = 0;

  if (state === "celebrate") {
    // Full cartoon jump cycle: anticipation crouch -> stretch jump -> air wiggle -> squash land
    const cycle = (t * 0.92) % 1;
    if (cycle < 0.18) {
      const p = Math.sin((cycle / 0.18) * Math.PI * 0.5);
      scaleY = 1 - 0.15 * p;
      scaleX = 1 + 0.16 * p;
      yOffset = 0.02 * p;
    } else if (cycle < 0.68) {
      const p = (cycle - 0.18) / 0.5;
      const arc = Math.sin(p * Math.PI);
      yOffset = -0.17 * arc;
      scaleY = 1 + 0.13 * arc;
      scaleX = 1 - 0.11 * arc;
      bend = Math.sin(p * Math.PI * 2) * 0.08;
      lean = Math.sin(p * Math.PI * 2) * 0.11;
    } else if (cycle < 0.86) {
      const p = Math.sin(((cycle - 0.68) / 0.18) * Math.PI);
      scaleY = 1 - 0.13 * p;
      scaleX = 1 + 0.14 * p;
      yOffset = 0.015 * p;
    } else {
      const p = (cycle - 0.86) / 0.14;
      scaleY = 1 + 0.03 * Math.sin(p * Math.PI);
      scaleX = 1 - 0.03 * Math.sin(p * Math.PI);
    }
    sparkleIntensity = 0.85;

    // Articulated celebration gestures
    partAngles.leftArm = -0.58 + Math.sin(t * 11) * 0.32;
    partAngles.rightArm = 0.58 - Math.sin(t * 11) * 0.32;
    partAngles.leftLeg = Math.sin(t * 10) * 0.22;
    partAngles.rightLeg = -Math.sin(t * 10) * 0.22;
    partAngles.head = Math.sin(t * 8) * 0.16;
    partAngles.leftWing = Math.sin(t * 14) * 0.58;
    partAngles.rightWing = -Math.sin(t * 14) * 0.58;
    partAngles.tail = Math.sin(t * 14) * 0.55;
    partAngles.leftWheel = t * 5.5;
    partAngles.rightWheel = t * 5.5;
  } else if (state === "talking") {
    // Organic syllabic cadence modulated by phrasing envelope
    const phraseEnv = 0.55 + 0.45 * Math.sin(t * 2.6);
    const pulse = Math.sin(t * 12.5) * phraseEnv;
    yOffset = -0.025 * Math.max(0, pulse);
    scaleY = 1 + 0.055 * pulse;
    scaleX = 1 - 0.045 * pulse;
    bend = Math.sin(t * 4.2) * 0.045 * phraseEnv;
    lean = Math.sin(t * 3.1) * 0.04;

    partAngles.head = 0.06 + pulse * 0.13;
    partAngles.rightArm = 0.38 + Math.sin(t * 7.5) * 0.28;
    partAngles.leftArm = -0.12 - Math.sin(t * 4.2) * 0.1;
    partAngles.leftWing = Math.sin(t * 10) * 0.4;
    partAngles.rightWing = -Math.sin(t * 10) * 0.4;
    partAngles.tail = Math.sin(t * 9.5) * 0.36;
    partAngles.leftWheel = Math.sin(t * 6) * 0.25;
    partAngles.rightWheel = Math.sin(t * 6) * 0.25;
  } else if (state === "curious") {
    // Pixar Luxo-Jr. inquisitive tilt left -> peer -> tilt right
    const sway = Math.sin(t * 1.9);
    const tiltHold = Math.tanh(sway * 1.9);
    bend = tiltHold * 0.1;
    lean = tiltHold * 0.09;
    yOffset = -0.015 * Math.abs(tiltHold);
    scaleY = 1 + 0.03 * Math.sin(t * 3.8);
    scaleX = 1 - 0.025 * Math.sin(t * 3.8);
    curiousMarkAlpha = 0.55 + 0.45 * Math.sin(t * 3.2);

    partAngles.head = tiltHold * 0.26;
    partAngles.rightArm = 0.18 + Math.max(0, tiltHold) * 0.18;
    partAngles.leftArm = -0.08;
    partAngles.leftWing = Math.sin(t * 4.5) * 0.2;
    partAngles.rightWing = -Math.sin(t * 4.5) * 0.2;
    partAngles.tail = Math.sin(t * 3.5) * 0.22;
  } else if (state === "listening") {
    // Attentive forward lean + calm breathing while child reads aloud
    const breath = Math.sin(t * 2.8);
    bend = 0.055 + Math.sin(t * 1.6) * 0.02;
    lean = 0.035 + Math.sin(t * 1.6) * 0.018;
    scaleY = 1 + 0.025 * breath;
    scaleX = 1 - 0.02 * breath;
    yOffset = -0.01 * (breath * 0.5 + 0.5);

    partAngles.head = 0.12 + Math.sin(t * 2.2) * 0.06;
    partAngles.leftArm = -0.08 + breath * 0.05;
    partAngles.rightArm = 0.08 - breath * 0.05;
    partAngles.leftWing = Math.sin(t * 5.2) * 0.2;
    partAngles.rightWing = -Math.sin(t * 5.2) * 0.2;
    partAngles.tail = Math.sin(t * 6.5) * 0.28;
  } else {
    // Living idle per archetype + organic spontaneous micro-perk every ~4.2s
    const perkWindow = t % 4.2;
    const perk =
      perkWindow < 0.85 ? Math.sin((perkWindow / 0.85) * Math.PI) : 0;

    switch (archetype) {
      case "flyer": {
        yOffset = -0.06 - Math.sin(t * 2.4) * 0.055;
        xOffset = Math.sin(t * 1.2) * 0.025;
        bend = Math.cos(t * 1.2) * 0.045 + perk * 0.04;
        lean = Math.cos(t * 1.2) * 0.065;
        scaleY = 1 + Math.sin(t * 4.8) * 0.025;
        scaleX = 1 - Math.sin(t * 4.8) * 0.02;
        partAngles.leftWing = Math.sin(t * 7.5) * 0.34;
        partAngles.rightWing = -Math.sin(t * 7.5) * 0.34;
        partAngles.tail = Math.sin(t * 4.2) * 0.18;
        partAngles.head = perk * 0.14;
        break;
      }
      case "bouncy": {
        const hopPhase = (t * 0.85) % 1;
        if (hopPhase < 0.22) {
          const p = Math.sin((hopPhase / 0.22) * Math.PI * 0.5);
          scaleY = 1 - 0.09 * p;
          scaleX = 1 + 0.1 * p;
        } else if (hopPhase < 0.72) {
          const p = (hopPhase - 0.22) / 0.5;
          const arc = Math.sin(p * Math.PI);
          yOffset = -0.095 * arc;
          scaleY = 1 + 0.08 * arc;
          scaleX = 1 - 0.07 * arc;
          bend = Math.sin(p * Math.PI) * 0.035;
        } else {
          const p = Math.sin(((hopPhase - 0.72) / 0.28) * Math.PI);
          scaleY = 1 - 0.07 * p;
          scaleX = 1 + 0.08 * p;
        }
        lean = Math.sin(t * 1.7) * 0.04 + perk * 0.05;
        partAngles.leftArm = -0.14 - Math.max(0, -yOffset) * 2.4;
        partAngles.rightArm = 0.14 + Math.max(0, -yOffset) * 2.4;
        partAngles.tail = Math.sin(t * 6.2) * 0.26;
        partAngles.head = perk * 0.15;
        break;
      }
      case "walker": {
        const stride = Math.sin(t * 3.1);
        yOffset = -Math.abs(stride) * 0.035;
        bend = stride * 0.048 + perk * 0.035;
        lean = stride * 0.065;
        scaleY = 1 + Math.abs(stride) * 0.03 - 0.015;
        scaleX = 1 - Math.abs(stride) * 0.025 + 0.012;
        partAngles.leftArm = stride * 0.2;
        partAngles.rightArm = -stride * 0.2;
        partAngles.leftLeg = -stride * 0.18;
        partAngles.rightLeg = stride * 0.18;
        partAngles.tail = Math.sin(t * 5.2) * 0.22;
        partAngles.head = -stride * 0.08 + perk * 0.14;
        break;
      }
      case "roller": {
        const roll = Math.sin(t * 2.2);
        xOffset = roll * 0.05;
        yOffset = -Math.abs(Math.sin(t * 8.8)) * 0.014;
        lean = Math.cos(t * 2.2) * 0.055;
        bend = Math.cos(t * 2.2) * 0.035;
        scaleY = 1 + Math.sin(t * 8.8) * 0.018;
        scaleX = 1 - Math.sin(t * 8.8) * 0.014;
        partAngles.leftWheel = roll * 2.4;
        partAngles.rightWheel = roll * 2.4;
        break;
      }
      case "floater":
      default: {
        yOffset = -0.045 - Math.sin(t * 1.9) * 0.04;
        xOffset = Math.sin(t * 0.95) * 0.022;
        bend = Math.sin(t * 1.5) * 0.055 + perk * 0.045;
        lean = Math.sin(t * 1.1) * 0.045;
        scaleY = 1 + Math.sin(t * 2.4) * 0.035;
        scaleX = 1 - Math.sin(t * 2.4) * 0.028;
        partAngles.leftArm = -0.1 + Math.sin(t * 2.1) * 0.14;
        partAngles.rightArm = 0.1 - Math.sin(t * 2.1) * 0.14;
        partAngles.leftWing = Math.sin(t * 5.2) * 0.24;
        partAngles.rightWing = -Math.sin(t * 5.2) * 0.24;
        partAngles.tail = Math.sin(t * 3.2) * 0.22;
        partAngles.head = perk * 0.15;
        break;
      }
    }
  }

  // Real-time encouragement hop whenever a word turns green during Baca Nyaring
  if (
    impulses?.reactElapsedSec !== null &&
    impulses?.reactElapsedSec !== undefined &&
    impulses.reactElapsedSec >= 0 &&
    impulses.reactElapsedSec < 0.52
  ) {
    const p = impulses.reactElapsedSec / 0.52;
    const hop = Math.sin(p * Math.PI);
    yOffset -= 0.11 * hop;
    scaleY *= 1 + 0.1 * Math.sin(p * Math.PI * 1.5);
    scaleX *= 1 - 0.08 * Math.sin(p * Math.PI * 1.5);
    bend += Math.sin(p * Math.PI * 2) * 0.05;
    sparkleIntensity = Math.max(sparkleIntensity, 1 - p);
    partAngles.leftArm = (partAngles.leftArm ?? 0) - 0.42 * hop;
    partAngles.rightArm = (partAngles.rightArm ?? 0) + 0.42 * hop;
    partAngles.leftWing = (partAngles.leftWing ?? 0) + 0.35 * hop;
    partAngles.rightWing = (partAngles.rightWing ?? 0) - 0.35 * hop;
    partAngles.tail = (partAngles.tail ?? 0) + Math.sin(p * Math.PI * 4) * 0.38;
  }

  // Bouncy squishy rubber reaction when tapped/poked
  if (
    impulses?.tapElapsedSec !== null &&
    impulses?.tapElapsedSec !== undefined &&
    impulses.tapElapsedSec >= 0 &&
    impulses.tapElapsedSec < 0.7
  ) {
    const te = impulses.tapElapsedSec;
    const decay = Math.exp(-5.4 * te);
    const squish = Math.cos(te * 17) * decay;
    scaleY *= 1 - 0.22 * squish;
    scaleX *= 1 + 0.24 * squish;
    yOffset -= Math.max(0, Math.sin(Math.min(1, te / 0.45) * Math.PI)) * 0.09;
    bend += Math.sin(te * 15) * decay * 0.07;
    sparkleIntensity = Math.max(sparkleIntensity, clamp(1 - te / 0.65, 0, 1));
    // Friendly hello wave on tap
    partAngles.rightArm =
      (partAngles.rightArm ?? 0) + 0.55 * decay + Math.sin(te * 20) * decay * 0.35;
    partAngles.leftWing = (partAngles.leftWing ?? 0) + Math.sin(te * 22) * decay * 0.5;
    partAngles.rightWing = (partAngles.rightWing ?? 0) - Math.sin(te * 22) * decay * 0.5;
    partAngles.tail = (partAngles.tail ?? 0) + Math.sin(te * 24) * decay * 0.55;
  }

  // Zero out unused parts if rig is general
  if (rig.rigType === "general") {
    for (const k of Object.keys(partAngles) as RigPartKey[]) {
      delete partAngles[k];
    }
  }

  const lift = Math.max(0, -yOffset);
  const shadowScaleX = clamp(scaleX * (1 - lift * 1.45), 0.52, 1.24);
  const shadowOpacity = clamp(0.24 - lift * 0.6, 0.09, 0.28);

  return {
    xOffset,
    yOffset,
    scaleX,
    scaleY,
    bend,
    lean,
    partAngles,
    shadowScaleX,
    shadowOpacity,
    sparkleIntensity,
    curiousMarkAlpha,
  };
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number,
) {
  const du1 = sx1 - sx0;
  const dv1 = sy1 - sy0;
  const du2 = sx2 - sx0;
  const dv2 = sy2 - sy0;
  const denom = du1 * dv2 - du2 * dv1;
  if (Math.abs(denom) < 1e-4) return;

  const rx1 = dx1 - dx0;
  const ry1 = dy1 - dy0;
  const rx2 = dx2 - dx0;
  const ry2 = dy2 - dy0;

  const a = (rx1 * dv2 - rx2 * dv1) / denom;
  const c = (du1 * rx2 - du2 * rx1) / denom;
  const b = (ry1 * dv2 - ry2 * dv1) / denom;
  const d = (du1 * ry2 - du2 * ry1) / denom;
  const e = dx0 - a * sx0 - c * sy0;
  const f = dy0 - b * sx0 - d * sy0;

  // Expand clip triangle slightly from its centroid to eliminate anti-aliasing seams
  const cx = (dx0 + dx1 + dx2) / 3;
  const cy = (dy0 + dy1 + dy2) / 3;
  const pad = 0.72;
  const ex0 = dx0 + (dx0 - cx > 0 ? pad : -pad);
  const ey0 = dy0 + (dy0 - cy > 0 ? pad : -pad);
  const ex1 = dx1 + (dx1 - cx > 0 ? pad : -pad);
  const ey1 = dy1 + (dy1 - cy > 0 ? pad : -pad);
  const ex2 = dx2 + (dx2 - cx > 0 ? pad : -pad);
  const ey2 = dy2 + (dy2 - cy > 0 ? pad : -pad);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  rotation: number,
  alpha: number,
) {
  if (alpha <= 0.02 || outerR <= 1) return;
  const innerR = outerR * 0.38;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 4;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = "#ffc83d";
  ctx.strokeStyle = "#3a2316";
  ctx.lineWidth = Math.max(1.2, outerR * 0.22);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders one deformed frame of the character puppet + subtle storybook sparkles
 * onto `ctx` (in logical CSS pixel space of `width x height`).
 */
export function renderPuppetFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  mesh: PuppetMesh,
  pose: PuppetPose,
  width: number,
  height: number,
  t: number,
  options?: { drawSparkles?: boolean },
) {
  ctx.clearRect(0, 0, width, height);

  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  if (!natW || !natH) return;

  // Leave generous breathing room so waving limbs & jumps never clip at canvas edges
  const padX = width * 0.14;
  const padTop = height * 0.18;
  const padBottom = height * 0.1;
  const availW = width - padX * 2;
  const availH = height - padTop - padBottom;

  const imgAspect = natW / natH;
  let drawW = availW;
  let drawH = availW / imgAspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = availH * imgAspect;
  }

  const originX = (width - drawW) / 2;
  const originY = height - padBottom - drawH;
  const anchorX = originX + drawW * 0.5;
  const anchorY = originY + drawH;

  const cosLean = Math.cos(pose.lean);
  const sinLean = Math.sin(pose.lean);

  const count = mesh.vertices.length;
  const dxArr = new Float32Array(count);
  const dyArr = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const vb = mesh.vertices[i];
    let u = vb.u;
    let v = vb.v;

    // 1. Articulated local bone/part rotation (when auto-rigged)
    if (vb.part && vb.weight > 0) {
      const angle = (pose.partAngles[vb.part] ?? 0) * vb.weight;
      if (Math.abs(angle) > 1e-4) {
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        const rx = u - vb.pivotX;
        const ry = v - vb.pivotY;
        u = vb.pivotX + rx * ca - ry * sa;
        v = vb.pivotY + rx * sa + ry * ca;
      }
    }

    // 2. Soft Pixar elastic upper-body bend & bottom-anchored squash-and-stretch
    const h = clamp(1 - v, 0, 1);
    const bendFactor = Math.pow(h, 1.65);
    const localX = (u - 0.5) * drawW * pose.scaleX + pose.bend * drawW * bendFactor;
    const localY =
      (v - 1) * drawH * pose.scaleY + Math.abs(pose.bend) * drawH * 0.14 * bendFactor;

    // 3. Subtle bottom-pivoted global lean + offset
    const rotX = localX * cosLean - localY * sinLean;
    const rotY = localX * sinLean + localY * cosLean;

    dxArr[i] = anchorX + rotX + pose.xOffset * drawW;
    dyArr[i] = anchorY + rotY + pose.yOffset * drawH;
  }

  const stepU = natW / mesh.grid;
  const stepV = natH / mesh.grid;
  const cols = mesh.cols;

  for (let k = 0; k < mesh.activeCells.length; k++) {
    const [gx, gy] = mesh.activeCells[k];
    const i00 = gy * cols + gx;
    const i10 = i00 + 1;
    const i01 = i00 + cols;
    const i11 = i01 + 1;

    const sx0 = gx * stepU;
    const sy0 = gy * stepV;
    const sx1 = sx0 + stepU;
    const sy1 = sy0 + stepV;

    drawTexturedTriangle(
      ctx,
      img,
      sx0,
      sy0,
      sx1,
      sy0,
      sx0,
      sy1,
      dxArr[i00],
      dyArr[i00],
      dxArr[i10],
      dyArr[i10],
      dxArr[i01],
      dyArr[i01],
    );
    drawTexturedTriangle(
      ctx,
      img,
      sx1,
      sy0,
      sx1,
      sy1,
      sx0,
      sy1,
      dxArr[i10],
      dyArr[i10],
      dxArr[i11],
      dyArr[i11],
      dxArr[i01],
      dyArr[i01],
    );
  }

  // 4. Subtle storybook sparkle stars during celebrate / tap / word-hit reactions
  if (options?.drawSparkles !== false && pose.sparkleIntensity > 0.04 && width >= 64) {
    const spots = [
      { bx: 0.16, by: 0.24, phase: 0.0, size: 0.055 },
      { bx: 0.85, by: 0.2, phase: 1.4, size: 0.062 },
      { bx: 0.12, by: 0.56, phase: 2.6, size: 0.044 },
      { bx: 0.88, by: 0.52, phase: 3.9, size: 0.048 },
    ];
    for (const s of spots) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.2 + s.phase);
      const lift = Math.sin(t * 3.1 + s.phase) * height * 0.03;
      drawFourPointStar(
        ctx,
        width * s.bx,
        height * s.by - lift,
        Math.min(width, height) * s.size * (0.65 + 0.45 * pulse),
        t * 1.4 + s.phase,
        pose.sparkleIntensity * (0.45 + 0.55 * pulse),
      );
    }
  }
}
