"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { PlayHeader } from "@/components/play/PlayHeader";
import { CharacterSprite } from "@/components/play/CharacterSprite";
import { openBackCameraStream } from "@/lib/media/camera";
import {
  preloadFaceDetector,
  sanitizeFindingPhoto,
} from "@/lib/media/face-blur";
import { useImagePaste } from "@/lib/media/useImagePaste";
import {
  setCachedStory,
  updateCachedStoryChapter,
  useCachedStory,
} from "@/lib/data/story-cache";
import {
  prefetchIndonesian,
  speakIndonesian,
  stopSpeaking,
} from "@/lib/speech/tts";
import { soundEngine } from "@/lib/audio/sound-engine";
import type {
  HuntValidationResult,
  Story,
  StoryChapter,
} from "@/types/doodledo";

function getMissionClue(chapter: StoryChapter): string {
  const clue = chapter.clueHighlight?.trim();
  const base = clue || chapter.targetObjectName;
  return base.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

export default function TreasureHuntPage({
  params,
}: {
  params: Promise<{ storyId: string; chapterId: string }>;
}) {
  const { storyId, chapterId } = use(params);
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const story = useCachedStory(storyId);
  const chapter =
    story?.chapters?.find((c) => c.id === Number(chapterId)) ?? null;
  const [loadError, setLoadError] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [result, setResult] = useState<{
    validation: HuntValidationResult;
    storyCompleted: boolean;
  } | null>(null);
  const [hintLevel, setHintLevel] = useState(1);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    void preloadFaceDetector();
    return () => {
      mountedRef.current = false;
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
          const found = data.story.chapters?.some(
            (c) => c.id === Number(chapterId),
          );
          setLoadError(!found);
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
  }, [chapterId, router, storyId]);

  useEffect(() => {
    if (!story || !chapter) return;
    const clue = getMissionClue(chapter);
    void prefetchIndonesian(
      `Ayo bantu ${story.characterName} mencari ${clue}!`,
    );
  }, [story, chapter]);

  const readyForCamera = Boolean(story && chapter) && !validating && !result;

  useEffect(() => {
    if (!readyForCamera) return;
    let active = true;
    let stream: MediaStream | null = null;

    async function initCam() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Kamera belum tersedia. Pakai Upload Foto ya!");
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
        if (active) {
          setCameraError("Kamera belum bisa dipakai. Pakai Upload Foto ya!");
        }
      }
    }

    void initCam();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [readyForCamera]);

  const submitPhoto = useCallback(
    async (source: File | string) => {
      if (!story || !chapter) return;
      stopSpeaking();
      setSubmitError(null);
      setValidating(true);
      setResult(null);

      try {
        const isDemoAsset =
          typeof source === "string" && source.startsWith("/demo/");
        const sanitized = isDemoAsset
          ? { dataUrl: source, displayDataUrl: source, facesBlurred: 0 }
          : await sanitizeFindingPhoto(source);

        if (!mountedRef.current) return;
        // Show clean unblurred photo in UI; send face-blurred photo to Gemini AI
        setCapturedPhoto(sanitized.displayDataUrl);

        const res = await fetch("/api/ai/validate-finding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storyId: story.id,
            chapterId: chapter.id,
            imageDataUrl: sanitized.dataUrl,
            displayImageDataUrl: sanitized.displayDataUrl,
          }),
        });
        if (!mountedRef.current) return;
        if (res.status === 401) {
          router.replace("/play");
          return;
        }
        if (!res.ok) {
          setSubmitError("Foto belum bisa diperiksa. Coba lagi ya!");
          return;
        }

        const data = (await res.json()) as {
          validation: HuntValidationResult;
          chapter?: StoryChapter;
          storyCompleted: boolean;
        };

        if (data.chapter) {
          updateCachedStoryChapter(story.id, data.chapter, {
            activateNextChapter: data.validation.matched,
            storyCompleted: data.storyCompleted,
          });
        }

        // Warm TTS audio briefly before revealing the result card so voice & text appear together
        if (data.validation.feedback) {
          await Promise.race([
            prefetchIndonesian(data.validation.feedback),
            new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
          ]);
        }
        if (!mountedRef.current) return;

        setResult(data);
        setHintLevel(1);
        if (data.validation.matched) {
          soundEngine.playCelebration();
        } else {
          soundEngine.playGentleRetry();
        }
        void speakIndonesian(data.validation.feedback);
      } catch {
        if (mountedRef.current) {
          setSubmitError("Koneksi terganggu. Coba foto atau upload lagi ya!");
        }
      } finally {
        if (mountedRef.current) setValidating(false);
      }
    },
    [router, story, chapter],
  );

  const handlePastedFinding = useCallback(
    (file: File) => {
      void submitPhoto(file);
    },
    [submitPhoto],
  );
  useImagePaste(readyForCamera, handlePastedFinding);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    soundEngine.playShutter();
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    void submitPhoto(canvas.toDataURL("image/jpeg", 0.9));
  };

  if (!story || !chapter) {
    return (
      <div className="relative flex flex-1 items-center justify-center bg-[#2e4a7d] px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/story-room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative z-10 flex flex-col items-center gap-4 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-5 text-center shadow-[0_6px_0_#3a2316]">
          <p className="font-display text-[24px] text-[#3a2316]">
            {loadError ? "Misi tidak ditemukan" : "Memuat misi..."}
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

  const missionClue = getMissionClue(chapter);

  // 6b. Memeriksa foto
  if (validating) {
    return (
      <main className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-window-night.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        <div className="relative z-10 flex w-full flex-col items-center">
          <div className="flex h-[210px] w-[210px] items-center justify-center">
            <CharacterSprite
              src={story.characterImageUrl}
              alt={story.characterName}
              archetype={story.motionArchetype}
              rig={story.characterRig}
              state="curious"
              size="md"
            />
          </div>

          <div className="mt-6 w-full rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-7 shadow-[0_6px_0_#3a2316]">
            <p className="font-display text-[28px] leading-[1.25] text-[#3a2316]">
              {story.characterName} sedang melihat
              <br />
              fotomu…
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              <span className="h-5 w-5 animate-bounce rounded-full border-4 border-[#3a2316] bg-[#74c947] [animation-delay:0ms]" />
              <span className="h-5 w-5 animate-bounce rounded-full border-4 border-[#3a2316] bg-[#ffc83d] [animation-delay:150ms]" />
              <span className="h-5 w-5 animate-bounce rounded-full border-4 border-[#3a2316] bg-[#f58a42] [animation-delay:300ms]" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  // 6c. Berhasil
  if (result?.validation.matched) {
    return (
      <main className="relative flex flex-1 flex-col justify-between px-5 pb-8 pt-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/story-room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        {/* Confetti overlay */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/confetti.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-24 z-10 w-full object-contain"
        />

        <div className="relative z-20 flex flex-1 flex-col items-center justify-between">
          <h1
            className={`kid-title-stroke font-display text-center leading-none text-[#ffc83d] ${
              result.storyCompleted ? "text-[42px] leading-[1.08]" : "text-[56px]"
            }`}
          >
            {result.storyCompleted ? "Petualangan Selesai!" : "Ketemu!"}
          </h1>

          {/* Tilted Polaroid Photo Frame */}
          <div className="relative my-4 -rotate-2 rounded-[8px] border-4 border-[#3a2316] bg-white p-2.5 pb-4 shadow-[0_6px_0_#3a2316]">
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
            />
            <div className="h-[180px] w-[240px] overflow-hidden border-[3px] border-[#3a2316] bg-[#f2ddb0]">
              {capturedPhoto && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={capturedPhoto}
                  alt={chapter.targetObjectName}
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          </div>

          {/* Character + Speech Card */}
          <div className="flex w-full items-center gap-3">
            <div className="shrink-0">
              <CharacterSprite
                src={story.characterImageUrl}
                alt={story.characterName}
                archetype={story.motionArchetype}
                rig={story.characterRig}
                state="celebrate"
                size="sm"
              />
            </div>
            <div className="flex-1 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] p-4 shadow-[0_6px_0_#3a2316]">
              <p className="font-kid text-[20px] font-bold leading-[1.35] text-[#3a2316]">
                {result.validation.feedback}
              </p>
            </div>
          </div>

          {/* Bottom Action */}
          <div className="mt-6 w-full">
            {result.storyCompleted ? (
              <div className="flex flex-col gap-3">
                <Link
                  href={`/play/story/${story.id}/completed`}
                  onClick={() => stopSpeaking()}
                  className="flex h-[78px] w-full items-center justify-center gap-2.5 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[30px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
                >
                  <span>Lihat Cerita Selesai</span>
                </Link>
              </div>
            ) : (
              <Link
                href={`/play/story/${story.id}`}
                onClick={() => stopSpeaking()}
                className="flex h-[78px] w-full items-center justify-center gap-2.5 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[30px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
              >
                <span>Bab Berikutnya</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/kid/icon-arrow-right.svg"
                  alt=""
                  className="h-[30px] w-[30px] object-contain"
                />
              </Link>
            )}
          </div>
        </div>
      </main>
    );
  }

  // 6d. Belum cocok
  if (result && !result.validation.matched) {
    const hints = chapter.hints?.length
      ? chapter.hints
      : [
          `Cari ${missionClue} di sekitarmu.`,
          `Coba lihat lebih dekat dan foto ${missionClue} dengan jelas.`,
        ];
    const currentHintText = hints[Math.min(hintLevel - 1, hints.length - 1)];
    const hasNextHint = hintLevel < hints.length;

    return (
      <main className="relative flex flex-1 flex-col justify-between px-5 pb-8 pt-9">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/story-room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        <div className="relative z-10 flex flex-1 flex-col items-center justify-between">
          <h1 className="font-display text-center text-[34px] leading-[1.1] text-[#fff7e3]">
            Belum cocok, tapi
            <br />
            kamu sudah berani
            <br />
            mencoba!
          </h1>

          {/* Tilted Polaroid Photo */}
          <div className="relative my-3 rotate-2 rounded-[6px] border-4 border-[#3a2316] bg-white p-2.5 pb-4 shadow-[0_6px_0_#3a2316]">
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
            />
            <div className="h-[147px] w-[196px] overflow-hidden border-[3px] border-[#3a2316] bg-[#f2ddb0]">
              {capturedPhoto && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={capturedPhoto}
                  alt="Foto percobaan"
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          </div>

          {/* Petunjuk Card */}
          <section className="w-full rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] p-4 shadow-[0_6px_0_#3a2316]">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-lightbulb.svg"
                alt=""
                className="h-[30px] w-[30px] object-contain"
              />
              <h2 className="font-display text-[23px] text-[#3a2316]">
                Petunjuk
              </h2>
            </div>

            <p className="mt-2 font-kid text-[20px] leading-[1.4] text-[#3a2316]">
              <strong className="font-bold">{hintLevel}.</strong>{" "}
              {currentHintText}
            </p>

            {hasNextHint && (
              <button
                type="button"
                onClick={() =>
                  setHintLevel((lvl) => Math.min(hints.length, lvl + 1))
                }
                className="mt-3 flex h-[54px] w-full items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 font-display text-[21px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
              >
                Lihat Petunjuk {hintLevel + 1}
              </button>
            )}
          </section>

          {/* Big Green Foto Ulang Button */}
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setResult(null);
              setCapturedPhoto(null);
            }}
            className="mt-5 flex h-[80px] w-full items-center justify-center gap-3 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[31px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-camera-retake.svg"
              alt=""
              className="h-[38px] w-[38px] object-contain"
            />
            <span>Foto Ulang</span>
          </button>
        </div>
      </main>
    );
  }

  // 6. Cari & Foto Benda (Live Camera Viewfinder + drag-drop support)
  return (
    <div
      className="relative flex flex-1 flex-col bg-[#555168]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = Array.from(e.dataTransfer.files).find((f) =>
          f.type.startsWith("image/"),
        );
        if (file) void submitPhoto(file);
      }}
    >
      <PlayHeader title="Cari bendanya!" backHref={`/play/story/${story.id}`} />

      <main className="relative flex flex-1 flex-col overflow-hidden">
        {!cameraError ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-[#2e4a7d] px-8 text-center">
            <p className="rounded-[16px] border-4 border-[#3a2316] bg-[#fff7e3] px-5 py-4 font-kid text-lg font-bold text-[#3a2316]">
              {cameraError}
            </p>
          </div>
        )}

        {/* Pinned Cream Clue Card */}
        <div className="relative z-10 space-y-2.5 px-4 pt-5">
          <button
            type="button"
            onClick={() =>
              speakIndonesian(
                `Ayo bantu ${story.characterName} mencari ${missionClue}!`
              )
            }
            className="relative flex w-full items-center gap-3 rounded-[16px] border-4 border-[#3a2316] bg-[#fff7e3] px-3.5 py-3.5 text-left shadow-[0_5px_0_#3a2316]"
          >
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-speaker.svg"
              alt=""
              className="h-[34px] w-[34px] shrink-0 object-contain"
            />
            <p className="font-kid text-[21px] leading-[1.35] text-[#3a2316]">
              Ayo bantu {story.characterName} mencari{" "}
              <span className="rounded-[7px] bg-[#ffc83d] px-1.5 font-bold">
                {missionClue}
              </span>{" "}
              di sekitarmu!
            </p>
          </button>

          {submitError && (
            <p
              role="alert"
              className="rounded-[12px] border-[3px] border-[#97380b] bg-[#ffe0c2] px-3.5 py-2 text-center font-kid text-[15px] font-bold text-[#97380b] shadow-[0_3px_0_#3a2316]"
            >
              {submitError}
            </p>
          )}
        </div>

        {/* 4 Cream Corner Viewfinder Brackets */}
        <div className="pointer-events-none relative z-10 mx-16 my-8 flex-1">
          <span className="absolute left-0 top-0 h-[55px] w-[55px] rounded-tl-[20px] border-l-[9px] border-t-[9px] border-[#fff7e3]" />
          <span className="absolute right-0 top-0 h-[55px] w-[55px] rounded-tr-[20px] border-r-[9px] border-t-[9px] border-[#fff7e3]" />
          <span className="absolute bottom-0 left-0 h-[55px] w-[55px] rounded-bl-[20px] border-b-[9px] border-l-[9px] border-[#fff7e3]" />
          <span className="absolute bottom-0 right-0 h-[55px] w-[55px] rounded-br-[20px] border-b-[9px] border-r-[9px] border-[#fff7e3]" />
        </div>
      </main>

      {/* Bottom Wood Control Dock */}
      <footer className="relative z-20 flex h-[151px] shrink-0 items-center justify-center border-t-[5px] border-[#3a2316] bg-[#6b3d22] px-4">
        {/* Big Green Shutter Button */}
        <button
          type="button"
          onClick={handleCapture}
          disabled={Boolean(cameraError)}
          aria-label="Jepret foto"
          className="flex h-[92px] w-[92px] items-center justify-center rounded-full border-[5px] border-[#3a2316] bg-[#74c947] pb-1 shadow-[0_0_0_7px_#fff7e3,0_0_0_11px_#3a2316,inset_0_-8px_0_5px_#4e9c2b] transition-transform active:scale-95 disabled:opacity-50"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/icon-shutter-cam.svg"
            alt=""
            className="h-[48px] w-[48px] object-contain"
          />
        </button>

        {/* Upload Foto Button */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="absolute right-4 flex h-[62px] w-[115px] items-center justify-center gap-1.5 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-2 pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/icon-upload.svg"
            alt=""
            className="h-[22px] w-[22px] shrink-0 object-contain"
          />
          <span className="font-display text-center text-[18px] leading-[1.1] text-[#3a2316]">
            Upload
            <br />
            Foto
          </span>
        </button>
      </footer>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void submitPhoto(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
