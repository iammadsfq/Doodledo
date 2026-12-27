"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, Trash2, X } from "lucide-react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";
import { useHoldAction } from "@/components/shared/useHoldAction";
import { normalizeWord } from "@/lib/speech/evaluator";
import { getClueTokenIndices } from "@/lib/story/clue-highlight";
import { CHAPTER_STAGE_LABELS } from "@/lib/story/stages";
import type { StoryChapter } from "@/types/doodledo";

const STACK_OFFSETS = [
  "-rotate-6 -translate-x-2 translate-y-1.5",
  "rotate-6 translate-x-2 translate-y-1",
  "-rotate-3 -translate-x-1 -translate-y-1",
  "rotate-3 translate-x-1.5 -translate-y-0.5",
];

export default function ParentStoryDetailPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const router = useRouter();
  const { data, refresh } = useParentWorkspace();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedChapter, setSelectedChapter] = useState<StoryChapter | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const story = data?.stories.find((s) => s.id === Number(storyId));

  const executeDelete = async () => {
    if (!story || deleting) return;
    setDeleting(true);
    try {
      await fetch(`/api/parent/stories/${story.id}`, { method: "DELETE" });
      await refresh();
      router.push("/parent");
    } finally {
      setDeleting(false);
    }
  };

  const { holdProgress, cancelHold, holdButtonProps } = useHoldAction({
    durationMs: 3000,
    disabled: deleting,
    onComplete: executeDelete,
  });

  useEffect(() => {
    if (!confirmOpen && !selectedChapter) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmOpen) {
        cancelHold();
        setConfirmOpen(false);
      }
      if (selectedChapter) {
        setSelectedChapter(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancelHold, confirmOpen, selectedChapter]);

  if (!data) return null;

  if (!story) {
    return (
      <div className="space-y-4">
        <Link
          href="/parent"
          className="inline-flex items-center gap-1 font-kid text-[16px] font-bold text-[#3a2316] underline"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Semua cerita</span>
        </Link>
        <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] p-8 text-center font-kid text-[18px] font-bold text-[#3a2316] shadow-[0_6px_0_#3a2316]">
          Cerita tidak ditemukan.
        </div>
      </div>
    );
  }

  const formattedDate = new Date(story.createdAt).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const modalFailedCount = selectedChapter
    ? Math.max(
        0,
        selectedChapter.huntAttempts - (selectedChapter.huntPassed ? 1 : 0)
      )
    : 0;
  const modalFailedPhotos = (selectedChapter?.failedFindingImageUrls ?? []).slice(
    0,
    5
  );

  return (
    <div className="space-y-7">
      {/* Back Link */}
      <Link
        href="/parent"
        className="inline-flex items-center gap-1 font-kid text-[16px] font-bold text-[#3a2316] underline hover:opacity-80"
      >
        <ChevronLeft className="h-4 w-4 stroke-[2.5]" />
        <span>Semua cerita</span>
      </Link>

      {/* Story Header Summary */}
      <section className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          {/* Polaroid Character Frame */}
          <div className="relative shrink-0 -rotate-1 rounded-[8px] border-[7px] border-[#fff7e3] bg-[#2e4a7d] p-3 shadow-[0_0_0_3px_#3a2316,0_6px_0_3px_#3a2316]">
            <span
              aria-hidden="true"
              className="absolute -top-4 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full border-[3px] border-[#3a2316] bg-[#c93a28]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={story.characterImageUrl}
              alt={story.characterName}
              className="h-[136px] w-[144px] object-contain"
            />
          </div>

          <div className="space-y-2.5">
            <h1 className="font-display text-[34px] leading-[1.1] text-[#3a2316] sm:text-[40px]">
              {story.title}
            </h1>

            <p className="font-kid text-[17px] text-[#3a2316]">
              {formattedDate}. {story.completedChapters} dari{" "}
              {story.totalChapters} bab selesai.{" "}
              {story.readingAccuracyAvg !== null
                ? `Akurasi baca ${story.readingAccuracyAvg}%.`
                : ""}
            </p>

            {/* Word Highlight Legend */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="rounded-[7px] bg-[#ddf3c8] px-2.5 py-0.5 font-kid text-[14px] font-bold text-[#23641a]">
                Sudah lancar
              </span>
              <span className="rounded-[7px] bg-[#ffe0c2] px-2.5 py-0.5 font-kid text-[14px] font-bold text-[#97380b] underline decoration-[#c75f1b]">
                Perlu ditemani
              </span>
              <span className="rounded-[7px] bg-[#ffc83d] px-2.5 py-0.5 font-kid text-[14px] font-bold text-[#3a2316]">
                Petunjuk benda
              </span>
            </div>
          </div>
        </div>

        {/* Delete Button */}
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="inline-flex h-[46px] shrink-0 items-center justify-center gap-2 self-start rounded-[13px] border-[3px] border-[#3a2316] bg-[#fff7e3] px-4 pb-0.5 font-display text-[17px] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px] lg:self-center"
        >
          <Trash2 className="h-4 w-4 stroke-[2.5]" />
          <span>Hapus Cerita</span>
        </button>
      </section>

      {/* Chapters Storybook Card */}
      <section className="divide-y-2 divide-[#e9dcb8] rounded-[20px] border-4 border-[#3a2316] bg-white shadow-[0_6px_0_#3a2316]">
        {(story.chapters ?? []).map((ch, idx) => {
          const stageLabel =
            CHAPTER_STAGE_LABELS[ch.chapterNumber] ?? `Bab ${ch.chapterNumber}`;
          const tiltClass = idx % 2 === 0 ? "-rotate-1" : "rotate-1";
          const failedCount = Math.max(
            0,
            ch.huntAttempts - (ch.huntPassed ? 1 : 0)
          );
          const failedPhotos = (ch.failedFindingImageUrls ?? []).slice(0, 5);
          // Stack up to 4 background cards behind the top photo (total max 5 stacked)
          const extraStackCount = Math.min(4, failedCount);
          const hasAnyPhoto = Boolean(ch.findingImageUrl) || failedCount > 0;
          const displayWords =
            ch.readWordResults.length > 0
              ? ch.readWordResults
              : ch.storyText
                  .trim()
                  .split(/\s+/)
                  .map((word) => ({
                    word,
                    normalized: normalizeWord(word),
                    status: "unread" as const,
                  }));
          const clueIndices = getClueTokenIndices(
            displayWords.map((w) => w.normalized),
            ch.clueHighlight,
          );

          return (
            <article
              key={ch.id}
              className="grid gap-6 p-6 md:grid-cols-[1fr_220px] md:items-center md:p-7"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[3px] border-[#3a2316] bg-[#ffc83d] font-display text-[19px] text-[#3a2316]">
                    {ch.chapterNumber}
                  </span>
                  <h2 className="font-display text-[22px] text-[#3a2316]">
                    Bab {ch.chapterNumber}: {stageLabel}
                  </h2>
                </div>

                <p className="flex flex-wrap gap-x-1.5 gap-y-1.5 font-kid text-[18px] leading-[1.6] text-[#3a2316]">
                  {displayWords.map((w, i) => {
                    const isClue = clueIndices.has(i);
                    if (isClue) {
                      return (
                        <span
                          key={`${w.word}-${i}`}
                          className="rounded-[6px] bg-[#ffc83d] px-1.5 font-bold text-[#3a2316]"
                        >
                          {w.word}
                        </span>
                      );
                    }
                    if (w.status === "missed") {
                      return (
                        <span
                          key={`${w.word}-${i}`}
                          className="rounded-[6px] bg-[#ffe0c2] px-1.5 text-[#97380b] underline decoration-[#c75f1b] decoration-2 underline-offset-2"
                        >
                          {w.word}
                        </span>
                      );
                    }
                    if (w.status === "correct") {
                      return (
                        <span
                          key={`${w.word}-${i}`}
                          className="text-[#23641a]"
                        >
                          {w.word}
                        </span>
                      );
                    }
                    return <span key={`${w.word}-${i}`}>{w.word}</span>;
                  })}
                </p>
              </div>

              {/* Stacked Finding Photo Polaroids (click to open 3c modal) */}
              <div className="relative mx-auto w-[196px] py-2">
                {Array.from({ length: extraStackCount }, (_, layerIdx) => {
                  const previewUrl = failedPhotos[layerIdx];
                  const offsetClass =
                    STACK_OFFSETS[layerIdx % STACK_OFFSETS.length];
                  return (
                    <div
                      key={layerIdx}
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-x-0 top-2 rounded-[10px] border-[3px] border-[#3a2316] bg-[#f2ddb0] p-2.5 shadow-[0_3px_0_#3a2316] ${offsetClass}`}
                    >
                      <div className="h-[124px] w-full overflow-hidden rounded-[4px] border-2 border-[#3a2316] bg-[#ffe0c2]">
                        {previewUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={previewUrl}
                            alt=""
                            className="h-full w-full object-cover opacity-80"
                          />
                        )}
                      </div>
                      <div className="mt-2 h-5" />
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() => hasAnyPhoto && setSelectedChapter(ch)}
                  disabled={!hasAnyPhoto}
                  aria-label={`Lihat foto temuan Bab ${ch.chapterNumber}`}
                  className={`relative z-10 w-full rounded-[10px] border-[3px] border-[#3a2316] bg-[#fff7e3] p-2.5 text-left shadow-[0_4px_0_#3a2316] transition-transform ${
                    hasAnyPhoto
                      ? "cursor-pointer hover:-translate-y-0.5 active:translate-y-[2px]"
                      : "cursor-default"
                  } ${tiltClass}`}
                >
                  <div className="flex h-[124px] w-full items-center justify-center overflow-hidden rounded-[4px] border-2 border-[#3a2316] bg-[#ddf0ea]">
                    {ch.findingImageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={ch.findingImageUrl}
                        alt={ch.targetObjectName}
                        className="h-full w-full object-cover"
                      />
                    ) : failedPhotos[0] ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={failedPhotos[0]}
                        alt={`Percobaan ${ch.targetObjectName}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="px-3 text-center font-kid text-xs font-bold text-[#6b5138]">
                        {ch.huntPassed
                          ? "Valid (tanpa foto)"
                          : "Belum ditemukan"}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-center font-kid text-[15px] font-bold capitalize text-[#3a2316]">
                    {ch.targetObjectName}
                  </p>
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* 3c. Modal Foto Temuan Dibuka */}
      {selectedChapter && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="foto-temuan-title"
          onClick={() => setSelectedChapter(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2316]/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] w-full max-w-[680px] overflow-y-auto rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-6 shadow-[0_8px_0_#3a2316] sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="foto-temuan-title"
                  className="font-display text-[26px] leading-tight text-[#3a2316]"
                >
                  Foto Temuan Bab {selectedChapter.chapterNumber}:{" "}
                  <span className="capitalize">
                    {selectedChapter.targetObjectName}
                  </span>
                </h2>
                <p className="mt-1 font-kid text-[16px] font-bold text-[#97380b]">
                  Total percobaan gagal: {modalFailedCount} kali
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedChapter(null)}
                aria-label="Tutup"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96]"
              >
                <X className="h-5 w-5 stroke-[2.5]" />
              </button>
            </div>

            {/* Correct Photo */}
            <div className="mt-5">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-[8px] border-2 border-[#23641a] bg-[#ddf3c8] px-3 py-0.5 font-kid text-[14px] font-bold text-[#23641a]">
                <Check className="h-4 w-4 stroke-[3]" />
                <span>Foto Benar</span>
              </div>

              <div className="flex h-[240px] w-full items-center justify-center overflow-hidden rounded-[14px] border-[3px] border-[#3a2316] bg-[#ddf0ea]">
                {selectedChapter.findingImageUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={selectedChapter.findingImageUrl}
                    alt={selectedChapter.targetObjectName}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="font-kid text-[16px] font-bold text-[#6b5138]">
                    Belum ada foto yang cocok.
                  </span>
                )}
              </div>
            </div>

            {/* Up to 5 Most Recent Failed Photos */}
            <div className="mt-6">
              <h3 className="font-display text-[20px] text-[#3a2316]">
                Foto Percobaan Salah ({modalFailedPhotos.length} terbaru)
              </h3>

              {modalFailedPhotos.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {modalFailedPhotos.map((url, i) => (
                    <div
                      key={i}
                      className="rounded-[10px] border-[3px] border-[#3a2316] bg-white p-2 shadow-[0_3px_0_#3a2316]"
                    >
                      <div className="h-[110px] w-full overflow-hidden rounded-[6px] border-2 border-[#c75f1b] bg-[#ffe0c2]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`Percobaan gagal ${i + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <p className="mt-1.5 text-center font-kid text-[13px] font-bold text-[#97380b]">
                        Salah #{i + 1}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-[12px] border-2 border-dashed border-[#a98f62] bg-white/70 px-4 py-3 font-kid text-[15px] text-[#6b5138]">
                  {modalFailedCount === 0
                    ? "Langsung ketemu tanpa foto gagal!"
                    : "Foto gagal tidak tersimpan karena pengaturan 'Simpan Foto Gagal' dimatikan."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3b. Konfirmasi hapus cerita modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hapus-cerita-title"
          onClick={() => {
            cancelHold();
            setConfirmOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2316]/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[460px] rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-7 shadow-[0_8px_0_#3a2316]"
          >
            {/* Red Push-pin */}
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
            />

            <div className="flex items-start justify-between gap-4">
              <h2
                id="hapus-cerita-title"
                className="font-display text-[28px] leading-tight text-[#3a2316]"
              >
                Hapus cerita {story.characterName}?
              </h2>
              <button
                type="button"
                onClick={() => {
                  cancelHold();
                  setConfirmOpen(false);
                }}
                aria-label="Tutup"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96]"
              >
                <X className="h-5 w-5 stroke-[2.5]" />
              </button>
            </div>

            <p className="mt-3 font-kid text-[16px] leading-[1.45] text-[#3a2316]">
              Teks cerita, hasil baca, dan {story.totalChapters} foto temuan
              akan hilang. Ini tidak bisa dibatalkan.
            </p>

            {/* Hold 3 Seconds Button */}
            <div className="mt-5 space-y-3">
              <button
                type="button"
                disabled={deleting}
                {...holdButtonProps}
                className="relative flex h-[56px] w-full touch-none select-none items-center justify-center overflow-hidden rounded-[14px] border-[3px] border-[#3a2316] bg-[#c93a28] pb-0.5 font-display text-[20px] text-white shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#8f2418]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 bg-[#7a1d12]/60 transition-[width] duration-75"
                  style={{ width: `${holdProgress}%` }}
                />
                <span className="relative z-10">
                  {deleting
                    ? "Menghapus..."
                    : holdProgress > 0
                      ? `Menahan... ${Math.ceil(((100 - holdProgress) / 100) * 3)} dtk`
                      : "Tahan 3 detik untuk menghapus"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  cancelHold();
                  setConfirmOpen(false);
                }}
                className="flex h-[52px] w-full items-center justify-center rounded-[14px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 font-display text-[19px] text-[#3a2316] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#e3cb96]"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
