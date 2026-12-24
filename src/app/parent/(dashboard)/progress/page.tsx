"use client";

import { Check } from "lucide-react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";

export default function ParentProgressPage() {
  const { data } = useParentWorkspace();
  if (!data) return null;

  const { summary, practiceWords, children } = data;
  const childName = children[0]?.nickname ?? "Anak";
  const needPractice = practiceWords.filter((w) => !w.mastered);
  const mastered = practiceWords.filter((w) => w.mastered);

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
            ) : (
              <ul className="mt-4 divide-y-2 divide-[#e9dcb8]">
                {needPractice.map((item) => (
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

          {needPractice.length > 0 && (
            <p className="mt-5 font-kid text-[15px] leading-[1.45] text-[#6b5138]">
              Coba ucapkan satu kata pelan-pelan bersama anak sebelum tidur.
            </p>
          )}
        </section>

        {/* Kata Sudah Bisa */}
        <section className="rounded-[20px] border-4 border-[#3a2316] bg-white p-7 shadow-[0_6px_0_#3a2316]">
          <h2 className="font-display text-[26px] leading-none text-[#3a2316]">
            Kata Sudah Bisa
          </h2>

          {mastered.length === 0 ? (
            <p className="mt-5 font-kid text-[16px] text-[#6b5138]">
              Belum ada kata yang selesai dilatih.
            </p>
          ) : (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {mastered.map((item) => (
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
        </section>
      </div>
    </div>
  );
}
