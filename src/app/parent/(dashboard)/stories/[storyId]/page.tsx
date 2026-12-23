"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";
import { ParentalGate } from "@/components/shared/ParentalGate";
import { ARCHETYPE_LABELS } from "@/lib/motion/archetypes";

export default function ParentStoryDetailPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const router = useRouter();
  const { data, refresh } = useParentWorkspace();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const story = data?.stories.find((s) => s.id === Number(storyId));

  if (!data) return null;
  if (!story) {
    return (
      <div className="space-y-3">
        <Link href="/parent" className="text-xs text-zinc-500 underline">
          ← Gallery
        </Link>
        <p className="text-sm text-zinc-600">Cerita tidak ditemukan.</p>
      </div>
    );
  }

  const handleDelete = async () => {
    await fetch(`/api/parent/stories/${story.id}`, { method: "DELETE" });
    await refresh();
    router.push("/parent");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/parent"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Gallery</span>
        </Link>

        <button
          type="button"
          onClick={() => setConfirmDelete((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Hapus Cerita</span>
        </button>
      </div>

      {confirmDelete && (
        <div className="max-w-sm">
          <ParentalGate
            label="Konfirmasi Hapus Cerita"
            mode="hold"
            variant="danger"
            onUnlock={handleDelete}
          />
        </div>
      )}

      {/* Story Header Card */}
      <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={story.characterImageUrl}
            alt={story.characterName}
            className="max-h-full max-w-full object-contain"
          />
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-zinc-900">{story.title}</h1>
          <div className="flex flex-wrap gap-2 text-xs text-zinc-500">
            <span>Tokoh: {story.characterName}</span>
            <span>·</span>
            <span>Jenis: {story.characterType}</span>
            <span>·</span>
            <span>Gerak: {ARCHETYPE_LABELS[story.motionArchetype]}</span>
            <span>·</span>
            <span>
              {story.completedChapters}/{story.totalChapters} bab
            </span>
          </div>
        </div>
      </div>

      {/* Chronological Chapters + Finding Photos */}
      <section className="space-y-3">
        {(story.chapters ?? []).map((ch) => (
          <div
            key={ch.id}
            className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-5 sm:grid-cols-[1fr_180px]"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span className="font-semibold text-zinc-900">
                  Bab {ch.chapterNumber}
                </span>
                <span>
                  Baca: {ch.readAccuracy !== null ? `${ch.readAccuracy}%` : "-"} ·
                  Target: {ch.targetObjectName}
                </span>
              </div>

              {ch.readWordResults.length > 0 ? (
                <div className="flex flex-wrap gap-1 text-sm">
                  {ch.readWordResults.map((w, i) => (
                    <span
                      key={`${w.word}-${i}`}
                      className={`rounded px-1.5 py-0.5 ${
                        w.status === "correct"
                          ? "bg-[var(--ok-bg)] text-[var(--ok-fg)]"
                          : "bg-[var(--err-bg)] text-[var(--err-fg)]"
                      }`}
                    >
                      {w.word}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-zinc-800">{ch.storyText}</p>
              )}
            </div>

            <div className="flex h-32 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
              {ch.findingImageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={ch.findingImageUrl}
                  alt={ch.targetObjectName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xs text-zinc-400">
                  {ch.huntPassed ? "Valid (tanpa foto)" : "Belum ditemukan"}
                </span>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
