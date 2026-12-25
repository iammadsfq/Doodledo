"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Trash2, X } from "lucide-react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";
import { normalizeWord } from "@/lib/speech/evaluator";

const CHAPTER_STAGES: Record<number, string> = {
  1: "Orientasi",
  2: "Komplikasi",
  3: "Eskalasi",
  4: "Klimaks",
  5: "Resolusi",
};

const HOLD_DURATION_MS = 3000;

export default function ParentStoryDetailPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const router = useRouter();
  const { data, refresh } = useParentWorkspace();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const story = data?.stories.find((s) => s.id === Number(storyId));

  useEffect(() => {
    return () => {
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    };
  }, []);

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

  const executeDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/parent/stories/${story.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setDeleteError("Gagal menghapus cerita. Coba lagi.");
        return;
      }
      await refresh();
      router.push("/parent");
    } catch {
      setDeleteError("Koneksi terputus. Coba lagi.");
    } finally {
      setDeleting(false);
      setHoldProgress(0);
    }
  };

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (deleting) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    setDeleteError(null);
    if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    holdStartRef.current = performance.now();
    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const pct = Math.min(
        100,
        ((now - holdStartRef.current) / HOLD_DURATION_MS) * 100
      );
      setHoldProgress(pct);
      if (pct >= 100) {
        holdStartRef.current = null;
        holdRafRef.current = null;
        activePointerIdRef.current = null;
        void executeDelete();
      } else {
        holdRafRef.current = requestAnimationFrame(tick);
      }
    };
    holdRafRef.current = requestAnimationFrame(tick);
  };

  const cancelHold = (e?: React.PointerEvent<HTMLButtonElement>) => {
    if (
      e &&
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    activePointerIdRef.current = null;
    holdStartRef.current = null;
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setHoldProgress(0);
  };

  const formattedDate = new Date(story.createdAt).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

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
          const clueWordSet = new Set(
            ch.clueHighlight
              .trim()
              .split(/\s+/)
              .map(normalizeWord)
              .filter(Boolean)
          );
          const stageLabel =
            CHAPTER_STAGES[ch.chapterNumber] ?? `Bab ${ch.chapterNumber}`;
          const tiltClass = idx % 2 === 0 ? "-rotate-1" : "rotate-1";

          return (
            <article
              key={ch.id}
              className="grid gap-6 p-6 md:grid-cols-[1fr_210px] md:items-center md:p-7"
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

                {ch.readWordResults.length > 0 ? (
                  <p className="flex flex-wrap gap-x-1.5 gap-y-1.5 font-kid text-[18px] leading-[1.6] text-[#23641a]">
                    {ch.readWordResults.map((w, i) => {
                      const isClue = clueWordSet.has(w.normalized);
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
                      return <span key={`${w.word}-${i}`}>{w.word}</span>;
                    })}
                  </p>
                ) : (
                  <p className="font-kid text-[18px] leading-[1.6] text-[#3a2316]">
                    {ch.storyText}
                  </p>
                )}
              </div>

              {/* Finding Photo Polaroid */}
              <div
                className={`rounded-[10px] border-[3px] border-[#3a2316] bg-[#fff7e3] p-2.5 shadow-[0_4px_0_#3a2316] ${tiltClass}`}
              >
                <div className="flex h-[128px] w-full items-center justify-center overflow-hidden rounded-[4px] border-2 border-[#3a2316] bg-[#ddf0ea]">
                  {ch.findingImageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={ch.findingImageUrl}
                      alt={ch.targetObjectName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="px-3 text-center font-kid text-xs font-bold text-[#6b5138]">
                      {ch.huntPassed ? "Valid (tanpa foto)" : "Belum ditemukan"}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-center font-kid text-[15px] font-bold capitalize text-[#3a2316]">
                  {ch.targetObjectName}
                </p>
              </div>
            </article>
          );
        })}
      </section>

      {/* 3b. Konfirmasi hapus cerita modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hapus-cerita-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2316]/55 p-4"
        >
          <div className="relative w-full max-w-[460px] rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-7 shadow-[0_8px_0_#3a2316]">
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
            {deleteError && (
              <p className="mt-2 font-kid text-[15px] font-bold text-[#a62819]">
                {deleteError}
              </p>
            )}

            {/* Hold 3 Seconds Button */}
            <div className="mt-5 space-y-3">
              <button
                type="button"
                disabled={deleting}
                onPointerDown={startHold}
                onPointerUp={cancelHold}
                onPointerCancel={cancelHold}
                onLostPointerCapture={cancelHold}
                onContextMenu={(e) => e.preventDefault()}
                style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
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
