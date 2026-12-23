"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Camera, BookOpen, ChevronRight } from "lucide-react";
import { PlayHeader } from "@/components/play/PlayHeader";
import type { ChildProfile, Story } from "@/types/doodledo";

export default function PlayHomePage() {
  const [loading, setLoading] = useState(true);
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [unmasteredCount, setUnmasteredCount] = useState(0);

  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/child/session");
      if (res.ok) {
        const data = (await res.json()) as {
          child: ChildProfile;
          stories: Story[];
          unmasteredWordCount: number;
        };
        setChild(data.child);
        setStories(data.stories);
        setUnmasteredCount(data.unmasteredWordCount);
      } else {
        setChild(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/child/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Kode tidak valid.");
        return;
      }
      await loadSession();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-zinc-500">
        Loading...
      </div>
    );
  }

  // Onboarding: Pairing Code 6 Digit
  if (!child) {
    return (
      <main className="flex flex-1 flex-col justify-between p-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm font-semibold text-zinc-900">
            Doodledo
          </Link>
          <Link href="/parent" className="text-xs text-zinc-500 underline">
            Parent Portal
          </Link>
        </div>

        <form onSubmit={handlePair} className="my-auto space-y-5">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-900">
              Pairing Code
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              Masukkan 6 digit kode dari Parent Portal.
            </p>
          </div>

          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-4 text-center font-mono text-3xl tracking-[0.4em] text-zinc-900 outline-none focus:border-zinc-900"
            autoFocus
          />

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={code.length !== 6 || submitting}
            className="w-full rounded-xl bg-zinc-900 py-3.5 text-base font-medium text-white disabled:opacity-40"
          >
            {submitting ? "Memeriksa..." : "Masuk"}
          </button>

          <button
            type="button"
            onClick={() => setCode("123456")}
            className="w-full text-center text-xs text-zinc-500 underline"
          >
            Isi Demo Code (123456)
          </button>
        </form>

        <div className="h-4" />
      </main>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <PlayHeader title={`Halo, ${child.nickname}`} unmasteredCount={unmasteredCount} />

      <main className="flex-1 space-y-5 p-4">
        <Link
          href="/play/scan"
          className="flex items-center justify-between rounded-xl border-2 border-zinc-900 bg-zinc-900 p-5 text-white"
        >
          <div className="flex items-center gap-3">
            <Camera className="h-6 w-6" />
            <div>
              <div className="text-base font-semibold">Scan Karakter</div>
              <div className="text-xs text-zinc-300">Foto gambar kertas</div>
            </div>
          </div>
          <ChevronRight className="h-5 w-5" />
        </Link>

        <Link
          href="/play/practice"
          className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4"
        >
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-zinc-700" />
            <div>
              <div className="text-sm font-semibold text-zinc-900">
                Kata Perlu Latihan
              </div>
              <div className="text-xs text-zinc-500">
                {unmasteredCount > 0 ? `${unmasteredCount} kata` : "Semua sudah bisa"}
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </Link>

        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Cerita
          </h2>

          {stories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
              Belum ada cerita.
            </div>
          ) : (
            <div className="space-y-2">
              {stories.map((story) => (
                <Link
                  key={story.id}
                  href={`/play/story/${story.id}`}
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 hover:border-zinc-400"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={story.characterImageUrl}
                    alt={story.characterName}
                    className="h-12 w-12 rounded-lg border border-zinc-100 bg-zinc-50 object-contain p-1"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-zinc-900">
                      {story.title}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {story.characterName} · {story.completedChapters}/{story.totalChapters} bab
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-400" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
