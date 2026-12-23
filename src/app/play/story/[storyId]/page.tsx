"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { Mic, MicOff, Volume2, Lock, ArrowRight, RotateCcw } from "lucide-react";
import { PlayHeader } from "@/components/play/PlayHeader";
import { CharacterSprite } from "@/components/play/CharacterSprite";
import { SpeechStatusBar } from "@/components/play/SpeechStatusBar";
import { useSpeechRecognition } from "@/components/play/useSpeechRecognition";
import { speakIndonesian } from "@/lib/speech/tts";
import { normalizeWord, READING_PASS_THRESHOLD } from "@/lib/speech/evaluator";
import type {
  CharacterAnimState,
  Story,
  StoryChapter,
  WordEvalResult,
} from "@/types/doodledo";

export default function StoryChapterPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const [story, setStory] = useState<Story | null>(null);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [evalResult, setEvalResult] = useState<{
    accuracy: number;
    passed: boolean;
    wordResults: WordEvalResult[];
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [manualText, setManualText] = useState("");
  const [animState, setAnimState] = useState<CharacterAnimState>("idle");

  const loadStory = useCallback(async () => {
    const res = await fetch(`/api/child/stories/${storyId}`);
    if (!res.ok) return;
    const data = (await res.json()) as { story: Story };
    setStory(data.story);
    const chapters = data.story.chapters ?? [];
    const activeIdx = chapters.findIndex(
      (c) => c.status === "active" || c.status === "read_passed",
    );
    setChapterIndex(activeIdx >= 0 ? activeIdx : Math.max(0, chapters.length - 1));
  }, [storyId]);

  useEffect(() => {
    loadStory();
  }, [loadStory]);

  const chapters = story?.chapters ?? [];
  const chapter: StoryChapter | undefined = chapters[chapterIndex];

  useEffect(() => {
    if (!chapter) return;
    if (chapter.readWordResults.length > 0 && chapter.readAccuracy !== null) {
      setEvalResult({
        accuracy: chapter.readAccuracy,
        passed:
          chapter.status === "read_passed" ||
          chapter.status === "completed" ||
          chapter.readAccuracy >= READING_PASS_THRESHOLD,
        wordResults: chapter.readWordResults,
      });
    } else {
      setEvalResult(null);
    }
    setManualText("");
  }, [chapter]);

  const submitTranscript = useCallback(
    async (spoken: string) => {
      if (!chapter || !spoken.trim()) return;
      setSaving(true);
      try {
        const res = await fetch(`/api/child/chapters/${chapter.id}/reading`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storyText: chapter.storyText,
            transcript: spoken,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            chapter: StoryChapter;
            evaluation: {
              accuracy: number;
              passed: boolean;
              wordResults: WordEvalResult[];
            };
          };
          setEvalResult(data.evaluation);
          setAnimState(data.evaluation.passed ? "celebrate" : "curious");
          setStory((prev) =>
            prev
              ? {
                  ...prev,
                  chapters: prev.chapters?.map((c) =>
                    c.id === data.chapter.id ? data.chapter : c,
                  ),
                }
              : prev,
          );
        }
      } finally {
        setSaving(false);
      }
    },
    [chapter],
  );

  const stt = useSpeechRecognition({
    onFinalTranscript: submitTranscript,
  });

  const displayTokens = useMemo(() => {
    if (!chapter) return [];
    if (evalResult?.wordResults.length) return evalResult.wordResults;
    return chapter.storyText
      .trim()
      .split(/\s+/)
      .map((word) => ({
        word,
        normalized: normalizeWord(word),
        status: undefined as "correct" | "missed" | undefined,
      }));
  }, [chapter, evalResult]);

  if (!story || !chapter) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        Loading...
      </div>
    );
  }

  const clueNorm = normalizeWord(chapter.clueHighlight);
  const canProceed =
    chapter.status === "read_passed" ||
    chapter.status === "completed" ||
    Boolean(evalResult?.passed);

  const missedCount =
    evalResult?.wordResults.filter((w) => w.status === "missed").length ?? 0;

  return (
    <div className="flex flex-1 flex-col">
      <PlayHeader title={story.title} backHref="/play" />

      <main className="flex flex-1 flex-col justify-between gap-4 p-4">
        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>
              Bab {chapter.chapterNumber} / {story.totalChapters}
            </span>
            <span>Threshold: {READING_PASS_THRESHOLD}%</span>
          </div>
          <div className="flex gap-1.5">
            {chapters.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                disabled={ch.status === "locked"}
                onClick={() => setChapterIndex(idx)}
                className={`h-2 flex-1 rounded-full ${
                  ch.status === "completed"
                    ? "bg-zinc-900"
                    : idx === chapterIndex
                      ? "bg-zinc-500"
                      : "bg-zinc-200"
                }`}
                aria-label={`Bab ${ch.chapterNumber}`}
              />
            ))}
          </div>
        </div>

        {/* Character + Flexible Story Card (Tap any word for TTS) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CharacterSprite
                src={story.characterImageUrl}
                alt={story.characterName}
                archetype={story.motionArchetype}
                state={animState}
                size="sm"
              />
              <span className="text-sm font-semibold text-zinc-900">
                {story.characterName}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setAnimState("talking");
                speakIndonesian(chapter.storyText, { rate: 0.85 });
                window.setTimeout(() => setAnimState("idle"), 2600);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Play</span>
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-300 bg-zinc-50 p-5">
            <div className="flex flex-wrap gap-x-2 gap-y-2.5 text-2xl leading-relaxed font-medium text-zinc-900">
              {displayTokens.map((item, idx) => {
                const isClue = item.normalized === clueNorm;
                const statusClass =
                  item.status === "correct"
                    ? "bg-[var(--ok-bg)] text-[var(--ok-fg)]"
                    : item.status === "missed"
                      ? "bg-[var(--err-bg)] text-[var(--err-fg)]"
                      : isClue
                        ? "bg-zinc-200 text-zinc-900 underline decoration-2 underline-offset-4"
                        : "hover:bg-zinc-200/70";

                return (
                  <button
                    key={`${item.word}-${idx}`}
                    type="button"
                    onClick={() => speakIndonesian(item.word, { rate: 0.78 })}
                    className={`rounded-lg px-1.5 py-0.5 transition ${statusClass}`}
                  >
                    {item.word}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-zinc-500">
              Ketuk kata untuk dengar suara.
            </p>
          </div>
        </div>

        {/* STT Controls & Feedback */}
        <div className="space-y-3">
          {evalResult && (
            <div
              className={`rounded-xl border p-3.5 text-sm ${
                evalResult.passed
                  ? "border-green-300 bg-green-50 text-green-900"
                  : "border-orange-300 bg-orange-50 text-orange-900"
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>
                  {evalResult.passed ? "Bacaan Cocok" : "Coba Lagi"}
                </span>
                <span>{evalResult.accuracy}%</span>
              </div>
              {missedCount > 0 && (
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span>{missedCount} kata masuk daftar Latihan</span>
                  <Link href="/play/practice" className="underline">
                    Buka Latihan
                  </Link>
                </div>
              )}
            </div>
          )}

          {(stt.isListening || stt.isProcessing) && (
            <div className="rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
              {stt.isProcessing
                ? "Memproses suara (Whisper Offline)..."
                : `Merekam: ${stt.transcript || "..."}`}
            </div>
          )}

          {stt.error && <p className="text-xs text-red-600">{stt.error}</p>}

          <SpeechStatusBar />

          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving || stt.isProcessing}
              onClick={() => (stt.isListening ? stt.stop() : stt.start())}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-3.5 text-base font-semibold disabled:opacity-50 ${
                stt.isListening
                  ? "border-red-500 bg-red-600 text-white"
                  : "border-zinc-900 bg-white text-zinc-900"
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
                  <span>
                    {stt.isProcessing
                      ? "Memproses..."
                      : evalResult
                        ? "Baca Ulang"
                        : "Baca Nyaring"}
                  </span>
                </>
              )}
            </button>

            {evalResult && !evalResult.passed && (
              <button
                type="button"
                onClick={() => {
                  setEvalResult(null);
                  setAnimState("idle");
                }}
                className="flex items-center justify-center rounded-xl border border-zinc-300 px-3.5 text-zinc-700"
                aria-label="Reset"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Minimal fallback text submit for testing without mic */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitTranscript(manualText);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Fallback ketik bacaan..."
              className="flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-zinc-400"
            />
            <button
              type="submit"
              disabled={!manualText.trim() || saving}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-700 disabled:opacity-40"
            >
              Cek
            </button>
          </form>

          {canProceed ? (
            <Link
              href={`/play/hunt/${story.id}/${chapter.id}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 py-4 text-base font-semibold text-white"
            >
              <span>Cari {chapter.targetObjectName}</span>
              <ArrowRight className="h-5 w-5" />
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-200 py-4 text-base font-semibold text-zinc-500"
            >
              <Lock className="h-4 w-4" />
              <span>Lanjut</span>
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
