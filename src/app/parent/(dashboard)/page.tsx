"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";

const FRAME_COLORS = ["bg-[#2e4a7d]", "bg-[#8fd3c8]", "bg-[#9575df]"];
const CARD_TILTS = ["-rotate-[0.7deg]", "rotate-[0.5deg]", "-rotate-[0.4deg]"];
const STORIES_PER_PAGE = 3;

export default function ParentGalleryPage() {
  const { data } = useParentWorkspace();
  const [page, setPage] = useState(1);

  if (!data) return null;

  const { stories, children } = data;
  const activeChild = children[0];
  const childName = activeChild?.nickname ?? "Anak";

  const totalCompletedChapters = stories.reduce(
    (sum, s) => sum + s.completedChapters,
    0
  );

  const totalPages = Math.max(1, Math.ceil(stories.length / STORIES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const visibleStories = stories.slice(
    (safePage - 1) * STORIES_PER_PAGE,
    safePage * STORIES_PER_PAGE
  );

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-[36px] leading-none text-[#3a2316]">
          Cerita {childName}
        </h1>

        {stories.length > STORIES_PER_PAGE && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Halaman sebelumnya"
              className="flex h-[42px] w-[42px] items-center justify-center rounded-[12px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px] disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5 stroke-[2.5]" />
            </button>
            <span className="rounded-[12px] border-[3px] border-[#3a2316] bg-[#fff7e3] px-3.5 py-1.5 font-kid text-[15px] font-bold text-[#3a2316]">
              Halaman {safePage} dari {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Halaman berikutnya"
              className="flex h-[42px] w-[42px] items-center justify-center rounded-[12px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px] disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5 stroke-[2.5]" />
            </button>
          </div>
        )}
      </div>

      {/* 2b. Belum ada cerita */}
      {stories.length === 0 ? (
        <section className="flex flex-col items-center justify-between gap-8 rounded-[20px] border-4 border-[#3a2316] bg-white p-8 shadow-[0_6px_0_#3a2316] md:flex-row md:px-10 md:py-10">
          <div className="max-w-[540px] space-y-6">
            <h2 className="font-display text-[28px] leading-[1.2] text-[#3a2316]">
              Belum ada cerita. Hubungkan HP anak dulu, yuk.
            </h2>

            <ol className="space-y-4">
              <li className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[3px] border-[#3a2316] bg-[#ffc83d] font-display text-[20px] text-[#3a2316]">
                  1
                </span>
                <div>
                  <div className="font-kid text-[18px] font-bold text-[#3a2316]">
                    Tekan Salin Link Anak
                  </div>
                  <p className="font-kid text-[16px] text-[#6b5138]">
                    Kirim tautannya ke HP yang dipakai anak.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[3px] border-[#3a2316] bg-[#ffc83d] font-display text-[20px] text-[#3a2316]">
                  2
                </span>
                <div>
                  <div className="font-kid text-[18px] font-bold text-[#3a2316]">
                    Buka tautan di HP anak
                  </div>
                  <p className="font-kid text-[16px] text-[#6b5138]">
                    Pilih Aplikasi Anak.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[3px] border-[#3a2316] bg-[#ffc83d] font-display text-[20px] text-[#3a2316]">
                  3
                </span>
                <div>
                  <div className="font-kid text-[18px] font-bold text-[#3a2316]">
                    Masukkan 6 angka kode
                  </div>
                  <p className="font-kid text-[16px] text-[#6b5138]">
                    Kodenya ada di bagian atas halaman ini.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <div className="flex h-[210px] w-[210px] shrink-0 items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/gigo-mascot.svg"
              alt="Gigo"
              className="h-full w-full object-contain"
            />
          </div>
        </section>
      ) : (
        <>
          {/* 3 Colorful Summary Cards */}
          <section className="grid gap-5 sm:grid-cols-3">
            <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] px-6 py-5 shadow-[0_5px_0_#3a2316]">
              <div className="font-display text-[44px] leading-none text-[#3a2316]">
                {stories.length}
              </div>
              <div className="mt-1.5 font-kid text-[17px] font-bold text-[#3a2316]">
                Cerita dibuat
              </div>
            </div>

            <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#8fd3c8] px-6 py-5 shadow-[0_5px_0_#3a2316]">
              <div className="font-display text-[44px] leading-none text-[#3a2316]">
                {totalCompletedChapters}
              </div>
              <div className="mt-1.5 font-kid text-[17px] font-bold text-[#3a2316]">
                Bab selesai
              </div>
            </div>

            <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-5 shadow-[0_5px_0_#3a2316]">
              <div className="font-display text-[44px] leading-none text-[#3a2316]">
                {data.summary.readingAccuracyAvg > 0
                  ? `${data.summary.readingAccuracyAvg}%`
                  : "—"}
              </div>
              <div className="mt-1.5 font-kid text-[17px] font-bold text-[#3a2316]">
                Rata-rata akurasi baca
              </div>
            </div>
          </section>

          {/* Polaroid Story Cards Grid */}
          <section className="grid gap-6 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {visibleStories.map((story, idx) => {
              const globalIdx = (safePage - 1) * STORIES_PER_PAGE + idx;
              const frameBg = FRAME_COLORS[globalIdx % FRAME_COLORS.length];
              const tiltClass = CARD_TILTS[globalIdx % CARD_TILTS.length];
              const totalDots = Math.max(story.totalChapters, 5);

              return (
                <Link
                  key={story.id}
                  href={`/parent/stories/${story.id}`}
                  className={`group relative flex flex-col rounded-[14px] border-4 border-[#3a2316] bg-[#fff7e3] p-4 shadow-[0_6px_0_#3a2316] transition-transform hover:-translate-y-1 ${tiltClass}`}
                >
                  {/* Red Push-pin */}
                  <span
                    aria-hidden="true"
                    className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
                  />

                  {/* Character Frame */}
                  <div
                    className={`flex h-[220px] w-full items-center justify-center rounded-[8px] border-[3px] border-[#3a2316] p-4 ${frameBg}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={story.characterImageUrl}
                      alt={story.characterName}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>

                  {/* Story Meta */}
                  <div className="mt-4 flex flex-1 flex-col justify-between">
                    <h2 className="font-display text-[23px] leading-[1.2] text-[#3a2316]">
                      {story.title}
                    </h2>

                    <div className="mt-4 space-y-2">
                      <p className="font-kid text-[15px] text-[#6b5138]">
                        {new Date(story.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </p>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1">
                            {Array.from({ length: totalDots }, (_, dotIdx) => (
                              <span
                                key={dotIdx}
                                className={`h-3.5 w-3.5 rounded-full border-[2.5px] border-[#3a2316] ${
                                  dotIdx < story.completedChapters
                                    ? "bg-[#74c947]"
                                    : "bg-[#fff7e3]"
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-kid text-[15px] font-bold text-[#3a2316]">
                            {story.completedChapters} dari {story.totalChapters}{" "}
                            bab
                          </span>
                        </div>

                        {story.readingAccuracyAvg !== null && (
                          <span className="shrink-0 rounded-[8px] bg-[#ddf3c8] px-2.5 py-0.5 font-kid text-[15px] font-bold text-[#23641a]">
                            {story.readingAccuracyAvg}% tepat
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
