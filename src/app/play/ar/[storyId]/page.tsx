"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState } from "react";
import { Box } from "lucide-react";
import { CharacterSprite } from "@/components/play/CharacterSprite";
import { SoundToggleButton } from "@/components/play/PlaySoundController";
import { Character3DViewer } from "@/components/play/Character3DViewer";
import { openBackCameraStream } from "@/lib/media/camera";
import {
  setCachedStory,
  useCachedStory,
} from "@/lib/data/story-cache";
import {
  prefetchIndonesian,
  speakIndonesian,
  stopSpeaking,
} from "@/lib/speech/tts";
import type { CharacterAnimState, Story } from "@/types/doodledo";

export default function ArCharacterPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const story = useCachedStory(storyId);
  const [loadError, setLoadError] = useState(false);
  const [useFallback2d, setUseFallback2d] = useState(false);
  const [is3DMode, setIs3DMode] = useState(true);
  const [animState, setAnimState] = useState<CharacterAnimState>("idle");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/child/stories/${storyId}`)
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 401) {
          router.replace("/play");
          return;
        }
        if (!r.ok) {
          setLoadError(true);
          return;
        }
        const data = (await r.json()) as { story?: Story };
        if (data?.story) {
          setLoadError(false);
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
    };
  }, [router, storyId]);

  useEffect(() => {
    if (!story?.characterName) return;
    void prefetchIndonesian(
      `Hai, aku ${story.characterName}! Aku mau main.`,
    );
  }, [story?.characterName]);

  const readyForCamera = Boolean(story) && !useFallback2d;

  useEffect(() => {
    if (!readyForCamera) return;
    let active = true;
    let stream: MediaStream | null = null;

    async function initCam() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setUseFallback2d(true);
        return;
      }
      try {
        stream = await openBackCameraStream();
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
      } catch {
        if (active) setUseFallback2d(true);
      }
    }

    void initCam();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [readyForCamera]);

  const greeting = story
    ? `Hai, aku ${story.characterName}! Aku mau main.`
    : "Hai! Aku mau main.";

  const handleGreet = () => {
    setAnimState("talking");
    speakIndonesian(greeting);
    window.setTimeout(() => setAnimState("idle"), 2400);
  };

  if (!story) {
    return (
      <div className="relative flex flex-1 items-center justify-center bg-[#8fd3c8] px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/desk-2d-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative z-10 flex flex-col items-center gap-4 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-5 text-center shadow-[0_6px_0_#3a2316]">
          <p className="font-display text-[24px] text-[#3a2316]">
            {loadError ? "Cerita tidak ditemukan" : "Memuat tokoh..."}
          </p>
          {loadError && (
            <Link
              href="/play"
              className="flex h-[52px] items-center justify-center rounded-[14px] border-4 border-[#3a2316] bg-[#74c947] px-5 pb-0.5 font-display text-[20px] text-[#3a2316] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#4e9c2b]"
            >
              Kembali ke Ceritaku
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <main
      className="relative flex flex-1 flex-col justify-between overflow-hidden bg-[#8fd3c8]"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        setTilt({ x: -ny * 14, y: nx * 14 });
      }}
    >
      {/* Layer 1: Live Camera AR | Layer 2: 4b. Latar Meja 2D */}
      {!useFallback2d ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src="/assets/kid/desk-2d-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      )}

      {/* Top Controls */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4">
        <Link
          href="/play"
          aria-label="Kembali"
          className="flex h-[54px] w-[54px] items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/icon-back.svg"
            alt=""
            className="h-[27px] w-[27px] object-contain"
          />
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIs3DMode((v) => !v)}
            aria-pressed={is3DMode}
            className={`flex h-[54px] items-center gap-1.5 rounded-[18px] border-4 border-[#3a2316] px-3.5 pb-1 font-display text-[18px] text-[#3a2316] shadow-[0_5px_0_#3a2316] transition-transform active:translate-y-[2px] ${
              is3DMode
                ? "bg-[#ffc83d] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12]"
                : "bg-[#fff7e3] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#e3cb96]"
            }`}
          >
            <Box className="h-5 w-5 stroke-[2.5]" />
            <span>{is3DMode ? "3D" : "2D"}</span>
          </button>

          <button
            type="button"
            onClick={() => setUseFallback2d((v) => !v)}
            className="flex h-[54px] items-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-3.5 pb-1 font-display text-[17px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-switch-bg.svg"
              alt=""
              className="h-[21px] w-[21px] object-contain"
            />
            <span>{useFallback2d ? "Kamera" : "Meja 2D"}</span>
          </button>
          <SoundToggleButton className="!h-[54px] !w-[54px] !rounded-[18px]" />
        </div>
      </div>

      {/* Speech Bubble + Character */}
      <div
        className="relative z-10 flex flex-1 flex-col items-center justify-center px-8"
        style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      >
        {/* Speech Bubble */}
        <button
          type="button"
          onClick={handleGreet}
          className="relative mb-8 flex w-full max-w-[320px] items-center gap-3 rounded-[22px] border-4 border-[#3a2316] bg-[#fff7e3] px-5 py-4 text-left transition-transform active:scale-[0.98]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/icon-speaker.svg"
            alt=""
            className="h-[34px] w-[34px] shrink-0 object-contain"
          />
          <span className="font-kid text-[23px] font-bold leading-[1.35] text-[#3a2316]">
            {greeting}
          </span>
          {/* Speech Bubble Tail */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/bubble-tail.svg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[24px] left-1/2 h-[26px] w-[36px] -translate-x-1/2"
          />
        </button>

        {/* Interactive Character (3D spinable or 2D sprite) */}
        {is3DMode ? (
          <Character3DViewer
            src={story.characterImageUrl}
            alt={story.characterName}
            archetype={story.motionArchetype}
            rig={story.characterRig}
            state={animState}
            onTap={() => {
              setPos({ x: 0, y: 0 });
              handleGreet();
            }}
          />
        ) : (
          <CharacterSprite
            src={story.characterImageUrl}
            alt={story.characterName}
            archetype={story.motionArchetype}
            rig={story.characterRig}
            state={animState}
            size="lg"
            tiltX={tilt.x}
            tiltY={tilt.y}
            onTap={() => {
              setPos({ x: 0, y: 0 });
              handleGreet();
            }}
          />
        )}

        {/* Ground Shadow Pill */}
        <div
          aria-hidden="true"
          className="mt-4 h-[26px] w-[176px] rounded-full bg-[#3a2316]/30"
        />
      </div>

      {/* Bottom CTA: Mulai Cerita */}
      <div className="relative z-10 px-5 pb-8">
        <Link
          href={`/play/story/${story.id}`}
          className="flex h-[82px] w-full items-center justify-center gap-3 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[33px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[3px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/icon-play.svg"
            alt=""
            className="h-[41px] w-[41px] object-contain"
          />
          <span>Mulai Cerita</span>
        </Link>
      </div>
    </main>
  );
}
