import { describe, expect, it } from "vitest";
import { normalizeWord } from "@/lib/speech/evaluator";
import { getClueTokenIndices } from "@/lib/story/clue-highlight";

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
