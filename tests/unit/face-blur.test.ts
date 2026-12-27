import { describe, expect, it } from "vitest";
import {
  expandFaceBox,
  isLikelyHumanFaceRegion,
  pixelateEllipseInImageData,
} from "@/lib/media/face-blur";

describe("on-device face blur utilities", () => {
  it("expands face bounding box to cover forehead and chin while clamping to canvas bounds", () => {
    const expanded = expandFaceBox(
      { originX: 100, originY: 100, width: 100, height: 100 },
      500,
      500,
    );
    expect(expanded.originX).toBe(76);
    expect(expanded.originY).toBe(68);
    expect(expanded.width).toBe(148);
    expect(expanded.height).toBe(152);

    // Edge clamping near (0,0) and (width,height)
    const clamped = expandFaceBox(
      { originX: 5, originY: 5, width: 100, height: 100 },
      110,
      110,
    );
    expect(clamped.originX).toBe(0);
    expect(clamped.originY).toBe(0);
    expect(clamped.width).toBe(110);
    expect(clamped.height).toBe(110);
  });

  it("pixelates pixels inside the face ellipse while leaving outside background pixels untouched", () => {
    const w = 64;
    const h = 64;
    const data = new Uint8ClampedArray(w * h * 4);

    // High-contrast checkerboard pattern across the entire image
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const val = (x + y) % 2 === 0 ? 240 : 20;
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
        data[i + 3] = 255;
      }
    }

    pixelateEllipseInImageData(
      data,
      w,
      h,
      { originX: 16, originY: 16, width: 32, height: 32 },
      8,
    );

    // Corner outside ellipse must remain untouched (exact 240 / 20 checkerboard)
    expect(data[0]).toBe(240);
    expect(data[4]).toBe(20);

    // Center inside ellipse must be averaged/blurred (~130, no longer sharp 240/20)
    const centerIdx = (32 * w + 32) * 4;
    const neighborIdx = (32 * w + 33) * 4;
    expect(data[centerIdx]).toBeGreaterThan(100);
    expect(data[centerIdx]).toBeLessThan(160);
    expect(data[centerIdx]).toBe(data[neighborIdx]);
  });

  it("rejects bright white ceiling lamps while accepting human skin-tone regions", () => {
    const w = 64;
    const h = 64;
    const lampData = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < lampData.length; i += 4) {
      lampData[i] = 248;
      lampData[i + 1] = 248;
      lampData[i + 2] = 245;
      lampData[i + 3] = 255;
    }
    expect(
      isLikelyHumanFaceRegion(lampData, w, h, {
        originX: 16,
        originY: 16,
        width: 32,
        height: 32,
      }),
    ).toBe(false);

    const skinData = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < skinData.length; i += 4) {
      skinData[i] = 210;
      skinData[i + 1] = 158;
      skinData[i + 2] = 126;
      skinData[i + 3] = 255;
    }
    expect(
      isLikelyHumanFaceRegion(skinData, w, h, {
        originX: 16,
        originY: 16,
        width: 32,
        height: 32,
      }),
    ).toBe(true);
  });
});
