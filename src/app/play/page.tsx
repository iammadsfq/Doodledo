"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, LogOut, User } from "lucide-react";
import { ParentalGateModal } from "@/components/shared/ParentalGateModal";
import { SoundToggleButton } from "@/components/play/PlaySoundController";
import {
  clearStoryCache,
  prefetchStoryIntoCache,
} from "@/lib/data/story-cache";
import type { ChildProfile, Story } from "@/types/doodledo";

export default function PlayHomePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [unmasteredCount, setUnmasteredCount] = useState(0);

  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parentGateOpen, setParentGateOpen] = useState(false);
  const [loggingOutChild, setLoggingOutChild] = useState(false);
  const [storyPage, setStoryPage] = useState(1);

  const fetchSessionData = useCallback(async () => {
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
        if (data.stories[0]) {
          void prefetchStoryIntoCache(data.stories[0].id);
        }
      } else {
        setChild(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSession = useCallback(async () => {
    setLoading(true);
    await fetchSessionData();
  }, [fetchSessionData]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/child/session")
      .then(async (res) => {
        if (cancelled) return;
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
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submitPairing = useCallback(
    async (codeToSubmit: string) => {
      if (codeToSubmit.length !== 6 || submitting) return;
      setError(null);
      setSubmitting(true);
      try {
        const res = await fetch("/api/child/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: codeToSubmit }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "Kodenya belum cocok. Minta kode baru, ya!");
          return;
        }
        await loadSession();
      } finally {
        setSubmitting(false);
      }
    },
    [loadSession, submitting]
  );

  const handleDigit = useCallback((digit: string) => {
    setError(null);
    setCode((prev) => (prev.length < 6 ? prev + digit : prev));
  }, []);

  const handleBackspace = useCallback(() => {
    setError(null);
    setCode((prev) => prev.slice(0, -1));
  }, []);

  const handleChildLogout = useCallback(async () => {
    if (loggingOutChild) return;
    setLoggingOutChild(true);
    try {
      await fetch("/api/child/session", { method: "DELETE" });
      clearStoryCache();
      setChild(null);
      setStories([]);
      setUnmasteredCount(0);
      setCode("");
      setError(null);
      setParentGateOpen(false);
      router.refresh();
    } finally {
      setLoggingOutChild(false);
    }
  }, [loggingOutChild, router]);

  const handleOpenParentLogin = useCallback(async () => {
    setLoggingOutChild(true);
    try {
      await Promise.all([
        fetch("/api/child/session", { method: "DELETE" }).catch(() => {}),
        fetch("/api/parent/auth", { method: "DELETE" }).catch(() => {}),
      ]);
      clearStoryCache();
      setChild(null);
      setStories([]);
      setUnmasteredCount(0);
      setCode("");
      setError(null);
      setParentGateOpen(false);
      router.push("/parent/login");
    } finally {
      setLoggingOutChild(false);
    }
  }, [router]);

  // Keyboard support for desktop testing
  useEffect(() => {
    if (child || loading) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "0" && e.key <= "9") {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        handleBackspace();
      } else if (e.key === "Enter" && code.length === 6) {
        void submitPairing(code);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [child, loading, code, handleDigit, handleBackspace, submitPairing]);

  if (loading) {
    return (
      <div className="relative flex flex-1 items-center justify-center bg-[#8fd3c8]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative z-10 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-4 font-display text-[24px] text-[#3a2316] shadow-[0_6px_0_#3a2316]">
          Memuat...
        </div>
      </div>
    );
  }

  // 1. Masukkan Kode Orang Tua & 1b. Kode salah
  if (!child) {
    const canSubmit = code.length === 6 && !submitting;
    const digits = Array.from({ length: 6 }, (_, i) => code[i] ?? "");

    return (
      <main className="relative flex flex-1 flex-col justify-between px-[22px] pb-[26px] pt-[18px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        {/* Top Navigation Row (Back to Pilih Peran + Web Orang Tua shortcut) */}
        <div className="relative z-10 mb-5 flex items-center justify-between">
          <Link
            href="/"
            aria-label="Kembali ke Pilih Peran"
            className="flex h-[50px] w-[50px] items-center justify-center rounded-[14px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 shadow-[0_5px_0_#3a2316,inset_0_-6px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-back.svg"
              alt=""
              className="h-[25px] w-[25px] object-contain"
            />
          </Link>

          <div className="flex items-center gap-2">
            <SoundToggleButton />
            <button
              type="button"
              disabled={loggingOutChild}
              onClick={() => void handleOpenParentLogin()}
              className="flex h-[46px] items-center gap-2 rounded-[14px] border-4 border-[#3a2316] bg-[#fff7e3] px-3.5 pb-0.5 font-display text-[17px] text-[#3a2316] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#e3cb96] transition-transform active:translate-y-[2px] disabled:opacity-60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-parent-user.svg"
                alt=""
                className="h-5 w-5 object-contain"
              />
              <span>Lihat Kode</span>
            </button>
          </div>
        </div>

        {/* Top Cream Card */}
        <section className="relative z-10 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-[18px] pb-[20px] pt-[26px] shadow-[0_6px_0_#3a2316]">
          {/* Red Push-pin */}
          <span
            aria-hidden="true"
            className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
          />

          <h1 className="font-display text-center text-[30px] leading-[1.15] text-[#3a2316]">
            Minta kode ke Ayah
            <br />
            atau Ibu
          </h1>
          <p className="mt-2 font-kid text-center text-[19px] text-[#3a2316]">
            Kodenya ada 6 angka.
          </p>

          {/* 6 Digit Boxes */}
          <div className="mt-4 grid grid-cols-6 gap-[6px]">
            {digits.map((d, idx) => {
              const isFilled = d !== "";
              const isActive = !error && idx === code.length;
              const borderClass = error
                ? "border-[#c75f1b] bg-white"
                : isFilled
                  ? "border-[#3a2316] bg-white"
                  : isActive
                    ? "border-[#2e4a7d] bg-[#f2ddb0]"
                    : "border-[#3a2316] bg-[#f2ddb0]";
              return (
                <div
                  key={idx}
                  className={`flex h-[70px] items-center justify-center rounded-[12px] border-4 font-display text-[34px] text-[#3a2316] transition-colors ${borderClass}`}
                >
                  {d}
                </div>
              );
            })}
          </div>

          {/* 1b. Kode salah alert */}
          {error && (
            <div
              role="alert"
              className="mt-3.5 rounded-[12px] border-[3px] border-[#97380b] bg-[#ffe0c2] px-4 py-2.5 text-center font-kid text-[18px] font-bold leading-[1.35] text-[#97380b]"
            >
              Kodenya belum cocok. Minta kode baru, ya!
            </div>
          )}
        </section>

        {/* Wooden Keypad */}
        <section
          aria-label="Tombol angka"
          className="relative z-10 my-auto mt-5 rounded-[18px] border-4 border-[#3a2316] bg-[#a8663a] p-[16px] shadow-[0_6px_0_#3a2316]"
        >
          <div className="grid grid-cols-3 gap-x-[12px] gap-y-[12px]">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handleDigit(num)}
                className="flex h-[60px] items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] pb-1 font-display text-[30px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#e3cb96] transition-transform active:translate-y-[3px] active:shadow-[0_2px_0_#3a2316,inset_0_-4px_0_0_#e3cb96]"
              >
                {num}
              </button>
            ))}

            {/* Empty left slot on bottom row */}
            <div aria-hidden="true" />

            {/* 0 Button */}
            <button
              type="button"
              onClick={() => handleDigit("0")}
              className="flex h-[60px] items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] pb-1 font-display text-[30px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#e3cb96] transition-transform active:translate-y-[3px] active:shadow-[0_2px_0_#3a2316,inset_0_-4px_0_0_#e3cb96]"
            >
              0
            </button>

            {/* Backspace Button */}
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Hapus satu angka"
              className="flex h-[60px] items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#f2ddb0] pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#cdb27c] transition-transform active:translate-y-[3px] active:shadow-[0_2px_0_#3a2316,inset_0_-4px_0_0_#cdb27c]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-backspace.svg"
                alt=""
                className="h-8 w-8 object-contain"
              />
            </button>
          </div>
        </section>

        {/* Bottom Masuk Button */}
        <div className="relative z-10 mt-5">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void submitPairing(code)}
            className={
              canSubmit
                ? "flex h-[74px] w-full items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[30px] text-[#3a2316] shadow-[0_6px_0_#3a2316,inset_0_-8px_0_0_#4e9c2b] transition-transform active:translate-y-[3px] active:shadow-[0_3px_0_#3a2316,inset_0_-5px_0_0_#4e9c2b]"
                : "flex h-[74px] w-full items-center justify-center rounded-[18px] border-4 border-[#a98f62] bg-[#f2ddb0] pb-1 font-display text-[30px] text-[#6b5138]"
            }
          >
            {submitting ? "Memeriksa..." : "Masuk"}
          </button>
        </div>
      </main>
    );
  }

  // 2. Beranda Anak & 2b. Belum ada cerita & 2c. Paging (Page 1: 1 featured + 2 grid; Page 2+: 4 grid)
  const FIRST_PAGE_SIZE = 3;
  const NEXT_PAGE_SIZE = 4;
  const remainingAfterFirst = Math.max(0, stories.length - FIRST_PAGE_SIZE);
  const totalStoryPages =
    stories.length <= FIRST_PAGE_SIZE
      ? 1
      : 1 + Math.ceil(remainingAfterFirst / NEXT_PAGE_SIZE);
  const safeStoryPage = Math.min(storyPage, totalStoryPages);
  const isFirstPage = safeStoryPage === 1;
  const featuredStory = isFirstPage ? (stories[0] ?? null) : null;
  const otherStories = isFirstPage
    ? stories.slice(1, FIRST_PAGE_SIZE)
    : stories.slice(
        FIRST_PAGE_SIZE + (safeStoryPage - 2) * NEXT_PAGE_SIZE,
        FIRST_PAGE_SIZE + (safeStoryPage - 1) * NEXT_PAGE_SIZE,
      );
  const avatarImage = stories[0]?.characterImageUrl ?? null;

  return (
    <div className="relative flex flex-1 flex-col">
      {/* Illustrated Room Background */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/kid/room-bg.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Wood Top Bar */}
      <header className="relative z-10 flex h-[85px] shrink-0 items-center justify-between gap-3 border-b-[5px] border-[#3a2316] bg-[#6b3d22] px-[18px]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-[54px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border-4 border-[#3a2316] bg-[#ffc83d]">
            {avatarImage && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={avatarImage}
                alt={featuredStory?.characterName ?? child.nickname}
                className="h-[42px] w-[42px] object-contain"
              />
            )}
          </div>
          <h1 className="truncate font-display text-[30px] leading-none text-[#fff7e3]">
            Halo, {child.nickname}!
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SoundToggleButton />
          <button
            type="button"
            onClick={() => setParentGateOpen(true)}
            aria-label="Menu Orang Tua"
            className="flex h-[46px] shrink-0 items-center gap-1.5 rounded-[14px] border-4 border-[#3a2316] bg-[#fff7e3] px-3 pb-0.5 font-display text-[16px] text-[#3a2316] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-lock.svg"
              alt=""
              className="h-5 w-5 object-contain"
            />
            <span>Ortu</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 flex-col gap-5 px-[18px] pb-[22px] pt-[20px]">
        {/* Big Green CTA: Foto Gambar Baru */}
        <Link
          href="/play/scan"
          className="flex h-[126px] w-full items-center gap-4 rounded-[22px] border-4 border-[#3a2316] bg-[#74c947] px-[18px] pb-2 shadow-[0_6px_0_#3a2316,inset_0_-9px_0_0_#4e9c2b] transition-transform active:translate-y-[3px] active:shadow-[0_3px_0_#3a2316,inset_0_-5px_0_0_#4e9c2b]"
        >
          <div className="flex h-[90px] w-[90px] shrink-0 items-center justify-center rounded-full border-4 border-[#3a2316] bg-[#fff7e3]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-camera.svg"
              alt=""
              className="h-[50px] w-[50px] object-contain"
            />
          </div>
          <span className="font-display text-[33px] leading-[1.08] text-[#3a2316]">
            Foto Gambar
            <br />
            Baru
          </span>
        </Link>

        {/* Empty State (2b. Belum ada cerita) */}
        {stories.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-between pt-8">
            <div className="relative w-full rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-7 text-center shadow-[0_6px_0_#3a2316]">
              <span
                aria-hidden="true"
                className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
              />
              <h2 className="font-display text-[28px] leading-[1.2] text-[#3a2316]">
                Belum ada cerita
              </h2>
              <p className="mt-2 font-kid text-[21px] leading-[1.45] text-[#3a2316]">
                Ambil kertas dan krayon.
                <br />
                Gambar tokohmu, lalu foto!
              </p>
            </div>

            <div className="mb-6 mt-6 flex h-[190px] w-[250px] items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/empty-paper-crayon.svg"
                alt="Kertas kosong dan krayon"
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        ) : (
          <>
            {/* Yellow CTA: Latihan Kata */}
            <Link
              href="/play/practice"
              className="relative flex h-[68px] w-full items-center justify-center gap-3 rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[3px] active:shadow-[0_2px_0_#3a2316,inset_0_-4px_0_0_#d99a12]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-book-practice.svg"
                alt=""
                className="h-8 w-8 object-contain"
              />
              <span className="font-display text-[26px] text-[#3a2316]">
                Latihan Kata
              </span>
              {unmasteredCount > 0 && (
                <span className="absolute -right-[6px] -top-[14px] flex h-[40px] min-w-[42px] items-center justify-center rounded-full border-4 border-[#3a2316] bg-[#c93a28] px-2 font-display text-[21px] text-white">
                  {unmasteredCount}
                </span>
              )}
            </Link>

            {/* Dark Wood Ceritaku Shelf */}
            <section className="flex flex-1 flex-col rounded-[20px] border-4 border-[#3a2316] bg-[#6b3d22] p-[14px]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[25px] leading-none text-[#ffc83d]">
                  Ceritaku
                </h2>

                {totalStoryPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeStoryPage <= 1}
                      onClick={() => setStoryPage((p) => Math.max(1, p - 1))}
                      aria-label="Halaman cerita sebelumnya"
                      className="flex h-8 w-8 items-center justify-center rounded-[10px] border-[3px] border-[#3a2316] bg-[#fff7e3] text-[#3a2316] shadow-[0_3px_0_#3a2316] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4 stroke-[3]" />
                    </button>
                    <span className="min-w-[44px] text-center font-display text-[15px] text-[#fff7e3]">
                      {safeStoryPage} / {totalStoryPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeStoryPage >= totalStoryPages}
                      onClick={() =>
                        setStoryPage((p) => Math.min(totalStoryPages, p + 1))
                      }
                      aria-label="Halaman cerita berikutnya"
                      className="flex h-8 w-8 items-center justify-center rounded-[10px] border-[3px] border-[#3a2316] bg-[#fff7e3] text-[#3a2316] shadow-[0_3px_0_#3a2316] disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4 stroke-[3]" />
                    </button>
                  </div>
                )}
              </div>

              {/* Featured Story Card */}
              {featuredStory && (() => {
                const isFeaturedDone =
                  featuredStory.status === "completed" ||
                  featuredStory.completedChapters >= featuredStory.totalChapters;
                return (
                  <Link
                    href={
                      isFeaturedDone
                        ? `/play/story/${featuredStory.id}/completed`
                        : `/play/story/${featuredStory.id}`
                    }
                    className="mt-3 flex min-h-[163px] items-center justify-between gap-3 rounded-[16px] border-4 border-[#3a2316] bg-[#a8663a] p-3 shadow-[0_6px_0_#3a2316] transition-transform active:translate-y-[2px]"
                  >
                    <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
                      <span
                        className={`inline-flex w-fit items-center gap-1 rounded-[8px] border-[3px] border-[#3a2316] px-2.5 py-0.5 font-display text-[18px] leading-none text-[#3a2316] ${
                          isFeaturedDone ? "bg-[#74c947]" : "bg-[#ffc83d]"
                        }`}
                      >
                        {isFeaturedDone ? (
                          <>
                            <Check className="h-4 w-4 stroke-[3]" />
                            <span>Selesai</span>
                          </>
                        ) : (
                          <>
                            Bab{" "}
                            {Math.min(
                              featuredStory.completedChapters + 1,
                              featuredStory.totalChapters
                            )}
                          </>
                        )}
                      </span>

                      <h3 className="mt-2 line-clamp-3 font-display text-[21px] leading-[1.15] text-[#fff7e3]">
                        {featuredStory.title}
                      </h3>

                      <div className="mt-2.5 flex items-center gap-[5px]">
                        {Array.from(
                          { length: Math.max(featuredStory.totalChapters, 5) },
                          (_, idx) => (
                            <span
                              key={idx}
                              className={`h-4 w-4 rounded-full border-[3px] border-[#3a2316] ${
                                idx < featuredStory.completedChapters
                                  ? "bg-[#74c947]"
                                  : "bg-[#fff7e3]"
                              }`}
                            />
                          )
                        )}
                      </div>
                    </div>

                    {/* Polaroid Character Frame */}
                    <div className="relative shrink-0 rotate-3">
                      <div className="flex h-[122px] w-[118px] items-center justify-center rounded-[4px] border-[7px] border-[#fff7e3] bg-[#2e4a7d] shadow-[0_0_0_4px_#3a2316]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={featuredStory.characterImageUrl}
                          alt={featuredStory.characterName}
                          className="h-[92px] w-[92px] object-contain"
                        />
                      </div>
                      {isFeaturedDone && (
                        <span
                          aria-label="Cerita selesai"
                          className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-[#3a2316] bg-[#74c947] text-[#3a2316] shadow-[0_2px_0_#3a2316]"
                        >
                          <Check className="h-4 w-4 stroke-[3.5]" />
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })()}

              {/* Other Stories Grid (2 cards below featured on page 1; 2x2 grid of 4 cards on page 2+) */}
              {otherStories.length > 0 && (
                <div
                  className={`${featuredStory ? "mt-5" : "mt-4"} grid grid-cols-2 gap-3.5 pb-1`}
                >
                  {otherStories.map((story, idx) => {
                    const isEven = idx % 2 === 0;
                    const isDone =
                      story.status === "completed" ||
                      story.completedChapters >= story.totalChapters;
                    return (
                      <Link
                        key={story.id}
                        href={
                          isDone
                            ? `/play/story/${story.id}/completed`
                            : `/play/story/${story.id}`
                        }
                        className={`relative flex flex-col rounded-[8px] border-4 border-[#3a2316] bg-[#fff7e3] p-2 pb-2.5 shadow-[0_5px_0_#3a2316] transition-transform active:translate-y-[2px] ${
                          isEven ? "-rotate-[1.5deg]" : "rotate-[1.2deg]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
                        />
                        {isDone && (
                          <span
                            aria-label="Cerita selesai"
                            className="absolute -right-2 -top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-[#3a2316] bg-[#74c947] text-[#3a2316] shadow-[0_2px_0_#3a2316]"
                          >
                            <Check className="h-4 w-4 stroke-[3.5]" />
                          </span>
                        )}
                        <div
                          className={`flex h-[114px] w-full items-center justify-center rounded-[4px] border-[3px] border-[#3a2316] ${
                            isEven ? "bg-[#8fd3c8]" : "bg-[#2e4a7d]"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={story.characterImageUrl}
                            alt={story.characterName}
                            className="h-[96px] w-[96px] object-contain"
                          />
                        </div>
                        <p className="mt-2 truncate font-kid text-[17px] font-bold leading-[1.2] text-[#3a2316]">
                          {story.title}
                        </p>
                        <div className="mt-1.5 flex items-center gap-[5px]">
                          {Array.from(
                            { length: Math.max(story.totalChapters, 5) },
                            (_, dotIdx) => (
                              <span
                                key={dotIdx}
                                className={`h-3.5 w-3.5 rounded-full border-[3px] border-[#3a2316] ${
                                  dotIdx < story.completedChapters
                                    ? "bg-[#74c947]"
                                    : "bg-[#fff7e3]"
                                }`}
                              />
                            )
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <ParentalGateModal
        open={parentGateOpen}
        title="Khusus Orang Tua"
        subtitle="Jawab hitungan ini untuk keluar akun anak atau membuka Web Orang Tua."
        onClose={() => setParentGateOpen(false)}
      >
        <p className="font-kid text-[15px] leading-[1.4] text-[#6b5138]">
          Pilih tindakan untuk perangkat ini:
        </p>

        <button
          type="button"
          disabled={loggingOutChild}
          onClick={() => void handleChildLogout()}
          className="flex h-[56px] w-full items-center justify-center gap-2 rounded-[14px] border-[3px] border-[#3a2316] bg-[#c93a28] pb-0.5 font-display text-[20px] text-white shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#8f2418] transition-transform active:translate-y-[2px] disabled:opacity-60"
        >
          <LogOut className="h-5 w-5 stroke-[2.5]" />
          <span>
            {loggingOutChild ? "Mengeluarkan..." : "Keluar Akun Anak"}
          </span>
        </button>

        <button
          type="button"
          disabled={loggingOutChild}
          onClick={() => void handleOpenParentLogin()}
          className="flex h-[56px] w-full items-center justify-center gap-2 rounded-[14px] border-[3px] border-[#3a2316] bg-[#74c947] pb-0.5 font-display text-[20px] text-[#3a2316] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#4e9c2b] transition-transform active:translate-y-[2px] disabled:opacity-60"
        >
          <User className="h-5 w-5 stroke-[2.5]" />
          <span>Buka Web Orang Tua</span>
        </button>
      </ParentalGateModal>
    </div>
  );
}
