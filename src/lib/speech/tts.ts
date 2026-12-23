"use client";

import { setSpeechStatus } from "./status-store";

interface PendingRequest {
  resolve: (wav: ArrayBuffer) => void;
  reject: (err: Error) => void;
}

let worker: Worker | null = null;
let requestSeq = 0;
let activeAudio: HTMLAudioElement | null = null;
let speakGeneration = 0;

const pending = new Map<number, PendingRequest>();
const wavUrlCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 100;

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

function playBlobUrl(url: string, rate: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    }
    const audio = new Audio(url);
    audio.playbackRate = Math.max(0.5, Math.min(1.5, rate));
    activeAudio = audio;
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error("Audio playback failed"));
    audio.play().catch(reject);
  });
}

export function stopSpeaking() {
  speakGeneration++;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function preloadIndonesianVoice() {
  const w = getWorker();
  if (!w) return;
  const id = ++requestSeq;
  pending.set(id, { resolve: () => {}, reject: () => {} });
  w.postMessage({ type: "preload", id });
}

export async function speakIndonesian(
  text: string,
  options?: { rate?: number },
): Promise<void> {
  if (typeof window === "undefined") return;
  const cleaned = text.trim();
  if (!cleaned) return;

  const rate = options?.rate ?? 0.95;
  const myGen = ++speakGeneration;

  const cacheKey = cleaned.toLowerCase();
  const cachedUrl = wavUrlCache.get(cacheKey);
  if (cachedUrl) {
    try {
      await playBlobUrl(cachedUrl, rate);
      return;
    } catch {
      wavUrlCache.delete(cacheKey);
    }
  }

  try {
    const wav = await synthesizeViaPiper(cleaned);
    if (myGen !== speakGeneration) return;

    const blobUrl = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    if (wavUrlCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = wavUrlCache.keys().next().value;
      if (oldestKey) {
        const oldUrl = wavUrlCache.get(oldestKey);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        wavUrlCache.delete(oldestKey);
      }
    }
    wavUrlCache.set(cacheKey, blobUrl);

    await playBlobUrl(blobUrl, rate);
  } catch (err) {
    if (myGen !== speakGeneration) return;
    setSpeechStatus({
      ttsEngine: "browser",
      ttsState: "error",
      ttsError: err instanceof Error ? err.message : "TTS error",
    });
    speakWithBrowserFallback(cleaned, rate);
  }
}
