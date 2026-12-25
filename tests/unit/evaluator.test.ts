import { describe, expect, it } from "vitest";
import {
  evaluateReading,
  evaluateSingleWord,
  normalizeWord,
} from "@/lib/speech/evaluator";

describe("speech evaluator", () => {
  it("normalizes Indonesian words and strips punctuation", () => {
    expect(normalizeWord("Halo,")).toBe("halo");
    expect(normalizeWord("  Jumbo!! ")).toBe("jumbo");
    expect(normalizeWord("sendok.")).toBe("sendok");
  });

  it("scores an exact read at 100% and marks passed", () => {
    const story = "Rafa membawa buku baru di meja belajar.";
    const res = evaluateReading(story, "Rafa membawa buku baru di meja belajar");
    expect(res.accuracy).toBe(100);
    expect(res.passed).toBe(true);
    expect(res.missedWords).toEqual([]);
  });

  it("tolerates minor child r/l slips and 1-char edits on longer words", () => {
    const story = "Kiko berlari mencari lampu terang.";
    const res = evaluateReading(story, "Kiko bellali mencali lampu telang");
    expect(res.accuracy).toBe(100);
    expect(res.passed).toBe(true);
  });

  it("collects missed words >= 3 chars for practice", () => {
    const story = "Bobo suka melihat bintang terang.";
    const res = evaluateReading(story, "Bobo suka");
    expect(res.accuracy).toBeLessThan(70);
    expect(res.missedWords.map((w) => w.normalized)).toEqual([
      "melihat",
      "bintang",
      "terang",
    ]);
  });

  it("evaluates single-word practice accurately", () => {
    expect(evaluateSingleWord("sendok", "itu sendok")).toBe(true);
    expect(evaluateSingleWord("lampu", "buku")).toBe(false);
  });
});
