import type { WordEvalResult } from "@/types/doodledo";

export const READING_PASS_THRESHOLD = 70;
export const MIN_WORDS_TO_CONTINUE = 3;

export function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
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

function childFriendlyMatch(expected: string, spoken: string): boolean {
  if (!expected || !spoken) return false;
  if (expected === spoken) return true;
  // Tolerate minor child speech slips (e.g. r/l swap or 1-char edit on words >= 4 chars)
  const rlExpected = expected.replace(/r/g, "l");
  const rlSpoken = spoken.replace(/r/g, "l");
  if (rlExpected === rlSpoken) return true;
  if (expected.length >= 4 && levenshtein(expected, spoken) <= 1) return true;
  if (expected.length >= 7 && levenshtein(expected, spoken) <= 2) return true;
  return false;
}

export function evaluateReading(
  storyText: string,
  transcript: string,
  threshold = READING_PASS_THRESHOLD,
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

  const usedSpokenIndices = new Set<number>();
  let cursor = 0;

  const wordResults: WordEvalResult[] = expectedTokens.map((rawWord) => {
    const normalized = normalizeWord(rawWord);
    if (!normalized) {
      return { word: rawWord, normalized: "", status: "correct" };
    }

    // Look ahead in a sliding window first, then fallback anywhere unused
    let matchedIdx = -1;
    const windowEnd = Math.min(spokenTokens.length, cursor + 6);
    for (let i = cursor; i < windowEnd; i++) {
      if (!usedSpokenIndices.has(i) && childFriendlyMatch(normalized, spokenTokens[i])) {
        matchedIdx = i;
        break;
      }
    }
    if (matchedIdx === -1) {
      for (let i = 0; i < spokenTokens.length; i++) {
        if (!usedSpokenIndices.has(i) && childFriendlyMatch(normalized, spokenTokens[i])) {
          matchedIdx = i;
          break;
        }
      }
    }

    if (matchedIdx !== -1) {
      usedSpokenIndices.add(matchedIdx);
      cursor = Math.max(cursor, matchedIdx + 1);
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
      missedMap.set(res.normalized, res.word.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, ""));
    }
  }

  const minWordsNeeded = Math.min(MIN_WORDS_TO_CONTINUE, Math.max(1, validCount));

  return {
    accuracy,
    passed: accuracy >= threshold || correctCount >= minWordsNeeded,
    wordResults,
    missedWords: Array.from(missedMap.entries()).map(([normalized, word]) => ({
      normalized,
      word,
    })),
  };
}

export function evaluateSingleWord(targetWord: string, transcript: string): boolean {
  const expected = normalizeWord(targetWord);
  const tokens = transcript
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);
  return tokens.some((token) => childFriendlyMatch(expected, token));
}
