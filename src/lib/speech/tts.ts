"use client";

import { setSpeechStatus } from "./status-store";
import { soundEngine } from "@/lib/audio/sound-engine";

interface PendingRequest {
  resolve: (wav: ArrayBuffer) => void;
  reject: (err: Error) => void;
}

interface CachedAudio {
  url: string;
  nativeRateApplied: boolean;
}

let worker: Worker | null = null;
let requestSeq = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeAbort: AbortController | null = null;
let speakGeneration = 0;

const pending = new Map<number, PendingRequest>();
const audioUrlCache = new Map<string, CachedAudio>();
const MAX_CACHE_ENTRIES = 120;

function getWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }
  if (!worker) {
    worker = new Worker(new URL("./piper-worker.ts", import.meta.url), {
      type: "module",
    });

    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data as {
        type: "status" | "audio" | "done" | "error";
        id?: number;
        state?: "loading" | "ready" | "working";
        progress?: number;
        wav?: ArrayBuffer;
        message?: string;
      };

      if (msg.type === "status") {
        setSpeechStatus({
          ttsEngine: "piper",
          ttsState: msg.state ?? "ready",
          ttsProgress: msg.progress ?? null,
          ttsError: null,
        });
        return;
      }

      if (msg.type === "audio" && typeof msg.id === "number" && msg.wav) {
        const req = pending.get(msg.id);
        pending.delete(msg.id);
        req?.resolve(msg.wav);
        return;
      }

      if (msg.type === "done" && typeof msg.id === "number") {
        const req = pending.get(msg.id);
        pending.delete(msg.id);
        req?.resolve(new ArrayBuffer(0));
        return;
      }

      if (msg.type === "error") {
        if (typeof msg.id === "number") {
          const req = pending.get(msg.id);
          pending.delete(msg.id);
          req?.reject(new Error(msg.message || "Piper TTS error"));
        }
      }
    };

    worker.onerror = () => {
      pending.forEach((req) => req.reject(new Error("Piper worker crashed")));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

function synthesizeViaPiper(text: string): Promise<ArrayBuffer> {
  const w = getWorker();
  if (!w) return Promise.reject(new Error("Web Worker unavailable"));

  return new Promise((resolve, reject) => {
    const id = ++requestSeq;
    pending.set(id, { resolve, reject });
    w.postMessage({ type: "synthesize", id, text });
  });
}

async function synthesizeViaEdgeTts(
  text: string,
  rate: number,
  signal: AbortSignal,
): Promise<Blob> {
  const attemptAbort = new AbortController();
  const onParentAbort = () => attemptAbort.abort();
  signal.addEventListener("abort", onParentAbort, { once: true });

  const timeoutId = window.setTimeout(() => {
    attemptAbort.abort();
  }, 11000);

  try {
    setSpeechStatus({
      ttsEngine: "edge",
      ttsState: "working",
      ttsProgress: null,
      ttsError: null,
    });

    const res = await fetch("/api/ai/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, rate }),
      signal: attemptAbort.signal,
    });

    if (!res.ok) {
      throw new Error(`Edge TTS HTTP ${res.status}`);
    }

    const blob = await res.blob();
    if (!blob.size) {
      throw new Error("Empty Edge TTS audio");
    }

    setSpeechStatus({
      ttsEngine: "edge",
      ttsState: "ready",
      ttsProgress: null,
      ttsError: null,
    });

    return blob;
  } finally {
    window.clearTimeout(timeoutId);
    signal.removeEventListener("abort", onParentAbort);
  }
}

function speakWithBrowserFallback(text: string, rate: number) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  setSpeechStatus({ ttsEngine: "browser", ttsState: "ready" });

  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) {
    synth.cancel();
  }

  // Small delay prevents Chromium from cancelling the newly queued utterance
  window.setTimeout(() => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "id-ID";
    utterance.rate = rate;
    utterance.pitch = 1.02;

    const voices = synth.getVoices();
    const idVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("id")) ??
      voices.find((v) => v.name.toLowerCase().includes("indonesia"));
    if (idVoice) utterance.voice = idVoice;

    synth.speak(utterance);
  }, 40);
}

function playBlobUrl(url: string, playbackRate: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    }
    const audio = new Audio(url);
    audio.playbackRate = Math.max(0.5, Math.min(1.5, playbackRate));
    activeAudio = audio;
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error("Audio playback failed"));
    audio.play().catch(reject);
  });
}

function storeAudioCache(key: string, entry: CachedAudio) {
  if (audioUrlCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioUrlCache.keys().next().value;
    if (oldestKey) {
      const old = audioUrlCache.get(oldestKey);
      if (old) URL.revokeObjectURL(old.url);
      audioUrlCache.delete(oldestKey);
    }
  }
  audioUrlCache.set(key, entry);
}

export function stopSpeaking() {
  speakGeneration++;
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  soundEngine.setTtsActive(false);
}

export function preloadIndonesianVoice() {
  // Edge Neural TTS is streamed on demand with server + client caching,
  // so we mark it ready without downloading heavy offline models up front.
  setSpeechStatus({
    ttsEngine: "edge",
    ttsState: "ready",
    ttsProgress: null,
    ttsError: null,
  });
}

const inFlightEdge = new Map<string, Promise<CachedAudio>>();

async function fetchEdgeAudioEntry(
  text: string,
  rateBucket: number,
  signal?: AbortSignal,
): Promise<CachedAudio> {
  const cacheKey = `${rateBucket.toFixed(2)}::${text.toLowerCase()}`;
  const cached = audioUrlCache.get(cacheKey);
  if (cached) return cached;

  const existing = inFlightEdge.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    const controller = new AbortController();
    const onParentAbort = () => controller.abort();
    signal?.addEventListener("abort", onParentAbort, { once: true });
    try {
      const mp3Blob = await synthesizeViaEdgeTts(
        text,
        rateBucket,
        controller.signal,
      );
      const blobUrl = URL.createObjectURL(mp3Blob);
      const entry: CachedAudio = { url: blobUrl, nativeRateApplied: true };
      storeAudioCache(cacheKey, entry);
      return entry;
    } finally {
      signal?.removeEventListener("abort", onParentAbort);
      inFlightEdge.delete(cacheKey);
    }
  })();

  inFlightEdge.set(cacheKey, promise);
  return promise;
}

export async function prefetchIndonesian(
  text: string,
  options?: { rate?: number },
): Promise<void> {
  if (typeof window === "undefined") return;
  const cleaned = text.trim();
  if (!cleaned) return;
  const rate = options?.rate ?? 0.95;
  const rateBucket = Math.round(rate * 20) / 20;
  try {
    await fetchEdgeAudioEntry(cleaned, rateBucket);
  } catch {
    // Silent background warm-up; speakIndonesian handles fallback if needed.
  }
}

export async function speakIndonesian(
  text: string,
  options?: { rate?: number },
): Promise<void> {
  if (typeof window === "undefined") return;
  const cleaned = text.trim();
  if (!cleaned) return;

  const rate = options?.rate ?? 0.95;
  const rateBucket = Math.round(rate * 20) / 20;
  const myGen = ++speakGeneration;
  soundEngine.setTtsActive(true);

  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }

  // 1. Primary: Microsoft Edge Neural TTS (id-ID-GadisNeural) via /api/ai/tts
  // Single request per passage lets Edge TTS handle natural sentence pauses
  // without multi-round-trip network gaps, and deduplicates with prefetch.
  const cacheKey = `${rateBucket.toFixed(2)}::${cleaned.toLowerCase()}`;
  const abort = new AbortController();
  activeAbort = abort;

  try {
    const entry = await fetchEdgeAudioEntry(cleaned, rateBucket, abort.signal);
    if (myGen !== speakGeneration) {
      soundEngine.setTtsActive(false);
      return;
    }

    try {
      await playBlobUrl(entry.url, entry.nativeRateApplied ? 1 : rate);
    } catch {
      URL.revokeObjectURL(entry.url);
      audioUrlCache.delete(cacheKey);
      throw new Error("Cached Edge audio playback failed");
    }

    soundEngine.setTtsActive(false);
    return;
  } catch {
    if (myGen !== speakGeneration) {
      soundEngine.setTtsActive(false);
      return;
    }
  } finally {
    if (activeAbort === abort) activeAbort = null;
  }

  // 2. Offline Fallback: Piper Neural ONNX Worker
  try {
    const cacheKey = `${rateBucket.toFixed(2)}::${cleaned.toLowerCase()}`;
    const wav = await synthesizeViaPiper(cleaned);
    if (myGen !== speakGeneration) {
      soundEngine.setTtsActive(false);
      return;
    }

    const blobUrl = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    storeAudioCache(cacheKey, { url: blobUrl, nativeRateApplied: false });
    await playBlobUrl(blobUrl, rate);
    soundEngine.setTtsActive(false);
    return;
  } catch (err) {
    if (myGen !== speakGeneration) {
      soundEngine.setTtsActive(false);
      return;
    }
    setSpeechStatus({
      ttsEngine: "browser",
      ttsState: "error",
      ttsError: err instanceof Error ? err.message : "TTS error",
    });
    // 3. Last Resort: Browser Web Speech Synthesis
    speakWithBrowserFallback(cleaned, rate);
    window.setTimeout(() => soundEngine.setTtsActive(false), 2600);
  }
}
