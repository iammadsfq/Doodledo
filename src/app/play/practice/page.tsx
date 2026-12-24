"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PlayHeader } from "@/components/play/PlayHeader";
import { SpeechStatusBar } from "@/components/play/SpeechStatusBar";
import { useSpeechRecognition } from "@/components/play/useSpeechRecognition";
import { speakIndonesian } from "@/lib/speech/tts";
import { evaluateSingleWord } from "@/lib/speech/evaluator";
import type { PracticeWord } from "@/types/doodledo";

/**
 * Simple Indonesian syllable splitter for visual reading support (e.g. "mengapung" -> "me-nga-pung").
 */
function formatSyllables(word: string): string {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length <= 3) return clean;
  // Preserve Indonesian digraphs ng, ny, sy, kh as single consonant units
  const tokenized = clean
    .replace(/ng/g, "1")
    .replace(/ny/g, "2")
    .replace(/sy/g, "3")
    .replace(/kh/g, "4");
  const vowels = new Set(["a", "i", "u", "e", "o"]);
  const parts: string[] = [];
  let buf = "";

  for (let i = 0; i < tokenized.length; i++) {
    const ch = tokenized[i];
    buf += ch;
    if (vowels.has(ch)) {
      const next1 = tokenized[i + 1];
      const next2 = tokenized[i + 2];
      if (!next1) {
        parts.push(buf);
        buf = "";
      } else if (vowels.has(next1)) {
        parts.push(buf);
        buf = "";
      } else if (next2 && vowels.has(next2)) {
        parts.push(buf);
        buf = "";
      } else if (next2 && !vowels.has(next2)) {
        buf += next1;
        i++;
        parts.push(buf);
        buf = "";
      }
    }
  }
  if (buf) {
    if (parts.length > 0 && ![...buf].some((c) => vowels.has(c))) {
      parts[parts.length - 1] += buf;
    } else {
      parts.push(buf);
    }
  }

  return parts
    .join("-")
    .replace(/1/g, "ng")
    .replace(/2/g, "ny")
    .replace(/3/g, "sy")
    .replace(/4/g, "kh");
}

export default function PracticeWordsPage() {
  const [words, setWords] = useState<PracticeWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [feedback, setFeedback] = useState<"ok" | "retry" | null>(null);
  const [justMasteredWordId, setJustMasteredWordId] = useState<number | null>(
    null
  );
  const [showKeyboardFallback, setShowKeyboardFallback] = useState(false);
  const [manualInput, setManualInput] = useState("");

  const loadWords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/child/practice-words");
      if (res.ok) {
        const data = (await res.json()) as { words: PracticeWord[] };
        setWords(data.words);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWords();
  }, [loadWords]);

  // Keep the just-mastered word visible in the active card until child taps "Kata Berikutnya"
  const unmastered = words.filter(
    (w) => !w.mastered || w.id === justMasteredWordId
  );
  const mastered = words.filter(
    (w) => w.mastered && w.id !== justMasteredWordId
  );
  const current =
    unmastered[Math.min(activeIdx, Math.max(0, unmastered.length - 1))];

  const checkSpoken = useCallback(
    async (transcript: string) => {
      if (!current || !transcript.trim()) return;
      const ok = evaluateSingleWord(current.word, transcript);
      if (ok) {
        setFeedback("ok");
        setJustMasteredWordId(current.id);
        speakIndonesian("Bagus! Sudah bisa!");
        const res = await fetch("/api/child/practice-words", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wordId: current.id }),
        });
        if (res.ok) {
          setWords((prev) =>
            prev.map((w) =>
              w.id === current.id ? { ...w, mastered: true } : w
            )
          );
          setManualInput("");
        }
      } else {
        setFeedback("retry");
      }
    },
    [current]
  );

  const stt = useSpeechRecognition({
    onFinalTranscript: checkSpoken,
  });

  const handleNextWord = () => {
    setJustMasteredWordId(null);
    setFeedback(null);
    setActiveIdx(0);
  };

  // 7d. Semua selesai
  if (!loading && !current) {
    return (
      <div className="relative flex flex-1 flex-col bg-[#8fd3c8]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/confetti.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-24 z-10 w-full object-contain"
        />

        <PlayHeader title="Latihan Kata" backHref="/play" />

        <main className="relative z-20 flex flex-1 flex-col items-center justify-between px-[22px] pb-8 pt-8">
          <h1 className="kid-title-stroke font-display text-center text-[48px] leading-[1.05] text-[#ffc83d]">
            Semua kata
            <br />
            sudah bisa!
          </h1>

          <div className="flex h-[240px] w-[240px] items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/gigo-mascot.svg"
              alt="Gigo gembira"
              className="h-full w-full object-contain"
            />
          </div>

          <div className="w-full rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-5 text-center shadow-[0_6px_0_#3a2316]">
            <p className="font-kid text-[22px] font-bold leading-[1.4] text-[#3a2316]">
              Sekarang kamu makin jago membaca cerita!
            </p>
          </div>

          <Link
            href="/play"
            className="mt-4 flex h-[80px] w-full items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[28px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
          >
            Kembali ke Ceritaku
          </Link>
        </main>
      </div>
    );
  }

  // 7. Latihan Kata Sulit + 7b. Belum tepat + 7c. Sudah bisa
  return (
    <div className="relative flex flex-1 flex-col bg-[#8fd3c8]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/kid/room-bg.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      <PlayHeader title="Latihan Kata" backHref="/play" />

      <main className="relative z-10 flex flex-1 flex-col justify-between gap-4 px-[18px] pb-6 pt-4">
        {loading || !current ? (
          <div className="my-auto text-center">
            <span className="inline-block rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-4 font-display text-[24px] text-[#3a2316] shadow-[0_6px_0_#3a2316]">
              Memuat kata...
            </span>
          </div>
        ) : (
          <>
            {/* Word Queue Pills */}
            <div className="flex flex-wrap gap-2">
              {unmastered.map((w, idx) => {
                const isActive = w.id === current.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setJustMasteredWordId(null);
                      setActiveIdx(idx);
                      setFeedback(null);
                    }}
                    className={`rounded-[12px] border-[3px] border-[#3a2316] px-3 py-1 font-kid text-[18px] font-bold text-[#3a2316] transition-colors ${
                      isActive ? "bg-[#ffc83d]" : "bg-[#fff7e3]"
                    }`}
                  >
                    {w.word}
                  </button>
                );
              })}
            </div>

            {/* Pinned Cream Flashcard */}
            <section className="relative flex flex-1 flex-col justify-between rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-4 pb-4 pt-8 shadow-[0_6px_0_#3a2316]">
              {/* Red Push-pin */}
              <span
                aria-hidden="true"
                className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
              />

              {/* Word + Syllables + State Feedback */}
              <div className="my-auto flex flex-col items-center text-center">
                <button
                  type="button"
                  onClick={() => speakIndonesian(current.word, { rate: 0.8 })}
                  className="break-words font-kid text-[46px] font-bold leading-[1.15] text-[#3a2316] sm:text-[52px]"
                >
                  {current.word}
                </button>
                <p className="mt-1 font-kid text-[24px] text-[#6b3d22]">
                  {formatSyllables(current.word)}
                </p>

                {/* 7b. Belum tepat */}
                {feedback === "retry" && (
                  <div className="mt-4 w-full rounded-[14px] border-[3px] border-[#3a2316] bg-[#ffe0c2] px-4 py-3 font-kid text-[19px] font-bold leading-[1.35] text-[#3a2316]">
                    Hampir! Dengar dulu, lalu coba lagi.
                  </div>
                )}

                {/* 7c. Sudah bisa */}
                {feedback === "ok" && (
                  <div className="mt-4 -rotate-2 rounded-[14px] border-4 border-[#3a2316] bg-[#74c947] px-6 py-2 font-display text-[28px] text-[#3a2316]">
                    ✓ Sudah Bisa!
                  </div>
                )}
              </div>

              {/* Dengar Normal & Dengar Pelan Buttons */}
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => speakIndonesian(current.word, { rate: 0.92 })}
                  className="flex h-[64px] items-center justify-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] px-2 pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/assets/kid/icon-speaker.svg"
                    alt=""
                    className="h-[23px] w-[23px] shrink-0 object-contain"
                  />
                  <span className="font-display text-center text-[19px] leading-[1.1] text-[#3a2316]">
                    Dengar
                    <br />
                    Normal
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => speakIndonesian(current.word, { rate: 0.58 })}
                  className="flex h-[64px] items-center justify-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#8fd3c8] px-2 pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#5daaa0] transition-transform active:translate-y-[2px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/assets/kid/icon-speaker.svg"
                    alt=""
                    className="h-[23px] w-[23px] shrink-0 object-contain"
                  />
                  <span className="font-display text-center text-[19px] leading-[1.1] text-[#3a2316]">
                    Dengar
                    <br />
                    Pelan
                  </span>
                </button>
              </div>
            </section>

            {/* Speech status / subtle keyboard fallback */}
            <div className="flex items-center justify-between px-1">
              <SpeechStatusBar />
              <button
                type="button"
                onClick={() => setShowKeyboardFallback((v) => !v)}
                className="font-kid text-xs font-bold text-[#3a2316] underline"
              >
                {showKeyboardFallback ? "Tutup ketik" : "Ketik manual"}
              </button>
            </div>

            {showKeyboardFallback && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void checkSpoken(manualInput);
                }}
                className="flex gap-2 rounded-[14px] border-[3px] border-[#3a2316] bg-[#fff7e3] p-2"
              >
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Ketik kata..."
                  className="min-w-0 flex-1 rounded-[10px] border-2 border-[#3a2316] bg-white px-2.5 py-1.5 font-kid text-sm text-[#3a2316] outline-none"
                />
                <button
                  type="submit"
                  disabled={!manualInput.trim()}
                  className="rounded-[10px] border-2 border-[#3a2316] bg-[#ffc83d] px-3 py-1.5 font-display text-sm text-[#3a2316] disabled:opacity-40"
                >
                  Cek
                </button>
              </form>
            )}

            {stt.error && (
              <p className="rounded-[12px] border-[3px] border-[#97380b] bg-[#ffe0c2] px-3 py-1.5 text-center font-kid text-sm font-bold text-[#97380b]">
                {stt.error}
              </p>
            )}

            {/* Primary CTA: Kata Berikutnya (7c) OR Ucapkan (7 / 7b) */}
            {feedback === "ok" ? (
              <button
                type="button"
                onClick={handleNextWord}
                className="flex h-[82px] w-full items-center justify-center gap-2.5 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[30px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
              >
                <span>Kata Berikutnya</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/kid/icon-arrow-right.svg"
                  alt=""
                  className="h-[30px] w-[30px] object-contain"
                />
              </button>
            ) : (
              <button
                type="button"
                disabled={stt.isProcessing}
                onClick={() => (stt.isListening ? stt.stop() : stt.start())}
                className={
                  stt.isListening
                    ? "flex h-[92px] w-full items-center justify-center gap-3 rounded-full border-[5px] border-[#3a2316] bg-[#c93a28] pb-2 font-display text-[32px] text-white shadow-[0_5px_0_#3a2316,inset_0_-9px_0_0_#8f2418] transition-transform active:translate-y-[2px]"
                    : "flex h-[92px] w-full items-center justify-center gap-3 rounded-full border-[5px] border-[#3a2316] bg-[#f58a42] pb-2 font-display text-[32px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-9px_0_0_#c75f1b] transition-transform active:translate-y-[2px] disabled:opacity-60"
                }
              >
                {stt.isListening ? (
                  <>
                    <span className="h-9 w-9 rounded-[8px] bg-white" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/assets/kid/icon-mic-lg.svg"
                      alt=""
                      className="h-[46px] w-[46px] object-contain"
                    />
                    <span>{stt.isProcessing ? "Memeriksa..." : "Ucapkan"}</span>
                  </>
                )}
              </button>
            )}

            {/* Dark Wood "Sudah bisa" Tray */}
            {mastered.length > 0 && (
              <section className="rounded-[16px] border-4 border-[#3a2316] bg-[#6b3d22] px-3.5 py-2.5">
                <h2 className="font-display text-[20px] leading-none text-[#ffc83d]">
                  Sudah bisa
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {mastered.map((w) => (
                    <span
                      key={w.id}
                      className="rounded-[12px] border-[3px] border-[#3a2316] bg-[#ddf3c8] px-2.5 py-0.5 font-kid text-[17px] font-bold text-[#23641a]"
                    >
                      {w.word}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
