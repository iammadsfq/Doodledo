"use client";

import Link from "next/link";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";

export default function ParentGalleryPage() {
  const { data } = useParentWorkspace();
  if (!data) return null;

  const { stories, summary } = data;

  return (
    <div className="space-y-6">
      {/* 3-Metric Summary Strip */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-xs text-zinc-500">Cerita Selesai</div>
          <div className="mt-1 text-2xl font-semibold text-zinc-900">
            {summary.completedStories}
            <span className="ml-1 text-xs font-normal text-zinc-500">
              / {summary.totalStories}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="text-xs text-zinc-500">Akurasi Baca</div>
          <div className="mt-1 text-2xl font-semibold text-zinc-900">
            {summary.readingAccuracyAvg}%
          </div>
        </div>

        <Link
          href="/parent/progress"
          className="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-400"
        >
          <div className="text-xs text-zinc-500">Kata Perlu Latihan</div>
          <div className="mt-1 text-2xl font-semibold text-zinc-900">
            {summary.wordsNeedPractice}
          </div>
        </Link>
      </section>

      {/* Gallery Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-base font-semibold text-zinc-900">
            Story Gallery
          </h1>
          <Link
            href="/play"
            className="text-xs text-zinc-500 underline hover:text-zinc-900"
          >
            Open Child App →
          </Link>
        </div>

        {stories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
            <p className="text-sm font-medium text-zinc-800">
              Belum ada cerita.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Masukkan Pairing Code di Child App untuk mulai scan karakter.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((story) => (
              <Link
                key={story.id}
                href={`/parent/stories/${story.id}`}
                className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition hover:border-zinc-400"
              >
                <div className="flex h-40 items-center justify-center border-b border-zinc-100 bg-zinc-50 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={story.characterImageUrl}
                    alt={story.characterName}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-zinc-900">
                      {story.title}
                    </h2>
                    <span className="shrink-0 rounded border border-zinc-200 px-1.5 py-0.5 text-[11px] text-zinc-600">
                      {story.completedChapters}/{story.totalChapters} bab
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span>
                      {new Date(story.createdAt).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                      })}
                    </span>
                    <span>
                      Baca:{" "}
                      {story.readingAccuracyAvg !== null
                        ? `${story.readingAccuracyAvg}%`
                        : "-"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
