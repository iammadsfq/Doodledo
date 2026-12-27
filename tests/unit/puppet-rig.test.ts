import { describe, expect, it } from "vitest";
import { GENERAL_RIG, sanitizeCharacterRig } from "@/lib/motion/rig";
import {
  buildPuppetMesh,
  evaluatePuppetPose,
} from "@/lib/motion/puppet-engine";

describe("character auto-rig sanitization and puppet motion", () => {
  it("validates a humanoid rig and normalizes 0..100 coordinates", () => {
    const rig = sanitizeCharacterRig({
      rigType: "humanoid",
      confidence: 88,
      head: { cx: 50, cy: 22, r: 16 },
      leftArm: { pivotX: 35, pivotY: 44, tipX: 14, tipY: 58 },
      rightArm: { pivotX: 65, pivotY: 44, tipX: 86, tipY: 58 },
    });

    expect(rig.rigType).toBe("humanoid");
    expect(rig.confidence).toBeCloseTo(0.88, 2);
    expect(rig.head?.cx).toBeCloseTo(0.5, 2);
    expect(rig.leftArm?.tipX).toBeCloseTo(0.14, 2);
    expect(rig.rightArm?.tipX).toBeCloseTo(0.86, 2);
  });

  it("falls back cleanly to general rig when confidence is low or required parts are missing", () => {
    expect(
      sanitizeCharacterRig({
        rigType: "humanoid",
        confidence: 0.4,
        leftArm: { pivotX: 0.35, pivotY: 0.4, tipX: 0.15, tipY: 0.55 },
      }),
    ).toEqual(GENERAL_RIG);

    expect(
      sanitizeCharacterRig({
        rigType: "winged",
        confidence: 0.9,
        // Missing wings -> must fall back to general
        head: { cx: 0.5, cy: 0.25, r: 0.15 },
      }),
    ).toEqual(GENERAL_RIG);

    expect(
      sanitizeCharacterRig({
        rigType: "humanoid",
        confidence: 0.9,
        // Degenerate zero-length bone -> dropped -> falls back to general
        leftArm: { pivotX: 0.5, pivotY: 0.5, tipX: 0.51, tipY: 0.51 },
      }),
    ).toEqual(GENERAL_RIG);
  });

  it("binds mesh vertices to detected limbs and drives articulated + elastic poses", () => {
    const wingedRig = sanitizeCharacterRig({
      rigType: "winged",
      confidence: 0.92,
      leftWing: { pivotX: 0.4, pivotY: 0.48, tipX: 0.12, tipY: 0.32 },
      rightWing: { pivotX: 0.6, pivotY: 0.48, tipX: 0.88, tipY: 0.32 },
    });

    const wingedMesh = buildPuppetMesh(null, wingedRig, 10);
    const leftWingBound = wingedMesh.vertices.filter(
      (v) => v.part === "leftWing" && v.weight > 0.2,
    );
    expect(leftWingBound.length).toBeGreaterThan(0);

    const generalMesh = buildPuppetMesh(null, GENERAL_RIG, 10);
    expect(generalMesh.vertices.every((v) => v.part === null)).toBe(true);

    // Winged rig produces active wing angles; general rig produces empty partAngles
    const wingedCelebrate = evaluatePuppetPose(0.35, "flyer", "celebrate", wingedRig);
    expect(Math.abs(wingedCelebrate.partAngles.leftWing ?? 0)).toBeGreaterThan(0.05);
    expect(wingedCelebrate.sparkleIntensity).toBeGreaterThan(0.5);

    const generalCelebrate = evaluatePuppetPose(0.35, "bouncy", "celebrate", GENERAL_RIG);
    expect(Object.keys(generalCelebrate.partAngles)).toHaveLength(0);
    expect(generalCelebrate.yOffset).toBeLessThan(0);

    // Listening word-hit impulse triggers upward hop + sparkle
    const listeningReact = evaluatePuppetPose(
      1.0,
      "floater",
      "listening",
      GENERAL_RIG,
      { tapElapsedSec: null, reactElapsedSec: 0.25 },
    );
    expect(listeningReact.yOffset).toBeLessThan(-0.08);
    expect(listeningReact.sparkleIntensity).toBeGreaterThan(0.3);

    // Tap impulse triggers rubbery squish
    const tapped = evaluatePuppetPose(1.0, "walker", "idle", GENERAL_RIG, {
      tapElapsedSec: 0.02,
      reactElapsedSec: null,
    });
    expect(tapped.scaleX).toBeGreaterThan(1.1);
    expect(tapped.scaleY).toBeLessThan(0.9);
  });
});
