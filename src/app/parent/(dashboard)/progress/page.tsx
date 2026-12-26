"use client";

import { useState } from "react";
import { Check, Search } from "lucide-react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";

const INITIAL_PRACTICE_COUNT = 3;
const INITIAL_MASTERED_COUNT = 9;

export default function ParentProgressPage() {
  const { data } = useParentWorkspace();

  const [practiceQuery, setPracticeQuery] = useState("");
  const [showAllPractice, setShowAllPractice] = useState(false);

  const [masteredQuery, setMasteredQuery] = useState("");
  const [showAllMastered, setShowAllMastered] = useState(false);

  if (!data) return null;

  const { summary, practiceWords, children } = data;
  const childName = children[0]?.nickname ?? "Anak";
  const needPractice = practiceWords.filter((w) => !w.mastered);
  const mastered = practiceWords.filter((w) => w.mastered);

  const normPracticeQuery = practiceQuery.trim().toLowerCase();
  const filteredPractice = normPracticeQuery
    ? needPractice.filter((w) =>
        w.word.toLowerCase().includes(normPracticeQuery)
      )
    : needPractice;
  const visiblePractice = showAllPractice
    ? filteredPractice
    : filteredPractice.slice(0, INITIAL_PRACTICE_COUNT);
  const remainingPractice = Math.max(
    0,
    filteredPractice.length - INITIAL_PRACTICE_COUNT
  );

  const normMasteredQuery = masteredQuery.trim().toLowerCase();
  const filteredMastered = normMasteredQuery
    ? mastered.filter((w) => w.word.toLowerCase().includes(normMasteredQuery))
    : mastered;
  const visibleMastered = showAllMastered
    ? filteredMastered
    : filteredMastered.slice(0, INITIAL_MASTERED_COUNT);
  const remainingMastered = Math.max(
    0,
    filteredMastered.length - INITIAL_MASTERED_COUNT
  );

  return (
    <div className="space-y-7">
      <h1 className="font-display text-[36px] leading-none text-[#3a2316]">
        Progres baca {childName}
      </h1>

      {/* 4 Colorful Metric Cards */}
      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] px-6 py-5 shadow-[0_5px_0_#3a2316]">
          <div className="font-display text-[42px] leading-none text-[#3a2316]">
            {summary.completedChapters}
          </div>
          <div className="mt-2 font-kid text-[17px] font-bold text-[#3a2316]">
            Bab Selesai
          </div>
          <div className="font-kid text-[14px] text-[#3a2316]/80">
            dari {summary.totalStories} cerita
          </div>
        </div>

        <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#8fd3c8] px-6 py-5 shadow-[0_5px_0_#3a2316]">
          <div className="font-display text-[42px] leading-none text-[#3a2316]">
            {summary.readingAccuracyAvg}%
          </div>
          <div className="mt-2 font-kid text-[17px] font-bold text-[#3a2316]">
            Akurasi Baca
          </div>
          <div className="font-kid text-[14px] text-[#3a2316]/80">
            kata yang dibaca tepat
          </div>
        </div>

        <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-5 shadow-[0_5px_0_#3a2316]">
          <div className="font-display text-[42px] leading-none text-[#3a2316]">
            {summary.huntAccuracyAvg}%
          </div>
          <div className="mt-2 font-kid text-[17px] font-bold text-[#3a2316]">
            Akurasi Cari Benda
          </div>
          <div className="font-kid text-[14px] text-[#6b5138]">
            foto temuan cocok
          </div>
        </div>

        <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#ddf3c8] px-6 py-5 shadow-[0_5px_0_#3a2316]">
          <div className="font-display text-[42px] leading-none text-[#3a2316]">
            {summary.wordsMastered}
          </div>
          <div className="mt-2 font-kid text-[17px] font-bold text-[#3a2316]">
            Kata Dikuasai
          </div>
          <div className="font-kid text-[14px] text-[#23641a]">
            lewat latihan
          </div>
        </div>
      </section>

      {/* Two Word Panels */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Kata Perlu Latihan */}
        <section className="flex flex-col justify-between rounded-[20px] border-4 border-[#3a2316] bg-white p-7 shadow-[0_6px_0_#3a2316]">
          <div>
            <h2 className="font-display text-[26px] leading-none text-[#3a2316]">
              Kata Perlu Latihan
            </h2>

            {needPractice.length > 0 && (
              <div className="relative mt-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b5138]" />
                <input
                  type="search"
                  value={practiceQuery}
                  onChange={(e) => setPracticeQuery(e.target.value)}
                  placeholder="Cari kata perlu latihan..."
                  className="h-[42px] w-full rounded-[12px] border-[2.5px] border-[#3a2316] bg-[#fff7e3] pl-9 pr-3 font-kid text-[15px] text-[#3a2316] placeholder:text-[#6b5138]/70 outline-none focus:border-[#2e4a7d]"
                />
              </div>
            )}

            {/* 4b. Tidak ada kata tertunda */}
            {needPractice.length === 0 ? (
              <div className="mt-6 flex items-center gap-5 py-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/kid/gigo-mascot.svg"
                  alt="Gigo"
                  className="h-[104px] w-[104px] shrink-0 object-contain"
                />
                <p className="font-kid text-[19px] font-bold leading-[1.45] text-[#3a2316]">
                  Semua kata sudah dikuasai. Hebat, {childName}!
                </p>
              </div>
            ) : filteredPractice.length === 0 ? (
              <p className="mt-5 font-kid text-[16px] text-[#6b5138]">
                Tidak ada kata yang cocok dengan &ldquo;{practiceQuery}&rdquo;.
              </p>
            ) : (
              <ul
                className={`mt-4 divide-y-2 divide-[#e9dcb8] ${
                  showAllPractice ? "max-h-[300px] overflow-y-auto pr-1" : ""
                }`}
              >
                {visiblePractice.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between py-3.5"
                  >
                    <span className="font-kid text-[20px] font-bold text-[#3a2316]">
                      {item.word}
                    </span>
                    <span className="rounded-[8px] bg-[#ffe0c2] px-3 py-1 font-kid text-[15px] font-bold text-[#97380b]">
                      diulang {item.missCount} kali
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {filteredPractice.length > INITIAL_PRACTICE_COUNT && (
            <button
              type="button"
              onClick={() => setShowAllPractice((v) => !v)}
              className="mt-4 w-fit font-kid text-[16px] font-bold text-[#6b3d22] underline hover:text-[#3a2316]"
            >
              {showAllPractice
                ? "Tampilkan lebih sedikit"
                : `Lihat ${remainingPractice} lainnya`}
            </button>
          )}
        </section>

        {/* Kata Sudah Bisa */}
        <section className="flex flex-col justify-between rounded-[20px] border-4 border-[#3a2316] bg-white p-7 shadow-[0_6px_0_#3a2316]">
          <div>
            <h2 className="font-display text-[26px] leading-none text-[#3a2316]">
              Kata Sudah Bisa
            </h2>

            {mastered.length > 0 && (
              <div className="relative mt-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b5138]" />
                <input
                  type="search"
                  value={masteredQuery}
                  onChange={(e) => setMasteredQuery(e.target.value)}
                  placeholder="Cari kata sudah bisa..."
                  className="h-[42px] w-full rounded-[12px] border-[2.5px] border-[#3a2316] bg-[#fff7e3] pl-9 pr-3 font-kid text-[15px] text-[#3a2316] placeholder:text-[#6b5138]/70 outline-none focus:border-[#2e4a7d]"
                />
              </div>
            )}

            {mastered.length === 0 ? (
              <p className="mt-5 font-kid text-[16px] text-[#6b5138]">
                Belum ada kata yang selesai dilatih.
              </p>
            ) : filteredMastered.length === 0 ? (
              <p className="mt-5 font-kid text-[16px] text-[#6b5138]">
                Tidak ada kata yang cocok dengan &ldquo;{masteredQuery}&rdquo;.
              </p>
            ) : (
              <div
                className={`mt-5 flex flex-wrap gap-2.5 ${
                  showAllMastered ? "max-h-[300px] overflow-y-auto pr-1" : ""
                }`}
              >
                {visibleMastered.map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1.5 rounded-[12px] border-[2.5px] border-[#23641a] bg-[#ddf3c8] px-3.5 py-1.5 font-kid text-[17px] font-bold text-[#23641a]"
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                    <span>{item.word}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {filteredMastered.length > INITIAL_MASTERED_COUNT && (
            <button
              type="button"
              onClick={() => setShowAllMastered((v) => !v)}
              className="mt-4 w-fit font-kid text-[16px] font-bold text-[#6b3d22] underline hover:text-[#3a2316]"
            >
              {showAllMastered
                ? "Tampilkan lebih sedikit"
                : `Lihat ${remainingMastered} lainnya`}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
