"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Pencil } from "lucide-react";
import { PlayHeader } from "@/components/play/PlayHeader";
import { CharacterSprite } from "@/components/play/CharacterSprite";
import { DrawingCanvas } from "@/components/play/DrawingCanvas";
import { useSpeechRecognition } from "@/components/play/useSpeechRecognition";
import { openBackCameraStream } from "@/lib/media/camera";
import { removePaperBackgroundAndCrop } from "@/lib/media/image-processor";
import { useImagePaste } from "@/lib/media/useImagePaste";
import { setCachedStory } from "@/lib/data/story-cache";
import { soundEngine } from "@/lib/audio/sound-engine";
import type {
  CharacterAnalysis,
  CharacterRig,
  MotionArchetype,
  Story,
} from "@/types/doodledo";

type ScanStep = "camera" | "draw" | "analyzing" | "preview" | "generating";

export default function ScanCharacterPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<ScanStep>("camera");
  const [captureOrigin, setCaptureOrigin] = useState<"camera" | "draw">("camera");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [croppedImage, setCroppedImage] = useState<string | null>(null);
  const [characterName, setCharacterName] = useState("");
  const [characterType, setCharacterType] = useState("teman");
  const [archetype, setArchetype] = useState<MotionArchetype>("bouncy");
  const [dominantColors, setDominantColors] = useState<string[]>(["#8b6be8"]);
  const [visualTraits, setVisualTraits] = useState<string[]>([]);
  const [mood, setMood] = useState<string>("ceria");
  const [characterRig, setCharacterRig] = useState<CharacterRig | undefined>(
    undefined,
  );
  const [suggestedNames, setSuggestedNames] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const voiceName = useSpeechRecognition({
    onFinalTranscript: (text) => {
      const firstWord = text.trim().split(/\s+/)[0] ?? "";
      if (firstWord) {
        const clean = firstWord.slice(0, 9);
        setCharacterName(
          clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase()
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
        setCameraError("Kameranya belum bisa dipakai");
        return;
      }
      try {
        const stream = await openBackCameraStream();
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (active) setCameraError("Kameranya belum bisa dipakai");
      }
    }

    startCamera();
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [step]);

  const processAndAnalyze = useCallback(
    async (
      source: File | string,
      options?: { skipBackgroundRemoval?: boolean; origin?: "camera" | "draw" },
    ) => {
      setProcessing(true);
      setError(null);
      if (options?.origin) setCaptureOrigin(options.origin);
      try {
        const cleaned =
          options?.skipBackgroundRemoval ||
          (typeof source === "string" && source.startsWith("/demo/"))
            ? (source as string)
            : await removePaperBackgroundAndCrop(source);

        setCroppedImage(cleaned);
        setCharacterName("");
        setCharacterRig(undefined);
        setSuggestedNames([]);
        setStep("analyzing");

        const res = await fetch("/api/ai/analyze-character", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageDataUrl: cleaned }),
        });

        if (res.status === 401) {
          router.push("/play");
          return;
        }

        const fallbackNames = ["Kiko", "Bobo", "Milo"];
        if (res.ok) {
          const data = (await res.json()) as { analysis: CharacterAnalysis };
          setCharacterType(data.analysis.characterType);
          setArchetype(data.analysis.motionArchetype);
          setDominantColors(data.analysis.dominantColors);
          setVisualTraits(data.analysis.visualTraits ?? []);
          setMood(data.analysis.mood ?? "ceria");
          setCharacterRig(data.analysis.rig);
          const safeNames = (data.analysis.suggestedNames ?? [])
            .map((n) => n.trim().slice(0, 9))
            .filter(Boolean)
            .slice(0, 3);
          const finalNames = safeNames.length ? safeNames : fallbackNames;
          setSuggestedNames(finalNames);
          setCharacterName(finalNames[0]);
        } else {
          setSuggestedNames(fallbackNames);
          setCharacterName(fallbackNames[0]);
        }
        setStep("preview");
      } catch {
        setError("Gagal memproses gambar. Coba lagi, ya!");
        setStep(options?.origin ?? "camera");
      } finally {
        setProcessing(false);
      }
    },
    [router],
  );

  const handlePastedImage = useCallback(
    (file: File) => {
      void processAndAnalyze(file, { origin: "camera" });
    },
    [processAndAnalyze],
  );
  useImagePaste(step === "camera" && !processing, handlePastedImage);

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
    void processAndAnalyze(canvas.toDataURL("image/png"));
  };

  const handleCreateStory = async () => {
    if (!croppedImage) return;
    setStep("generating");
    setError(null);

    const finalName = characterName.trim() || suggestedNames[0] || "Gigo";

    try {
      const res = await fetch("/api/ai/generate-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterName: finalName,
          characterType,
          motionArchetype: archetype,
          dominantColors,
          visualTraits,
          mood,
          localHour: new Date().getHours(),
          characterImageDataUrl: croppedImage,
          characterRig,
        }),
      });
      if (!res.ok) throw new Error("Gagal membuat cerita");
      const data = (await res.json()) as { story: Story };
      setCachedStory(data.story);
      router.push(`/play/ar/${data.story.id}`);
    } catch {
      setError("Gagal membuat cerita. Coba lagi, ya!");
      setStep("preview");
    }
  };

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) void processAndAnalyze(file);
        e.target.value = "";
      }}
    />
  );

  // 3a/3d. Menganalisa gambar / Menyiapkan cerita
  if (step === "analyzing" || step === "generating") {
    const isAnalyzing = step === "analyzing";
    return (
      <main className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
        {/* Starry Night Room Background */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-window-night.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        <div className="relative z-10 flex w-full flex-col items-center">
          <div className="flex h-[210px] w-[210px] items-center justify-center">
            {croppedImage ? (
              <CharacterSprite
                src={croppedImage}
                alt={characterName || "Tokoh"}
                archetype={archetype}
                rig={characterRig}
                state={isAnalyzing ? "curious" : "idle"}
                size="md"
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src="/assets/kid/gigo-mascot.svg"
                alt=""
                className="h-[206px] w-[206px] object-contain"
              />
            )}
          </div>

          <div className="mt-6 w-full rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-7 shadow-[0_6px_0_#3a2316]">
            <p className="font-display text-[28px] leading-[1.25] text-[#3a2316]">
              {isAnalyzing ? (
                <>
                  Melihat gambarmu
                  <br />
                  sebentar ya…
                </>
              ) : (
                <>
                  Menyiapkan cerita
                  <br />
                  untuk {characterName.trim() || suggestedNames[0] || "Kiko"}…
                </>
              )}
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

  // 3b. Pratinjau & nama
  if (step === "preview" && croppedImage) {
    const displayName = characterName.trim() || suggestedNames[0] || "Gigo";

    return (
      <div className="relative flex flex-1 flex-col">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        <PlayHeader
          title="Siapa namanya?"
          onBack={() => {
            setCroppedImage(null);
            setStep(captureOrigin);
          }}
        />

        <main className="relative z-10 flex flex-1 flex-col justify-between px-5 pb-6 pt-6">
          {/* Character Preview */}
          <div className="flex flex-1 flex-col items-center justify-center">
            <CharacterSprite
              src={croppedImage}
              alt={displayName}
              archetype={archetype}
              rig={characterRig}
              state="idle"
              size="md"
            />
          </div>

          {/* Name Card */}
          <section className="rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] p-4 shadow-[0_6px_0_#3a2316]">
            <h2 className="text-center font-display text-[34px] leading-[1.1] text-[#3a2316]">
              {displayName}
            </h2>

            {/* Voice Name Button */}
            <button
              type="button"
              disabled={voiceName.isProcessing}
              onClick={() => {
                if (voiceName.isStarting) return;
                if (voiceName.isListening) {
                  voiceName.stop();
                } else {
                  void voiceName.start();
                }
              }}
              className={`mt-3 flex h-[66px] w-full items-center justify-center gap-3 rounded-[18px] border-4 border-[#3a2316] pb-1 font-display text-[25px] text-[#3a2316] shadow-[0_5px_0_#3a2316] transition-transform active:translate-y-[2px] disabled:opacity-60 ${
                voiceName.isListening
                  ? "bg-[#c93a28] text-white shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#8f2418]"
                  : "bg-[#f58a42] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#c75f1b]"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-mic.svg"
                alt=""
                className="h-[31px] w-[31px] object-contain"
              />
              <span>
                {voiceName.isProcessing
                  ? "Mendengar…"
                  : voiceName.isListening
                    ? "Berhenti"
                    : "Sebut Namanya"}
              </span>
            </button>

            {voiceName.error && (
              <p className="mt-2 text-center font-kid text-xs font-bold text-[#97380b]">
                {voiceName.error}
              </p>
            )}

            {/* 3 Name Suggestion Chips */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              {suggestedNames.slice(0, 3).map((n) => {
                const selected = displayName.toLowerCase() === n.toLowerCase();
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCharacterName(n)}
                    className={`flex h-[54px] min-w-0 items-center justify-center rounded-[14px] border-4 border-[#3a2316] px-1.5 font-display text-[18px] text-[#3a2316] transition-colors sm:text-[20px] ${
                      selected ? "bg-[#ffc83d]" : "bg-white"
                    }`}
                  >
                    <span className="truncate">{n}</span>
                  </button>
                );
              })}
            </div>

            {/* Manual Input Row */}
            <label className="mt-3 flex items-center gap-2.5">
              <span className="shrink-0 font-kid text-[17px] text-[#3a2316]">
                Atau ketik:
              </span>
              <input
                type="text"
                maxLength={9}
                value={characterName}
                onChange={(e) => setCharacterName(e.target.value.slice(0, 9))}
                placeholder="Nama tokoh"
                className="h-[48px] min-w-0 flex-1 rounded-[12px] border-[3px] border-[#3a2316] bg-white px-3 font-kid text-[18px] font-bold text-[#3a2316] outline-none focus:border-[#2e4a7d]"
              />
            </label>

            {error && (
              <p className="mt-2 rounded-[10px] border-2 border-[#97380b] bg-[#ffe0c2] px-3 py-1.5 text-center font-kid text-sm font-bold text-[#97380b]">
                {error}
              </p>
            )}
          </section>

          {/* Bottom Actions: Foto Ulang + Lanjut */}
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setCroppedImage(null);
                setStep(captureOrigin);
              }}
              className="flex h-[68px] items-center justify-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-4 pb-1 font-display text-[20px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-retake.svg"
                alt=""
                className="h-[25px] w-[25px] object-contain"
              />
              <span>{captureOrigin === "draw" ? "Gambar Ulang" : "Foto Ulang"}</span>
            </button>

            <button
              type="button"
              onClick={handleCreateStory}
              className="flex h-[68px] flex-1 items-center justify-center gap-2 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[28px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
            >
              <span>Lanjut</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-arrow-right.svg"
                alt=""
                className="h-[30px] w-[30px] object-contain"
              />
            </button>
          </div>
        </main>
        {hiddenFileInput}
      </div>
    );
  }

  const modeTabs = (
    <div className="relative z-20 flex gap-2 border-b-4 border-[#3a2316] bg-[#f2ddb0] px-4 py-2.5">
      <button
        type="button"
        onClick={() => setStep("camera")}
        className={`flex h-[46px] flex-1 items-center justify-center gap-2 rounded-[13px] border-[3px] border-[#3a2316] pb-0.5 font-display text-[18px] transition-colors ${
          step === "camera"
            ? "bg-[#ffc83d] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#d99a12]"
            : "bg-[#fff7e3] text-[#6b5138]"
        }`}
      >
        <Camera className="h-5 w-5 stroke-[2.5]" />
        <span>Foto Kertas</span>
      </button>
      <button
        type="button"
        onClick={() => setStep("draw")}
        className={`flex h-[46px] flex-1 items-center justify-center gap-2 rounded-[13px] border-[3px] border-[#3a2316] pb-0.5 font-display text-[18px] transition-colors ${
          step === "draw"
            ? "bg-[#ffc83d] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#d99a12]"
            : "bg-[#fff7e3] text-[#6b5138]"
        }`}
      >
        <Pencil className="h-5 w-5 stroke-[2.5]" />
        <span>Gambar di Layar</span>
      </button>
    </div>
  );

  // 3e. Gambar langsung di layar (In-App Drawing Canvas)
  if (step === "draw") {
    return (
      <div className="relative flex flex-1 flex-col bg-[#8fd3c8]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <PlayHeader title="Gambar tokohmu" backHref="/play" />
        {modeTabs}
        <div className="relative z-10 flex flex-1 flex-col">
          <DrawingCanvas
            disabled={processing}
            onFinishDrawing={(stickerDataUrl) => {
              void processAndAnalyze(stickerDataUrl, {
                skipBackgroundRemoval: true,
                origin: "draw",
              });
            }}
          />
        </div>
        {hiddenFileInput}
      </div>
    );
  }

  const handleImageDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (processing) return;
    const file = Array.from(e.dataTransfer.files).find((f) =>
      f.type.startsWith("image/"),
    );
    if (file) void processAndAnalyze(file, { origin: "camera" });
  };

  // 3c. Kamera ditolak
  if (cameraError) {
    return (
      <div
        className="relative flex flex-1 flex-col"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleImageDrop}
      >
        {/* Cozy Day Room Background */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-window-day.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        <PlayHeader title="Foto gambarmu" backHref="/play" />
        {modeTabs}

        <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-[22px] pb-10 pt-20">
          <div className="relative w-full rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-6 py-7 text-center shadow-[0_6px_0_#3a2316]">
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
            />

            <div className="mx-auto flex h-[76px] w-[76px] items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/kid/icon-camera.svg"
                alt=""
                className="h-[64px] w-[64px] object-contain"
              />
            </div>

            <h2 className="mt-3 font-display text-[28px] leading-[1.2] text-[#3a2316]">
              Kameranya belum bisa dipakai
            </h2>
            <p className="mt-2 font-kid text-[21px] leading-[1.45] text-[#3a2316]">
              Tidak apa-apa. Pilih foto gambarmu dari galeri HP.
            </p>
          </div>

          <button
            type="button"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
            className="mt-7 flex h-[78px] w-full items-center justify-center gap-3 rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[30px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/icon-upload-lg.svg"
              alt=""
              className="h-[37px] w-[37px] object-contain"
            />
            <span>Upload Foto</span>
          </button>
        </main>

        {hiddenFileInput}
      </div>
    );
  }

  // 3. Foto & Beri Nama Gambar (Live Camera Viewfinder)
  return (
    <div
      className="relative flex flex-1 flex-col bg-[#b88b5a]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleImageDrop}
    >
      <PlayHeader title="Foto gambarmu" backHref="/play" />
      {modeTabs}

      {/* Camera Viewfinder Area */}
      <main className="relative flex flex-1 flex-col overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Instruction Pill */}
        <div className="relative z-10 px-5 pt-4">
          <div className="flex h-[56px] items-center justify-center rounded-[14px] border-4 border-[#3a2316] bg-[#fff7e3] px-4">
            <p className="font-kid text-center text-[20px] font-bold text-[#3a2316]">
              Taruh kertas di dalam bingkai
            </p>
          </div>
        </div>

        {/* 4 Yellow Corner Framing Brackets */}
        <div className="pointer-events-none relative z-10 mx-10 my-7 flex-1">
          <span className="absolute left-0 top-0 h-[55px] w-[55px] rounded-tl-[20px] border-l-[9px] border-t-[9px] border-[#ffc83d]" />
          <span className="absolute right-0 top-0 h-[55px] w-[55px] rounded-tr-[20px] border-r-[9px] border-t-[9px] border-[#ffc83d]" />
          <span className="absolute bottom-0 left-0 h-[55px] w-[55px] rounded-bl-[20px] border-b-[9px] border-l-[9px] border-[#ffc83d]" />
          <span className="absolute bottom-0 right-0 h-[55px] w-[55px] rounded-br-[20px] border-b-[9px] border-r-[9px] border-[#ffc83d]" />
        </div>
      </main>

      {/* Bottom Wood Control Dock */}
      <footer className="relative z-20 flex h-[151px] shrink-0 items-center justify-center border-t-[5px] border-[#3a2316] bg-[#6b3d22] px-4">
        {/* Center Big Green Shutter Button */}
        <button
          type="button"
          onClick={handleCapture}
          disabled={processing}
          aria-label="Jepret foto"
          className="flex h-[92px] w-[92px] items-center justify-center rounded-full border-[5px] border-[#3a2316] bg-[#74c947] pb-1 shadow-[0_0_0_7px_#fff7e3,0_0_0_11px_#3a2316,inset_0_-8px_0_5px_#4e9c2b] transition-transform active:scale-95 disabled:opacity-60"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/kid/icon-shutter-cam.svg"
            alt=""
            className="h-[48px] w-[48px] object-contain"
          />
        </button>

        {/* Right Upload Foto Button */}
        <button
          type="button"
          disabled={processing}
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

      {hiddenFileInput}
    </div>
  );
}
