"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { Camera, Layers, Volume2 } from "lucide-react";
import { CharacterSprite } from "@/components/play/CharacterSprite";
import { speakIndonesian } from "@/lib/speech/tts";
import type { CharacterAnimState, Story } from "@/types/doodledo";

export default function ArCharacterPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = use(params);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [story, setStory] = useState<Story | null>(null);
  const [useFallback2d, setUseFallback2d] = useState(false);
  const [animState, setAnimState] = useState<CharacterAnimState>("idle");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    fetch(`/api/child/stories/${storyId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { story: Story } | null) => {
        if (data?.story) setStory(data.story);
      });
  }, [storyId]);

  useEffect(() => {
    if (useFallback2d) return;
    let active = true;
    let stream: MediaStream | null = null;

    async function initCam() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setUseFallback2d(true);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch {
        setUseFallback2d(true);
      }
    }

    initCam();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [useFallback2d]);

  const greeting = story
    ? `Halo! Aku ${story.characterName}. Ayo mulai cerita!`
    : "Halo!";

  const handleGreet = () => {
    setAnimState("talking");
    speakIndonesian(greeting);
    window.setTimeout(() => setAnimState("idle"), 2400);
  };

  if (!story) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        Loading...
      </div>
    );
  }

  return (
    <main
      className="relative flex flex-1 flex-col justify-between overflow-hidden bg-zinc-900"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        setTilt({ x: -ny * 14, y: nx * 14 });
      }}
    >
      {/* Layer 1: Live Camera AR Overlay | Layer 2: 2D Desk Fallback */}
      {!useFallback2d ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col bg-zinc-100">
          <div className="flex-1 bg-zinc-50" />
          <div className="h-[42%] border-t-2 border-zinc-300 bg-zinc-200/70" />
        </div>
      )}

      {/* Top Controls */}
      <div className="relative z-10 flex items-center justify-between p-4">
        <span className="rounded-full border border-zinc-300 bg-white/90 px-3 py-1 text-xs font-medium text-zinc-800">
          {useFallback2d ? "2D Fallback" : "AR View"}
        </span>

        <button
          type="button"
          onClick={() => setUseFallback2d((v) => !v)}
          className="flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white/90 px-3 py-1 text-xs font-medium text-zinc-800"
        >
          {useFallback2d ? (
            <>
              <Camera className="h-3.5 w-3.5" />
              <span>Camera AR</span>
            </>
          ) : (
            <>
              <Layers className="h-3.5 w-3.5" />
              <span>2D Desk</span>
            </>
          )}
        </button>
      </div>

      {/* Center Interactive Character */}
      <div
        className="relative z-10 flex flex-1 flex-col items-center justify-center px-6"
        style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      >
        <button
          type="button"
          onClick={handleGreet}
          className="mb-4 flex items-center gap-2 rounded-2xl border border-zinc-300 bg-white/95 px-4 py-2.5 text-sm font-medium text-zinc-900"
        >
          <span>{greeting}</span>
          <Volume2 className="h-4 w-4 shrink-0 text-zinc-600" />
        </button>

        <CharacterSprite
          src={story.characterImageUrl}
          alt={story.characterName}
          archetype={story.motionArchetype}
          state={animState}
          size="lg"
          tiltX={tilt.x}
          tiltY={tilt.y}
          onTap={() => {
            setPos({ x: 0, y: 0 });
            handleGreet();
          }}
        />
      </div>

      {/* Bottom CTA */}
      <div className="relative z-10 p-4">
        <Link
          href={`/play/story/${story.id}`}
          className="block w-full rounded-xl bg-zinc-900 py-4 text-center text-base font-semibold text-white"
        >
          Mulai Cerita
        </Link>
      </div>
    </main>
  );
}
