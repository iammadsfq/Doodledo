import { describe, expect, it } from "vitest";
import { computeCharacterMask } from "@/lib/media/image-processor";

describe("adaptive paper & desk background removal", () => {
  it("removes brown desk borders and shadowed paper while keeping the drawn character", () => {
    const w = 80;
    const h = 80;
    const data = new Uint8ClampedArray(w * h * 4);

    const setPixel = (x: number, y: number, r: number, g: number, b: number) => {
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Outer wooden desk border (10px)
        if (x < 10 || x >= w - 10 || y < 10 || y >= h - 10) {
          setPixel(x, y, 138, 92, 54);
          continue;
        }
        // Shadowed warm off-white paper sheet (luminance ~175..210)
        const shadow = Math.round((x / w) * 30);
        setPixel(x, y, 215 - shadow, 210 - shadow, 200 - shadow);
      }
    }

    // Draw a purple character blob in center (x: 28..52, y: 26..54)
    for (let y = 26; y <= 54; y++) {
      for (let x = 28; x <= 52; x++) {
        setPixel(x, y, 139, 92, 246);
      }
    }

    const res = computeCharacterMask(data, w, h);

    // Desk corner must be removed
    expect(res.mask[2 * w + 2]).toBe(0);
    // Paper margin must be removed
    expect(res.mask[14 * w + 14]).toBe(0);
    // Center of purple character must remain opaque
    expect(res.mask[40 * w + 40]).toBe(255);
    // Tight bounding box should closely match the character (28..52, 26..54)
    expect(res.minX).toBeGreaterThanOrEqual(26);
    expect(res.maxX).toBeLessThanOrEqual(54);
    expect(res.minY).toBeGreaterThanOrEqual(24);
    expect(res.maxY).toBeLessThanOrEqual(56);
  });
});
