"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Mic, MicOff, Volume2 } from "lucide-react";
import { PlayHeader } from "@/components/play/PlayHeader";
import { SpeechStatusBar } from "@/components/play/SpeechStatusBar";
import { useSpeechRecognition } from "@/components/play/useSpeechRecognition";
import { speakIndonesian } from "@/lib/speech/tts";
import { evaluateSingleWord } from "@/lib/speech/evaluator";
import type { PracticeWord } from "@/types/doodledo";

export default function PracticeWordsPage() {
  const [words, setWords] = useState<PracticeWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);
  const [feedback, setFeedback] = useState<"ok" | "retry" | null>(null);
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

  const unmastered = words.filter((w) => !w.mastered);
  const mastered = words.filter((w) => w.mastered);
  const current = unmastered[Math.min(activeIdx, Math.max(0, unmastered.length - 1))];

  const checkSpoken = useCallback(
    async (transcript: string) => {
      if (!current || !transcript.trim()) return;
      const ok = evaluateSingleWord(current.word, transcript);
      if (ok) {
        setFeedback("ok");
        speakIndonesian("Bagus!");
        const res = await fetch("/api/child/practice-words", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wordId: current.id }),
        });
        if (res.ok) {
          setWords((prev) =>
            prev.map((w) =>
              w.id === current.id ? { ...w, mastered: true } : w,
            ),
          );
          setManualInput("");
          window.setTimeout(() => {
            setFeedback(null);
            setActiveIdx(0);
          }, 900);
        }
      } else {
        setFeedback("retry");
      }
    },
    [current],
  );

  const stt = useSpeechRecognition({
    onFinalTranscript: checkSpoken,
  });

  return (
    <div className="flex flex-1 flex-col">
      <PlayHeader
        title="Kata Perlu Latihan"
        backHref="/play"
        unmasteredCount={unmastered.length}
      />

      <main className="flex flex-1 flex-col justify-between gap-5 p-4">
        {loading ? (
          <div className="my-auto text-center text-sm text-zinc-500">Loading...</div>
        ) : !current ? (
          <div className="my-auto space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-center">
            <Check className="mx-auto h-8 w-8 text-green-700" />
            <div className="text-base font-semibold text-zinc-900">
              Semua Kata Sudah Bisa
            </div>
            <div className="text-xs text-zinc-500">
              {mastered.length} kata selesai dilatih
            </div>
          </div>
        ) : (
          <>
            {/* Word Queue Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {unmastered.map((w, idx) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setFeedback(null);
                  }}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs ${
                    w.id === current.id
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-600"
                  }`}
                >
                  {w.word}
                </button>
              ))}
            </div>

            {/* Active Word Card */}
            <div className="flex flex-col items-center gap-5 rounded-2xl border border-zinc-300 bg-zinc-50 px-6 py-10">
              <button
                type="button"
                onClick={() => speakIndonesian(current.word, { rate: 0.78 })}
                className="text-4xl font-semibold tracking-wide text-zinc-900"
              >
                {current.word}
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => speakIndonesian(current.word, { rate: 0.9 })}
                  className="flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => speakIndonesian(current.word, { rate: 0.6 })}
                  className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800"
                >
                  Pelan (0.6x)
                </button>
              </div>

              {feedback === "ok" && (
                <span className="rounded-full bg-[var(--ok-bg)] px-3 py-1 text-xs font-semibold text-[var(--ok-fg)]">
                  Sudah Bisa!
                </span>
              )}
              {feedback === "retry" && (
                <span className="rounded-full bg-[var(--warn-bg)] px-3 py-1 text-xs font-semibold text-[var(--warn-fg)]">
                  Coba ucapkan lagi
                </span>
              )}
            </div>

            {/* Mic Action */}
            <div className="space-y-2.5">
              {stt.error && <p className="text-xs text-red-600">{stt.error}</p>}
              {stt.isProcessing && (
                <p className="text-xs text-zinc-500">
                  Memproses suara (Whisper Offline)...
                </p>
              )}

              <SpeechStatusBar />

              <button
                type="button"
                disabled={stt.isProcessing}
                onClick={() => (stt.isListening ? stt.stop() : stt.start())}
                className={`flex w-full items-center justify-center gap-2 rounded-xl py-4 text-base font-semibold disabled:opacity-50 ${
                  stt.isListening
                    ? "bg-red-600 text-white"
                    : "bg-zinc-900 text-white"
                }`}
              >
                {stt.isListening ? (
                  <>
                    <MicOff className="h-5 w-5" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-5 w-5" />
                    <span>{stt.isProcessing ? "Memproses..." : "Ucapkan"}</span>
                  </>
                )}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  checkSpoken(manualInput);
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Fallback ketik kata..."
                  className="flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-400"
                />
                <button
                  type="submit"
                  disabled={!manualInput.trim()}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-700 disabled:opacity-40"
                >
                  Cek
                </button>
              </form>
            </div>
          </>
        )}

        {mastered.length > 0 && (
          <section className="border-t border-zinc-200 pt-3">
            <div className="mb-2 text-xs font-semibold text-zinc-500">
              Sudah Bisa ({mastered.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {mastered.map((w) => (
                <span
                  key={w.id}
                  className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs text-zinc-600"
                >
                  {w.word}
                </span>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
