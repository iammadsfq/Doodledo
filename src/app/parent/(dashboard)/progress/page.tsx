"use client";

import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";

export default function ParentProgressPage() {
  const { data } = useParentWorkspace();
  if (!data) return null;

  const { summary, practiceWords } = data;
  const needPractice = practiceWords.filter((w) => !w.mastered);
  const mastered = practiceWords.filter((w) => w.mastered);

  return (
    <div className="space-y-6">
      <h1 className="text-base font-semibold text-zinc-900">Progres Baca</h1>

      <section className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-xs text-zinc-500">Bab Selesai</div>
          <div className="mt-1 text-2xl font-semibold text-zinc-900">
            {summary.completedChapters}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-xs text-zinc-500">Akurasi Baca</div>
          <div className="mt-1 text-2xl font-semibold text-zinc-900">
            {summary.readingAccuracyAvg}%
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-xs text-zinc-500">Akurasi Treasure Hunt</div>
          <div className="mt-1 text-2xl font-semibold text-zinc-900">
            {summary.huntAccuracyAvg}%
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-xs text-zinc-500">Kata Dikuasai</div>
          <div className="mt-1 text-2xl font-semibold text-zinc-900">
            {summary.wordsMastered}
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-zinc-900">
            Perlu Latihan ({needPractice.length})
          </h2>

          {needPractice.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">
              Tidak ada kata tertunda.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-100">
              {needPractice.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between py-2 text-sm"
                >
                  <span className="font-medium text-zinc-900">{item.word}</span>
                  <span className="text-xs text-zinc-500">
                    {item.missCount}x diulang
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-zinc-900">
            Sudah Bisa ({mastered.length})
          </h2>

          {mastered.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">Belum ada kata selesai.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {mastered.map((item) => (
                <span
                  key={item.id}
                  className="rounded-full bg-[var(--ok-bg)] px-3 py-1 text-xs font-medium text-[var(--ok-fg)]"
                >
                  {item.word}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
