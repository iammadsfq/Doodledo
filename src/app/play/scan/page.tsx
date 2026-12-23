"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Mic, MicOff, RotateCcw, Upload, Sparkles } from "lucide-react";
import { PlayHeader } from "@/components/play/PlayHeader";
import { CharacterSprite } from "@/components/play/CharacterSprite";
import { SpeechStatusBar } from "@/components/play/SpeechStatusBar";
import { useSpeechRecognition } from "@/components/play/useSpeechRecognition";
import { removePaperBackgroundAndCrop } from "@/lib/media/image-processor";
import type { CharacterAnalysis, MotionArchetype } from "@/types/doodledo";

type ScanStep = "camera" | "preview" | "generating";

export default function ScanCharacterPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<ScanStep>("camera");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [croppedImage, setCroppedImage] = useState<string | null>(null);
  const [characterName, setCharacterName] = useState("");
  const [characterType, setCharacterType] = useState("teman");
  const [archetype, setArchetype] = useState<MotionArchetype>("bouncy");
  const [dominantColors, setDominantColors] = useState<string[]>(["#18181b"]);
  const [suggestedNames, setSuggestedNames] = useState<string[]>(["Kiko", "Bobo", "Milo"]);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const voiceName = useSpeechRecognition({
    onFinalTranscript: (text) => {
      const firstWord = text.trim().split(/\s+/)[0] ?? "";
      if (firstWord) {
        setCharacterName(
          firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase(),
        );
      }
    },
  });

  useEffect(() => {
    if (step !== "camera") return;
    let active = true;

    async function startCamera() {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Kamera tidak tersedia.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setCameraError("Izin kamera tidak aktif. Gunakan Upload atau Sample.");
      }
    }

    startCamera();
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [step]);

  const processAndAnalyze = async (source: File | string) => {
    setProcessing(true);
    setError(null);
    try {
      const cleaned =
        typeof source === "string" && source.startsWith("/demo/")
          ? source
          : await removePaperBackgroundAndCrop(source);

      setCroppedImage(cleaned);
      setStep("preview");
      setAnalyzing(true);

      const res = await fetch("/api/ai/analyze-character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl: cleaned }),
      });

      if (res.status === 401) {
        router.push("/play");
        return;
      }

      if (res.ok) {
        const data = (await res.json()) as { analysis: CharacterAnalysis };
        setCharacterType(data.analysis.characterType);
        setArchetype(data.analysis.motionArchetype);
        setDominantColors(data.analysis.dominantColors);
        setSuggestedNames(data.analysis.suggestedNames);
        if (!characterName && data.analysis.suggestedNames[0]) {
          setCharacterName(data.analysis.suggestedNames[0]);
        }
      }
    } catch {
      setError("Gagal memproses gambar.");
    } finally {
      setProcessing(false);
      setAnalyzing(false);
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
    processAndAnalyze(canvas.toDataURL("image/png"));
  };

  const handleCreateStory = async () => {
    if (!croppedImage) return;
    setStep("generating");
    setError(null);

    const finalName = characterName.trim() || suggestedNames[0] || "Kiko";

    try {
      const res = await fetch("/api/ai/generate-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterName: finalName,
          characterType,
          motionArchetype: archetype,
          dominantColors,
          characterImageDataUrl: croppedImage,
        }),
      });
      if (!res.ok) throw new Error("Gagal membuat cerita");
      const data = (await res.json()) as { story: { id: number } };
      router.push(`/play/ar/${data.story.id}`);
    } catch {
      setError("Gagal membuat cerita. Coba lagi.");
      setStep("preview");
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      <PlayHeader title="Scan Karakter" backHref="/play" />

      {step === "camera" && (
        <main className="flex flex-1 flex-col p-4">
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
              <div className="px-6 text-center text-xs text-zinc-300">
                {cameraError}
              </div>
            )}

            {/* Corner paper guide */}
            <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-dashed border-white/70" />
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 py-3 text-sm font-medium text-zinc-800"
            >
              <Upload className="h-4 w-4" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={handleCapture}
              disabled={Boolean(cameraError) || processing}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 text-white disabled:opacity-40"
              aria-label="Capture"
            >
              <Camera className="h-6 w-6" />
            </button>

            <button
              type="button"
              onClick={() => processAndAnalyze("/demo/dragon-doodle.svg")}
              disabled={processing}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 py-3 text-sm font-medium text-zinc-800"
            >
              <Sparkles className="h-4 w-4" />
              <span>Sample</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) processAndAnalyze(file);
            }}
          />
        </main>
      )}

      {step === "preview" && croppedImage && (
        <main className="flex flex-1 flex-col justify-between gap-4 p-4">
          <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-zinc-50 py-6">
            <CharacterSprite
              src={croppedImage}
              alt={characterName || "Karakter"}
              archetype={archetype}
              state="idle"
              size="md"
            />
            {analyzing && (
              <div className="mt-3 text-xs text-zinc-500">Mendeteksi...</div>
            )}
          </div>

          <div className="space-y-4">
            {/* Voice Name Input + Quick Chips */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Nama Tokoh
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={voiceName.isProcessing}
                  onClick={() =>
                    voiceName.isListening ? voiceName.stop() : voiceName.start()
                  }
                  className={`flex items-center gap-1.5 rounded-xl border px-4 py-3 text-sm font-medium disabled:opacity-50 ${
                    voiceName.isListening
                      ? "border-red-500 bg-red-50 text-red-700"
                      : "border-zinc-900 bg-zinc-900 text-white"
                  }`}
                >
                  {voiceName.isListening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                  <span>
                    {voiceName.isProcessing
                      ? "..."
                      : voiceName.isListening
                        ? "Stop"
                        : "Suara"}
                  </span>
                </button>

                <input
                  type="text"
                  value={characterName}
                  onChange={(e) => setCharacterName(e.target.value)}
                  placeholder="Nama..."
                  className="flex-1 rounded-xl border border-zinc-300 px-3 py-2 text-base font-medium outline-none focus:border-zinc-900"
                />
              </div>

              {voiceName.error && (
                <p className="text-xs text-red-600">{voiceName.error}</p>
              )}

              <SpeechStatusBar />

              <div className="flex flex-wrap gap-1.5">
                {suggestedNames.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCharacterName(n)}
                    className={`rounded-full border px-3 py-1 text-xs ${
                      characterName === n
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-300 bg-white text-zinc-700"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setCroppedImage(null);
                setStep("camera");
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 px-4 py-3 text-sm font-medium text-zinc-800"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Foto Ulang</span>
            </button>
            <button
              type="button"
              onClick={handleCreateStory}
              className="flex-1 rounded-xl bg-zinc-900 py-3 text-sm font-semibold text-white"
            >
              Lanjut
            </button>
          </div>
        </main>
      )}

      {step === "generating" && (
        <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <div className="h-10 w-10 animate-pulse rounded-full bg-zinc-200" />
          <p className="text-sm font-medium text-zinc-800">
            Menyiapkan cerita untuk {characterName || "temanmu"}...
          </p>
          <div className="w-full max-w-xs space-y-2">
            <div className="h-3 w-full animate-pulse rounded bg-zinc-200" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-zinc-200" />
          </div>
        </main>
      )}
    </div>
  );
}
