"use client";

import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { Camera, HelpCircle, Upload, Volume2, RotateCcw } from "lucide-react";
import { PlayHeader } from "@/components/play/PlayHeader";
import { stripExifAndCompress } from "@/lib/media/image-processor";
import { speakIndonesian } from "@/lib/speech/tts";
import type {
  HuntValidationResult,
  Story,
  StoryChapter,
} from "@/types/doodledo";

export default function TreasureHuntPage({
  params,
}: {
  params: Promise<{ storyId: string; chapterId: string }>;
}) {
  const { storyId, chapterId } = use(params);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [story, setStory] = useState<Story | null>(null);
  const [chapter, setChapter] = useState<StoryChapter | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [validating, setValidating] = useState(false);
  const [result, setResult] = useState<{
    validation: HuntValidationResult;
    storyCompleted: boolean;
  } | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [mockMismatch, setMockMismatch] = useState(false);

  useEffect(() => {
    fetch(`/api/child/stories/${storyId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { story: Story } | null) => {
        if (!data?.story) return;
        setStory(data.story);
        const found = data.story.chapters?.find(
          (c) => c.id === Number(chapterId),
        );
        if (found) setChapter(found);
      });
  }, [storyId, chapterId]);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;

    async function initCam() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Kamera tidak tersedia. Gunakan Upload.");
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
        setCameraError("Izin kamera ditolak. Gunakan Upload.");
      }
    }

    initCam();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const submitPhoto = async (source: File | string) => {
    if (!story || !chapter) return;
    setValidating(true);
    setResult(null);

    try {
      // Privacy Option A: strip EXIF/GPS client-side before sending
      const cleanDataUrl =
        typeof source === "string" && source.startsWith("/demo/")
          ? source
          : await stripExifAndCompress(source);

      const res = await fetch("/api/ai/validate-finding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storyId: story.id,
          chapterId: chapter.id,
          imageDataUrl: cleanDataUrl,
          mockMismatch,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          validation: HuntValidationResult;
          storyCompleted: boolean;
        };
        setResult(data);
        speakIndonesian(data.validation.feedback);
      }
    } finally {
      setValidating(false);
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    submitPhoto(canvas.toDataURL("image/jpeg", 0.9));
  };

  if (!story || !chapter) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <PlayHeader title="Treasure Hunt" backHref={`/play/story/${story.id}`} />

      <main className="flex flex-1 flex-col gap-3 p-4">
        {/* Mini Clue Card */}
        <div className="flex items-center justify-between rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-3">
          <div>
            <div className="text-xs text-zinc-500">Bab {chapter.chapterNumber}</div>
            <div className="text-base font-semibold text-zinc-900">
              Cari: {chapter.targetObjectName}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              speakIndonesian(`Ayo cari ${chapter.targetObjectName}`)
            }
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700"
            aria-label="Play Clue"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-900">
          {!cameraError ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
          ) : (
            <p className="px-6 text-center text-xs text-zinc-300">{cameraError}</p>
          )}

          {validating && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-medium text-white">
              Menganalisis foto...
            </div>
          )}
        </div>

        {/* Result Sheet */}
        {result && (
          <div
            className={`space-y-3 rounded-xl border p-4 ${
              result.validation.matched
                ? "border-green-300 bg-green-50"
                : "border-orange-300 bg-orange-50"
            }`}
          >
            <div className="text-sm font-semibold text-zinc-900">
              {result.validation.matched ? "Berhasil!" : "Belum Cocok"}
            </div>
            <p className="text-xs text-zinc-700">{result.validation.feedback}</p>

            {!result.validation.matched && hintLevel > 0 && (
              <div className="rounded-lg border border-orange-200 bg-white p-2.5 text-xs text-zinc-800">
                Hint {hintLevel}:{" "}
                {chapter.hints[Math.min(hintLevel - 1, chapter.hints.length - 1)]}
              </div>
            )}

            {result.validation.matched ? (
              <div className="flex gap-2">
                {result.storyCompleted ? (
                  <>
                    <Link
                      href="/play/practice"
                      className="flex-1 rounded-xl border border-zinc-900 bg-white py-3 text-center text-sm font-semibold text-zinc-900"
                    >
                      Latihan Kata
                    </Link>
                    <Link
                      href="/play"
                      className="flex-1 rounded-xl bg-zinc-900 py-3 text-center text-sm font-semibold text-white"
                    >
                      Selesai
                    </Link>
                  </>
                ) : (
                  <Link
                    href={`/play/story/${story.id}`}
                    className="w-full rounded-xl bg-zinc-900 py-3 text-center text-sm font-semibold text-white"
                  >
                    Bab Berikutnya
                  </Link>
                )}
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setHintLevel((lvl) =>
                      Math.min(chapter.hints.length, lvl + 1),
                    )
                  }
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white py-2.5 text-xs font-semibold text-zinc-800"
                >
                  <HelpCircle className="h-4 w-4" />
                  <span>Lihat Hint</span>
                </button>
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2.5 text-xs font-semibold text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Foto Ulang</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Controls */}
        {!result?.validation.matched && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={validating}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 py-3 text-sm font-medium text-zinc-800"
              >
                <Upload className="h-4 w-4" />
                <span>Upload</span>
              </button>

              <button
                type="button"
                onClick={handleCapture}
                disabled={Boolean(cameraError) || validating}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 text-white disabled:opacity-40"
                aria-label="Capture"
              >
                <Camera className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={() => submitPhoto("/demo/spoon-finding.svg")}
                disabled={validating}
                className="flex flex-1 items-center justify-center rounded-xl border border-zinc-300 py-3 text-sm font-medium text-zinc-800"
              >
                Sample
              </button>
            </div>

            <label className="flex items-center justify-center gap-2 text-[11px] text-zinc-500">
              <input
                type="checkbox"
                checked={mockMismatch}
                onChange={(e) => setMockMismatch(e.target.checked)}
              />
              <span>Test state Belum Cocok (tanpa API key)</span>
            </label>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) submitPhoto(file);
          }}
        />
      </main>
    </div>
  );
}
