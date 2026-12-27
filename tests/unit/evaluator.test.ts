import { describe, expect, it } from "vitest";
import {
  evaluateLiveReading,
  evaluateReading,
  evaluateSingleWord,
  normalizeWord,
  toIndonesianPhonetic,
} from "@/lib/speech/evaluator";

describe("speech evaluator (Duolingo intelligibility-inspired)", () => {
  it("normalizes Indonesian words and strips punctuation", () => {
    expect(normalizeWord("Halo,")).toBe("halo");
    expect(normalizeWord("  Jumbo!! ")).toBe("jumbo");
    expect(normalizeWord("sendok.")).toBe("sendok");
  });

  it("maps Indonesian confusable phonemes to canonical phonetic skeletons", () => {
    expect(toIndonesianPhonetic("syarat")).toBe(toIndonesianPhonetic("sarat"));
    expect(toIndonesianPhonetic("lari")).toBe(toIndonesianPhonetic("lali"));
    expect(toIndonesianPhonetic("foto")).toBe(toIndonesianPhonetic("voto"));
  });

  it("scores an exact read at 100% and marks passed", () => {
    const story = "Rafa membawa buku baru di meja belajar.";
    const res = evaluateReading(story, "Rafa membawa buku baru di meja belajar");
    expect(res.accuracy).toBe(100);
    expect(res.passed).toBe(true);
    expect(res.missedWords).toEqual([]);
  });

  it("rescues custom character names misheard by ASR (e.g. 'Ini Jumbo' -> 'ini jambu')", () => {
    const story = "Ini Jumbo yang suka mencari buku.";
    const res = evaluateReading(story, "ini jambu yang suka mencari buku", 70, {
      characterName: "Jumbo",
    });
    expect(res.accuracy).toBe(100);
    expect(res.passed).toBe(true);
    expect(res.missedWords).toEqual([]);
  });

  it("tolerates minor child r/l slips, final consonant softening, and ASR split tokens", () => {
    const story = "Kiko bermain mencari sendok di rumah.";
    const res = evaluateReading(story, "Kiko ber main mencali sendo di ruma");
    expect(res.accuracy).toBe(100);
    expect(res.passed).toBe(true);
  });

  it("does not pass when child only reads 3 words of a longer chapter", () => {
    const story =
      "Jumbo si naga kecil datang membawa peta rahasia yang terlipat di balik buku cerita.";
    const res = evaluateReading(story, "Jumbo si naga", 70, {
      characterName: "Jumbo",
    });
    expect(res.accuracy).toBeLessThan(30);
    expect(res.passed).toBe(false);
    expect(res.missedWords.length).toBeGreaterThan(5);
  });

  it("evaluates single-word practice accurately including split tokens", () => {
    expect(evaluateSingleWord("sendok", "itu sendo")).toBe(true);
    expect(evaluateSingleWord("bermain", "ber main")).toBe(true);
    expect(evaluateSingleWord("lampu", "buku")).toBe(false);
  });

  it("highlights spoken words live in order, marks skipped earlier words gray, and allows backtracking", () => {
    const story = "Malam ini Gigo mencari lampu terang.";

    // Child reads "Malam" then skips "ini" and reads "Gigo"
    const liveSkipped = evaluateLiveReading(story, "malam gigo", {
      characterName: "Gigo",
    });
    expect(liveSkipped.map((w) => w.status)).toEqual([
      "correct",
      "skipped",
      "correct",
      "pending",
      "pending",
      "pending",
    ]);

    // Child goes back and says "ini" -> previously skipped word upgrades to green
    const liveRescued = evaluateLiveReading(story, "malam gigo ini mencari", {
      characterName: "Gigo",
    });
    expect(liveRescued.map((w) => w.status)).toEqual([
      "correct",
      "correct",
      "correct",
      "correct",
      "pending",
      "pending",
    ]);
  });
});
