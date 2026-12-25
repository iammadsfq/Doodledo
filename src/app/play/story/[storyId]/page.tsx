"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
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

const CHAPTER_STAGE_LABELS: Record<number, string> = {
  1: "Orientasi",
  2: "Komplikasi",
  3: "Eskalasi",
  4: "Klimaks",
  5: "Resolusi",
};

export default function StoryChapterPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const [story, setStory] = useState<Story | null>(null);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [evalByChapter, setEvalByChapter] = useState<
    Record<
      number,
      {
        accuracy: number;
        passed: boolean;
        wordResults: WordEvalResult[];
      }
    >
  >({});
  const [saving, setSaving] = useState(false);
  const [showKeyboardFallback, setShowKeyboardFallback] = useState(false);
  const [manualText, setManualText] = useState("");
  const [animState, setAnimState] = useState<CharacterAnimState>("idle");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/child/stories/${storyId}`)
      .then(async (res) => {
        if (cancelled || !res.ok) return;
        const data = (await res.json()) as { story: Story };
        setStory(data.story);
        const chapters = data.story.chapters ?? [];
        const activeIdx = chapters.findIndex(
          (c) => c.status === "active" || c.status === "read_passed"
        );
        setChapterIndex(
          activeIdx >= 0 ? activeIdx : Math.max(0, chapters.length - 1)
        );
      });
    return () => {
      cancelled = true;
    };
  }, [storyId]);

  const chapters = story?.chapters ?? [];
  const chapter: StoryChapter | undefined = chapters[chapterIndex];

  const evalResult = useMemo(() => {
    if (!chapter) return null;
    if (evalByChapter[chapter.id]) return evalByChapter[chapter.id];
    if (chapter.readWordResults.length > 0 && chapter.readAccuracy !== null) {
      return {
        accuracy: chapter.readAccuracy,
        passed:
          chapter.status === "read_passed" ||
          chapter.status === "completed" ||
          chapter.readAccuracy >= READING_PASS_THRESHOLD,
        wordResults: chapter.readWordResults,
      };
    }
    return null;
  }, [chapter, evalByChapter]);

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
          characterName: story?.characterName,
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
          setEvalByChapter((prev) => ({
            ...prev,
            [chapter.id]: data.evaluation,
          }));
          setAnimState(data.evaluation.passed ? "celebrate" : "curious");
          setStory((prev) =>
            prev
              ? {
                  ...prev,
                  chapters: prev.chapters?.map((c) =>
                    c.id === data.chapter.id ? data.chapter : c
                  ),
                }
              : prev
          );
        }
      } finally {
        setSaving(false);
      }
    },
    [chapter, story?.characterName]
  );

  const stt = useSpeechRecognition({
    onFinalTranscript: submitTranscript,
    continuous: true,
    expectedText: chapter?.storyText,
    characterName: story?.characterName,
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
      <div className="relative flex flex-1 items-center justify-center bg-[#2e4a7d]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/story-room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative z-10 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-4 font-display text-[24px] text-[#3a2316] shadow-[0_6px_0_#3a2316]">
          Memuat cerita...
        </div>
      </div>
    );
  }

  const clueWordSet = new Set(
    chapter.clueHighlight
      .trim()
      .split(/\s+/)
      .map(normalizeWord)
      .filter(Boolean)
  );
  const correctCount =
    evalResult?.wordResults.filter(
      (w) => w.normalized.length > 0 && w.status === "correct"
    ).length ?? 0;
  const missedCount =
    evalResult?.wordResults.filter((w) => w.status === "missed").length ?? 0;

  const canProceed =
    chapter.status === "read_passed" ||
    chapter.status === "completed" ||
    Boolean(evalResult?.passed);

  const stageLabel =
    CHAPTER_STAGE_LABELS[chapter.chapterNumber] ?? `Bab ${chapter.chapterNumber}`;

  const isRecording = stt.isListening || stt.isProcessing;
  const isFailed = Boolean(evalResult && !evalResult.passed && !isRecording);
  const isPassed = Boolean(canProceed && !isRecording);

  return (
    <div className="relative flex flex-1 flex-col bg-[#2e4a7d]">
      {/* Blue Story Room Background */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/kid/story-room-bg.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Top Wood Header + 5-Step Chapter Stepper */}
      <header className="relative z-20 flex h-[88px] shrink-0 items-center gap-3 border-b-[5px] border-[#3a2316] bg-[#6b3d22] px-[14px]">
        <Link
          href="/play"
          aria-label="Kembali"
          className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/icon-back.svg"
            alt=""
            className="h-[27px] w-[27px] object-contain"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[21px] leading-tight text-[#fff7e3]">
            Bab {chapter.chapterNumber}: {stageLabel}
          </h1>

          {/* 5-Chapter Connected Stepper */}
          <div
            className="mt-1.5 flex items-center"
            aria-label={`Bab ${chapter.chapterNumber} dari ${story.totalChapters}`}
          >
            {chapters.map((ch, idx) => {
              const isCurrent = idx === chapterIndex;
              const isDone = ch.status === "completed";
              const isLocked = ch.status === "locked";
              return (
                <div
                  key={ch.id}
                  className="flex flex-1 items-center last:flex-none"
                >
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      setChapterIndex(idx);
                      setManualText("");
                    }}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-4 border-[#3a2316] font-display text-[16px] leading-none transition-colors ${
                      isCurrent
                        ? "bg-[#ffc83d] text-[#3a2316]"
                        : isDone
                          ? "bg-[#74c947] text-[#3a2316]"
                          : "bg-[#f2ddb0] text-[#5e4630]"
                    }`}
                  >
                    {ch.chapterNumber}
                  </button>
                  {idx < chapters.length - 1 && (
                    <div
                      className={`h-3 flex-1 border-y-[3px] border-[#3a2316] ${
                        isDone ? "bg-[#74c947]" : "bg-[#f2ddb0]"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Reading Content */}
      <main className="relative z-10 flex flex-1 flex-col gap-3 px-4 pb-6 pt-3">
        {/* Character + Dengar Cerita Button */}
        <div className="flex items-center gap-3">
          <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center">
            <CharacterSprite
              src={story.characterImageUrl}
              alt={story.characterName}
              archetype={story.motionArchetype}
              state={animState}
              size="sm"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setAnimState("talking");
              speakIndonesian(chapter.storyText, { rate: 0.85 });
              window.setTimeout(() => setAnimState("idle"), 2600);
            }}
            className="flex h-[54px] flex-1 items-center justify-center gap-2.5 rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 font-display text-[21px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-speaker.svg"
              alt=""
              className="h-[26px] w-[26px] object-contain"
            />
            <span>Dengar Cerita</span>
          </button>
        </div>

        {/* Cream Story Paper Card (Tap any word for TTS) */}
        <section className="flex flex-1 flex-col justify-between rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] p-4 shadow-[0_6px_0_#3a2316]">
          <div className="flex flex-wrap gap-x-1.5 gap-y-2 font-kid text-[22.5px] leading-[1.48] text-[#3a2316]">
            {displayTokens.map((item, idx) => {
              const isClue = clueWordSet.has(item.normalized);
              const tokenClass = isClue
                ? "rounded-[7px] bg-[#ffc83d] px-1.5 font-bold text-[#3a2316]"
                : item.status === "correct"
                  ? "rounded-[7px] bg-[#ddf3c8] px-1 text-[#23641a]"
                  : item.status === "missed"
                    ? "rounded-[7px] bg-[#ffe0c2] px-1 text-[#97380b] underline decoration-[#c75f1b] decoration-wavy decoration-2 underline-offset-4"
                    : "rounded-[7px] px-0.5 hover:bg-[#f2ddb0]/60";

              return (
                <button
                  key={`${item.word}-${idx}`}
                  type="button"
                  onClick={() => speakIndonesian(item.word, { rate: 0.78 })}
                  className={`transition-colors ${tokenClass}`}
                >
                  {item.word}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <SpeechStatusBar />
            <button
              type="button"
              onClick={() => setShowKeyboardFallback((v) => !v)}
              className="font-kid text-xs text-[#6b5138] underline"
            >
              {showKeyboardFallback ? "Tutup ketik" : "Ketik manual"}
            </button>
          </div>
        </section>

        {/* Optional Keyboard Fallback for Desktop Testing without Mic */}
        {showKeyboardFallback && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitTranscript(manualText);
            }}
            className="flex gap-2 rounded-[14px] border-[3px] border-[#3a2316] bg-[#fff7e3] p-2"
          >
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Ketik teks bacaan untuk uji..."
              className="min-w-0 flex-1 rounded-[10px] border-2 border-[#3a2316] bg-white px-2.5 py-1.5 font-kid text-sm text-[#3a2316] outline-none"
            />
            <button
              type="submit"
              disabled={!manualText.trim() || saving}
              className="rounded-[10px] border-2 border-[#3a2316] bg-[#ffc83d] px-3 py-1.5 font-display text-sm text-[#3a2316] disabled:opacity-40"
            >
              Cek
            </button>
          </form>
        )}

        {/* State Status Banner (5b Merekam / 5c Belum lolos / 5d Lolos) */}
        {isRecording && (
          <div className="rounded-[16px] border-4 border-[#3a2316] bg-[#fff7e3] px-4 py-2.5 text-center">
            <p className="font-display text-[23px] leading-tight text-[#3a2316]">
              {stt.isProcessing
                ? "Memeriksa bacaanmu..."
                : "Aku mendengarkan..."}
            </p>
            <p className="mt-0.5 font-kid text-[17px] text-[#3a2316]">
              {stt.transcript ? `“${stt.transcript}”` : "Baca pelan-pelan saja."}
            </p>
          </div>
        )}

        {isFailed && (
          <div className="rounded-[16px] border-4 border-[#3a2316] bg-[#ffe0c2] px-4 py-2.5 text-center">
            <p className="font-display text-[24px] leading-tight text-[#3a2316]">
              Hampir! Ayo coba lagi
            </p>
            <p className="mt-0.5 font-kid text-[17px] text-[#3a2316]">
              Ketuk kata oranye dulu, ya.
            </p>
          </div>
        )}

        {isPassed && (
          <div className="rounded-[16px] border-4 border-[#3a2316] bg-[#ddf3c8] px-4 py-2.5 text-center">
            <p className="font-display text-[24px] leading-tight text-[#3a2316]">
              {(evalResult?.accuracy ?? 100) >= READING_PASS_THRESHOLD
                ? "Hebat!"
                : `Bagus! ${correctCount} kata sudah tepat`}
            </p>
            <p className="mt-0.5 font-kid text-[17px] text-[#3a2316]">
              {missedCount > 0
                ? `Bisa lanjut cari benda, atau baca ulang (${missedCount} kata bisa dilatih).`
                : "Semua kata sudah kamu baca dengan baik!"}
            </p>
          </div>
        )}

        {stt.error && (
          <p className="rounded-[12px] border-[3px] border-[#97380b] bg-[#ffe0c2] px-3 py-1.5 text-center font-kid text-sm font-bold text-[#97380b]">
            {stt.error}
          </p>
        )}

        {/* Bottom Action Buttons */}
        {isPassed ? (
          <div className="flex flex-col gap-2.5">
            <Link
              href={`/play/hunt/${story.id}/${chapter.id}`}
              className="flex h-[74px] w-full items-center justify-center gap-2.5 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[28px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
            >
              <span>Lanjut Cari Benda</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-arrow-right.svg"
                alt=""
                className="h-[30px] w-[30px] object-contain"
              />
            </Link>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={saving || stt.isProcessing}
                onClick={() => stt.start()}
                className="flex h-[56px] items-center justify-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#f58a42] pb-1 font-display text-[20px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#c75f1b] transition-transform active:translate-y-[2px] disabled:opacity-60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/kid/icon-mic.svg"
                  alt=""
                  className="h-[24px] w-[24px] object-contain"
                />
                <span>Baca Ulang</span>
              </button>

              <Link
                href="/play/practice"
                className="flex h-[56px] items-center justify-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 font-display text-[20px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/kid/icon-book-practice.svg"
                  alt=""
                  className="h-[24px] w-[24px] object-contain"
                />
                <span>Latihan Kata</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {/* Big Pill Mic / Stop Button */}
            <button
              type="button"
              disabled={saving || stt.isProcessing}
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
                  <span>
                    {stt.isProcessing
                      ? "Memeriksa..."
                      : isFailed
                        ? "Baca Lagi"
                        : "Baca Nyaring"}
                  </span>
                </>
              )}
            </button>

            {/* Locked Lanjut Cari Benda Button */}
            <button
              type="button"
              disabled
              className="flex h-[60px] w-full items-center justify-center gap-2 rounded-[18px] border-4 border-[#a98f62] bg-[#f2ddb0] pb-0.5 font-display text-[23px] text-[#6b5138]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-lock.svg"
                alt=""
                className="h-[28px] w-[28px] object-contain"
              />
              <span>Lanjut Cari Benda</span>
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
