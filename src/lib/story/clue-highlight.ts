import { normalizeWord } from "@/lib/speech/evaluator";

/**
 * Finds exact consecutive token indices matching `clueHighlight` inside a
 * tokenized chapter text. Prevents multi-word clues like "benda yang tinggi"
 * from falsely highlighting unrelated occurrences of common words like "yang".
 */
export function getClueTokenIndices(
  normalizedTokens: string[],
  clueHighlight: string,
): Set<number> {
  const clueTokens = clueHighlight
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  const matched = new Set<number>();
  if (clueTokens.length === 0 || normalizedTokens.length === 0) return matched;

  // 1. Prefer exact contiguous phrase match (all occurrences)
  const len = clueTokens.length;
  for (let i = 0; i <= normalizedTokens.length - len; i++) {
    let ok = true;
    for (let j = 0; j < len; j++) {
      if (normalizedTokens[i + j] !== clueTokens[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      for (let j = 0; j < len; j++) matched.add(i + j);
    }
  }

  if (matched.size > 0) return matched;

  // 2. Fallback: match non-stopword clue tokens if punctuation/phrasing split them
  const stopWords = new Set(["yang", "di", "ke", "dari", "dan", "atau", "ini", "itu"]);
  const meaningful = new Set(
    clueTokens.filter((t) => t.length >= 3 && !stopWords.has(t)),
  );
  const targetSet = meaningful.size > 0 ? meaningful : new Set(clueTokens);
  normalizedTokens.forEach((tok, idx) => {
    if (targetSet.has(tok)) matched.add(idx);
  });
  return matched;
}

/**
 * Prevents mismatch feedback (which is spoken aloud by TTS) from spoiling
 * concrete example answers listed in `targetObjectName` (e.g. "(kursi, tangga, bangku)")
 * or saying "seperti ..." / "misalnya ..." before the child opens progressive hints.
 */
export function sanitizeMismatchFeedback(
  feedback: string,
  targetObjectName: string,
): string {
  const safeFallback =
    "Belum cocok, tapi kamu sudah berani mencoba! Ayo lihat petunjuk di bawah, ya.";
  const cleaned = feedback
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return safeFallback;

  const lower = cleaned.toLowerCase();

  // Catch phrasing that typically introduces concrete answer examples
  if (/\b(seperti|misalnya|misal|contohnya|contoh)\b/.test(lower)) {
    return safeFallback;
  }

  // Catch any concrete example noun from parentheticals in targetObjectName
  const parenMatch = targetObjectName.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const examples = parenMatch[1]
      .split(/[,/]|\batau\b/i)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 3);

    for (const ex of examples) {
      if (lower.includes(ex)) {
        return safeFallback;
      }
    }
  }

  return cleaned;
}
