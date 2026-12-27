import { describe, expect, it } from "vitest";
import { normalizeWord } from "@/lib/speech/evaluator";
import {
  getClueTokenIndices,
  sanitizeMismatchFeedback,
} from "@/lib/story/clue-highlight";

describe("getClueTokenIndices", () => {
  it("highlights exact multi-word clue phrases without matching unrelated stopwords", () => {
    const words =
      "Kiko kucing yang lucu ingin cari benda yang tinggi di kamar."
        .split(/\s+/)
        .map(normalizeWord);

    const indices = getClueTokenIndices(words, "benda yang tinggi");
    // "benda" (6), "yang" (7), "tinggi" (8) — NOT the earlier "yang" at index 2!
    expect(Array.from(indices).sort((a, b) => a - b)).toEqual([6, 7, 8]);
  });

  it("highlights single-word clues accurately", () => {
    const words = "Ayo bantu Gigo mencari lampu agar terang."
      .split(/\s+/)
      .map(normalizeWord);

    const indices = getClueTokenIndices(words, "lampu");
    expect(Array.from(indices)).toEqual([4]);
  });
});

describe("sanitizeMismatchFeedback", () => {
  it("blocks feedback that spoils concrete answer examples", () => {
    const target = "benda yang tinggi (kursi, tangga, bangku)";

    const spoiled1 = sanitizeMismatchFeedback(
      "Wah belum cocok! Coba cari benda yang tinggi seperti kursi, tangga, atau meja ya.",
      target,
    );
    expect(spoiled1).not.toMatch(/kursi|tangga|meja|seperti/i);

    const spoiled2 = sanitizeMismatchFeedback(
      "Itu belum tinggi, coba foto bangku di dekatmu!",
      target,
    );
    expect(spoiled2).not.toMatch(/bangku/i);
  });

  it("preserves warm non-spoiling encouragement", () => {
    const target = "benda yang tinggi (kursi, tangga, bangku)";
    const ok = sanitizeMismatchFeedback(
      "Wah, botol itu masih belum cukup tinggi. Ayo coba cari lagi, ya!",
      target,
    );
    expect(ok).toBe(
      "Wah, botol itu masih belum cukup tinggi. Ayo coba cari lagi, ya!",
    );
  });
});
