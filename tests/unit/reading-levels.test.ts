import { describe, expect, it } from "vitest";
import {
  buildReadingLevelPrompt,
  getReadingLevelForAge,
  READING_LEVELS,
} from "@/lib/story/reading-levels";

describe("Kemendikbudristek reading levels", () => {
  it("maps child ages to Jenjang A, B1, and B2", () => {
    expect(getReadingLevelForAge(4).code).toBe("A");
    expect(getReadingLevelForAge(5).code).toBe("A");
    expect(getReadingLevelForAge(6).code).toBe("B1");
    expect(getReadingLevelForAge(7).code).toBe("B2");
    expect(getReadingLevelForAge(8).code).toBe("B2");
  });

  it("ensures every style example respects its own sentence word-count ceiling", () => {
    for (const spec of Object.values(READING_LEVELS)) {
      for (const sample of spec.styleExamples) {
        const sentences = sample
          .split(/[.!?]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        expect(sentences.length).toBeGreaterThanOrEqual(3);
        for (const sentence of sentences) {
          const words = sentence.split(/\s+/).filter(Boolean);
          expect(words.length).toBeLessThanOrEqual(spec.maxWordsPerSentence);
        }
      }
      const prompt = buildReadingLevelPrompt(spec);
      expect(prompt).toContain(spec.label);
      expect(prompt).toContain(`MAKSIMAL ${spec.maxWordsPerSentence} kata`);
    }
  });
});
