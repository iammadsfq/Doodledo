"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { PlayHeader } from "@/components/play/PlayHeader";
import {
  prefetchIndonesian,
  speakIndonesian,
  stopSpeaking,
} from "@/lib/speech/tts";
import { setCachedStory, useCachedStory } from "@/lib/data/story-cache";
import type { Story } from "@/types/doodledo";

export default function CompletedStoryPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const router = useRouter();
  const story = useCachedStory(storyId);
  const [loadError, setLoadError] = useState(false);
  const [isReadingAll, setIsReadingAll] = useState(false);
  const readAbortRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/child/stories/${storyId}`)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          router.replace("/play");
          return;
        }
        if (!res.ok) {
          setLoadError(true);
          return;
        }
        const data = (await res.json()) as { story?: Story };
        if (data.story) {
          setCachedStory(data.story);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });

    return () => {
      cancelled = true;
      readAbortRef.current = true;
      stopSpeaking();
    };
  }, [router, storyId]);

  const chapters = story?.chapters ?? [];
  const firstChapterText = chapters[0]?.storyText ?? "";

  // Warm up first chapter TTS in background so "Dengar Cerita" starts quickly
  useEffect(() => {
    if (!firstChapterText) return;
    void prefetchIndonesian(firstChapterText, { rate: 0.85 });
  }, [firstChapterText]);

  const handleListenStory = async () => {
    if (isReadingAll) {
      readAbortRef.current = true;
      stopSpeaking();
      setIsReadingAll(false);
      return;
    }
    if (!chapters.length) return;

    readAbortRef.current = false;
    setIsReadingAll(true);
    try {
      for (let i = 0; i < chapters.length; i++) {
        if (readAbortRef.current) break;
        const ch = chapters[i];
        const nextCh = chapters[i + 1];
        if (nextCh?.storyText) {
          void prefetchIndonesian(nextCh.storyText, { rate: 0.85 });
        }
        if (ch.storyText) {
          await speakIndonesian(ch.storyText, { rate: 0.85 });
        }
      }
    } finally {
      if (!readAbortRef.current) {
        setIsReadingAll(false);
      }
    }
  };

  if (!story) {
    return (
      <div className="relative flex flex-1 flex-col bg-[#8fd3c8]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <PlayHeader title="Ceritaku" backHref="/play" />
        <div className="relative z-10 flex flex-1 items-center justify-center px-6">
          <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-4 text-center font-display text-[22px] text-[#3a2316] shadow-[0_6px_0_#3a2316]">
            {loadError ? "Cerita tidak ditemukan." : "Memuat cerita..."}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden bg-[#8fd3c8]">
      {/* Mint Striped Wallpaper + Wooden Floor Background */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/kid/room-bg.svg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />

      {/* Top Wooden Header Bar */}
      <PlayHeader title={story.title} backHref="/play" />

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-between px-5 pb-6 pt-5">
        {/* Hero Tilted Polaroid Character Frame */}
        <div className="relative mt-1 -rotate-2">
          <div className="relative w-[244px] rounded-[8px] border-4 border-[#3a2316] bg-white p-[10px] pb-[20px] shadow-[0_6px_0_#3a2316]">
            {/* Red Push-pin */}
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
            />

            {/* Inner Mint Frame */}
            <div className="relative flex h-[178px] w-full items-center justify-center rounded-[4px] border-[3px] border-[#3a2316] bg-[#8fd3c8]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={story.characterImageUrl}
                alt={story.characterName}
                className="h-[152px] w-[152px] object-contain"
              />

              {/* Bottom-Right Green Checkmark Badge */}
              <span
                aria-label="Cerita selesai"
                className="absolute -bottom-5 -right-5 flex h-[62px] w-[62px] items-center justify-center rounded-full border-[3px] border-[#3a2316] bg-[#74c947] text-[#3a2316] ring-[3px] ring-white"
              >
                <Check className="h-9 w-9 stroke-[3.5]" />
              </span>
            </div>
          </div>
        </div>

        {/* Cream Summary Card + 5 Chapter Thumbnails */}
        <section className="mt-6 w-full rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-[14px] pb-4 pt-4 shadow-[0_6px_0_#3a2316]">
          <h2 className="text-center font-display text-[30px] leading-[1.15] text-[#3a2316]">
            Cerita ini sudah selesai!
          </h2>
          <p className="mt-1 text-center font-kid text-[19px] leading-[1.4] text-[#3a2316]">
            Ketuk foto untuk baca lagi.
          </p>

          <div className="mt-3.5 grid grid-cols-5 gap-2">
            {chapters.slice(0, 5).map((ch) => (
              <Link
                key={ch.id}
                href={`/play/story/${story.id}?chapter=${ch.chapterNumber}`}
                onClick={() => {
                  readAbortRef.current = true;
                  stopSpeaking();
                }}
                aria-label={`Baca lagi Bab ${ch.chapterNumber}, ${ch.targetObjectName}`}
                className="group flex flex-col items-center gap-1 transition-transform active:translate-y-[2px]"
              >
                <div className="flex h-[58px] w-full items-center justify-center overflow-hidden rounded-[8px] border-[3px] border-[#3a2316] bg-[#ddf0ea] group-hover:ring-2 group-hover:ring-[#ffc83d]">
                  {ch.findingImageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={ch.findingImageUrl}
                      alt={ch.targetObjectName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={story.characterImageUrl}
                      alt={`Bab ${ch.chapterNumber}`}
                      className="h-10 w-10 object-contain opacity-85"
                    />
                  )}
                </div>
                <span className="font-display text-[18px] leading-none text-[#3a2316]">
                  {ch.chapterNumber}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Bottom Action Buttons (over wooden floor) */}
        <div className="mt-5 flex w-full flex-col gap-3">
          <Link
            href={`/play/story/${story.id}?chapter=1`}
            onClick={() => {
              readAbortRef.current = true;
              stopSpeaking();
            }}
            className="flex h-[74px] w-full items-center justify-center gap-3 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[31px] leading-[1.1] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-book-practice.svg"
              alt=""
              className="h-[36px] w-[36px] object-contain"
            />
            <span>Baca Lagi</span>
          </Link>

          <button
            type="button"
            onClick={() => void handleListenStory()}
            className="flex h-[62px] w-full items-center justify-center gap-2.5 rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 font-display text-[24px] leading-[1.1] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-speaker.svg"
              alt=""
              className="h-[30px] w-[30px] object-contain"
            />
            <span>{isReadingAll ? "Hentikan Suara" : "Dengar Cerita"}</span>
          </button>
        </div>
      </main>
    </div>
  );
}
