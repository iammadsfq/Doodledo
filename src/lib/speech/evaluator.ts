import type { WordEvalResult } from "@/types/doodledo";

export const READING_PASS_THRESHOLD = 70;

export function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Maps Indonesian text to an acoustic/phonetic skeleton inspired by
 * intelligibility-based pronunciation scoring (tolerating common 5–7 yr old
 * articulation shifts like r/l, v/f, sy/s, z/s, kh/k, and repeated vowels).
 */
export function toIndonesianPhonetic(word: string): string {
  const norm = normalizeWord(word);
  if (!norm) return "";

  return norm
    .replace(/sy|sh/g, "s")
    .replace(/kh/g, "k")
    .replace(/ch/g, "c")
    .replace(/ny/g, "n")
    .replace(/ng/g, "n")
    .replace(/v/g, "f")
    .replace(/z/g, "s")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/r/g, "l")
    .replace(/y/g, "i")
    .replace(/w/g, "u")
    .replace(/(.)\1+/g, "$1");
}

function consonantSkeleton(word: string): string {
  return toIndonesianPhonetic(word).replace(/[aeiou]/g, "");
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[a.length][b.length];
}

export function childFriendlyMatch(
  expected: string,
  spoken: string,
  isCustomName = false,
): boolean {
  if (!expected || !spoken) return false;
  if (expected === spoken) return true;

  const phExp = toIndonesianPhonetic(expected);
  const phSpk = toIndonesianPhonetic(spoken);
  if (phExp && phExp === phSpk) return true;

  // Soft final consonant drop common in early Indonesian readers (e.g. "sendok" -> "sendo", "rumah" -> "ruma")
  if (
    expected.length >= 4 &&
    /[kht]$/.test(expected) &&
    expected.slice(0, -1) === spoken
  ) {
    return true;
  }

  // Phonetic edit distance thresholds scaled by word length
  const phDist = levenshtein(phExp, phSpk);
  if (phExp.length >= 4 && phDist <= 1) return true;
  if (phExp.length >= 7 && phDist <= 2) return true;

  // Extra intelligibility tolerance for custom child-invented character names
  // (e.g. ASR hearing "Jumbo" as "jambu" or "rambo", or "Gigo" as "gigi"/"digo")
  if (isCustomName && expected.length >= 4) {
    if (phDist <= 2) return true;
    const cExp = consonantSkeleton(expected);
    const cSpk = consonantSkeleton(spoken);
    if (cExp.length >= 2 && cExp === cSpk) return true;
  }

  return false;
}

export interface EvaluateReadingOptions {
  characterName?: string;
}

export function evaluateReading(
  storyText: string,
  transcript: string,
  threshold = READING_PASS_THRESHOLD,
  options?: EvaluateReadingOptions,
): {
  accuracy: number;
  passed: boolean;
  wordResults: WordEvalResult[];
  missedWords: Array<{ word: string; normalized: string }>;
} {
  const expectedTokens = storyText
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const spokenTokens = transcript
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  const customNameSet = new Set(
    (options?.characterName ?? "")
      .trim()
      .split(/\s+/)
      .map(normalizeWord)
      .filter((w) => w.length >= 3),
  );

  const usedSpokenIndices = new Set<number>();
  let cursor = 0;

  const tryMatchAt = (
    expectedNorm: string,
    isCustomName: boolean,
    idx: number,
  ): number[] | null => {
    if (usedSpokenIndices.has(idx)) return null;
    if (childFriendlyMatch(expectedNorm, spokenTokens[idx], isCustomName)) {
      return [idx];
    }
    // Check adjacent merged spoken pair (e.g. ASR split "bermain" into "ber main")
    if (
      idx + 1 < spokenTokens.length &&
      !usedSpokenIndices.has(idx + 1) &&
      childFriendlyMatch(
        expectedNorm,
        spokenTokens[idx] + spokenTokens[idx + 1],
        isCustomName,
      )
    ) {
      return [idx, idx + 1];
    }
    return null;
  };

  const wordResults: WordEvalResult[] = expectedTokens.map((rawWord) => {
    const normalized = normalizeWord(rawWord);
    if (!normalized) {
      return { word: rawWord, normalized: "", status: "correct" };
    }

    const isCustomName = customNameSet.has(normalized);
    let matchedIndices: number[] | null = null;

    // 1. Search within a local forward sliding window first (respects reading order)
    const windowEnd = Math.min(spokenTokens.length, cursor + 6);
    for (let i = cursor; i < windowEnd; i++) {
      matchedIndices = tryMatchAt(normalized, isCustomName, i);
      if (matchedIndices) break;
    }

    // 2. Fallback: search anywhere unused (handles child self-corrections & re-reads)
    if (!matchedIndices) {
      for (let i = 0; i < spokenTokens.length; i++) {
        matchedIndices = tryMatchAt(normalized, isCustomName, i);
        if (matchedIndices) break;
      }
    }

    // 3. Fallback: check if ASR merged this word into a single spoken token (e.g. "inijumbo")
    if (!matchedIndices && normalized.length >= 3) {
      for (let i = 0; i < spokenTokens.length; i++) {
        if (
          spokenTokens[i].length > normalized.length + 1 &&
          spokenTokens[i].includes(normalized)
        ) {
          matchedIndices = [i];
          break;
        }
      }
    }

    if (matchedIndices) {
      for (const idx of matchedIndices) usedSpokenIndices.add(idx);
      cursor = Math.max(cursor, matchedIndices[matchedIndices.length - 1] + 1);
      return { word: rawWord, normalized, status: "correct" };
    }
    return { word: rawWord, normalized, status: "missed" };
  });

  const validCount = wordResults.filter((w) => w.normalized.length > 0).length;
  const correctCount = wordResults.filter(
    (w) => w.normalized.length > 0 && w.status === "correct",
  ).length;
  const accuracy = validCount ? Math.round((correctCount / validCount) * 100) : 0;

  const missedMap = new Map<string, string>();
  for (const res of wordResults) {
    if (res.status === "missed" && res.normalized.length >= 3) {
      missedMap.set(
        res.normalized,
        res.word.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, ""),
      );
    }
  }

  return {
    accuracy,
    passed: accuracy >= threshold,
    wordResults,
    missedWords: Array.from(missedMap.entries()).map(([normalized, word]) => ({
      normalized,
      word,
    })),
  };
}

export type LiveWordStatus = "correct" | "skipped" | "pending";

export interface LiveWordEvalResult {
  word: string;
  normalized: string;
  status: LiveWordStatus;
}

/**
 * Order-aware realtime alignment while the child is actively speaking:
 * - Words matched in order turn "correct" (green) immediately.
 * - Words before the farthest matched word that have not been spoken turn "skipped" (gray).
 * - Words after the current reading frontier stay "pending".
 * - If the child backtracks to pronounce a previously skipped word, it upgrades to "correct".
 */
export function evaluateLiveReading(
  storyText: string,
  liveTranscript: string,
  options?: EvaluateReadingOptions,
): LiveWordEvalResult[] {
  const expectedTokens = storyText
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const spokenTokens = liveTranscript
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  if (spokenTokens.length === 0) {
    return expectedTokens.map((word) => ({
      word,
      normalized: normalizeWord(word),
      status: "pending",
    }));
  }

  const customNameSet = new Set(
    (options?.characterName ?? "")
      .trim()
      .split(/\s+/)
      .map(normalizeWord)
      .filter((w) => w.length >= 3),
  );

  const matchedExpected = new Array<boolean>(expectedTokens.length).fill(false);
  const usedSpoken = new Set<number>();
  let expectedCursor = 0;

  for (let s = 0; s < spokenTokens.length; s++) {
    if (usedSpoken.has(s)) continue;
    const spk = spokenTokens[s];
    const spkPair =
      s + 1 < spokenTokens.length && !usedSpoken.has(s + 1)
        ? spk + spokenTokens[s + 1]
        : "";

    let foundExp = -1;
    let consumedTwo = false;

    // 1. Prefer forward order within a lookahead window (handles skipped words cleanly)
    const forwardEnd = Math.min(expectedTokens.length, expectedCursor + 6);
    for (let e = expectedCursor; e < forwardEnd; e++) {
      if (matchedExpected[e]) continue;
      const expNorm = normalizeWord(expectedTokens[e]);
      if (!expNorm) continue;
      const isName = customNameSet.has(expNorm);
      if (childFriendlyMatch(expNorm, spk, isName)) {
        foundExp = e;
        break;
      }
      if (spkPair && childFriendlyMatch(expNorm, spkPair, isName)) {
        foundExp = e;
        consumedTwo = true;
        break;
      }
    }

    // 2. Allow backtracking to rescue a previously skipped word
    if (foundExp === -1) {
      for (let e = 0; e < expectedCursor; e++) {
        if (matchedExpected[e]) continue;
        const expNorm = normalizeWord(expectedTokens[e]);
        if (!expNorm) continue;
        const isName = customNameSet.has(expNorm);
        if (childFriendlyMatch(expNorm, spk, isName)) {
          foundExp = e;
          break;
        }
        if (spkPair && childFriendlyMatch(expNorm, spkPair, isName)) {
          foundExp = e;
          consumedTwo = true;
          break;
        }
      }
    }

    // 3. Handle ASR merging adjacent words into one spoken token (e.g. "inijumbo")
    if (foundExp === -1 && spk.length >= 5) {
      for (let e = expectedCursor; e < forwardEnd; e++) {
        if (matchedExpected[e]) continue;
        const expNorm = normalizeWord(expectedTokens[e]);
        if (expNorm.length >= 3 && spk.includes(expNorm)) {
          matchedExpected[e] = true;
          expectedCursor = Math.max(expectedCursor, e + 1);
        }
      }
      usedSpoken.add(s);
      continue;
    }

    if (foundExp !== -1) {
      matchedExpected[foundExp] = true;
      usedSpoken.add(s);
      if (consumedTwo) usedSpoken.add(s + 1);
      expectedCursor = Math.max(expectedCursor, foundExp + 1);
    }
  }

  let farthestMatched = -1;
  for (let i = expectedTokens.length - 1; i >= 0; i--) {
    if (matchedExpected[i]) {
      farthestMatched = i;
      break;
    }
  }

  return expectedTokens.map((word, idx) => {
    const normalized = normalizeWord(word);
    if (!normalized) {
      return { word, normalized: "", status: "correct" };
    }
    if (matchedExpected[idx]) {
      return { word, normalized, status: "correct" };
    }
    if (idx < farthestMatched) {
      return { word, normalized, status: "skipped" };
    }
    return { word, normalized, status: "pending" };
  });
}

export function evaluateSingleWord(
  targetWord: string,
  transcript: string,
  isCustomName = false,
): boolean {
  const expected = normalizeWord(targetWord);
  const tokens = transcript
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  for (let i = 0; i < tokens.length; i++) {
    if (childFriendlyMatch(expected, tokens[i], isCustomName)) return true;
    if (
      i + 1 < tokens.length &&
      childFriendlyMatch(expected, tokens[i] + tokens[i + 1], isCustomName)
    ) {
      return true;
    }
  }
  return false;
}
