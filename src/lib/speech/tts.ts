"use client";

import { soundEngine } from "@/lib/audio/sound-engine";

let activeAudio: HTMLAudioElement | null = null;
let activeAbort: AbortController | null = null;
let speakGeneration = 0;

const audioUrlCache = new Map<string, string>();
const inFlightEdge = new Map<string, Promise<string>>();
const MAX_CACHE_ENTRIES = 240;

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

    return blob;
  } finally {
    window.clearTimeout(timeoutId);
    signal.removeEventListener("abort", onParentAbort);
  }
}

function speakWithBrowserFallback(text: string, rate: number) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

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

function playBlobUrl(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    }
    const audio = new Audio(url);
    activeAudio = audio;
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error("Audio playback failed"));
    audio.play().catch(reject);
  });
}

function storeAudioCache(key: string, url: string) {
  if (audioUrlCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioUrlCache.keys().next().value;
    if (oldestKey) {
      const oldUrl = audioUrlCache.get(oldestKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      audioUrlCache.delete(oldestKey);
    }
  }
  audioUrlCache.set(key, url);
}

async function fetchEdgeAudioUrl(
  text: string,
  rateBucket: number,
  signal?: AbortSignal,
): Promise<string> {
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
      storeAudioCache(cacheKey, blobUrl);
      return blobUrl;
    } finally {
      signal?.removeEventListener("abort", onParentAbort);
      inFlightEdge.delete(cacheKey);
    }
  })();

  inFlightEdge.set(cacheKey, promise);
  return promise;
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

export async function prefetchIndonesian(
  text: string,
  options?: { rate?: number; signal?: AbortSignal },
): Promise<void> {
  if (typeof window === "undefined") return;
  const cleaned = text.trim();
  if (!cleaned || options?.signal?.aborted) return;
  const rate = options?.rate ?? 0.95;
  const rateBucket = Math.round(rate * 20) / 20;
  try {
    await fetchEdgeAudioUrl(cleaned, rateBucket, options?.signal);
  } catch {
    // Silent background warm-up; speakIndonesian handles fallback if needed.
  }
}

/**
 * Warms TTS audio for a list of unique words in small concurrent batches so
 * tapping any word on the story or practice screen plays near-instantly.
 */
export async function prefetchIndonesianWords(
  words: string[],
  options?: { rate?: number; concurrency?: number; signal?: AbortSignal },
): Promise<void> {
  if (typeof window === "undefined") return;
  const rate = options?.rate ?? 0.78;
  const rateBucket = Math.round(rate * 20) / 20;
  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 3, 4));
  const signal = options?.signal;

  const queue: string[] = [];
  const seen = new Set<string>();
  for (const raw of words) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    const cacheKey = `${rateBucket.toFixed(2)}::${lower}`;
    if (seen.has(lower) || audioUrlCache.has(cacheKey)) continue;
    seen.add(lower);
    queue.push(cleaned);
  }
  if (!queue.length) return;

  let cursor = 0;
  const worker = async () => {
    while (cursor < queue.length && !signal?.aborted) {
      const nextWord = queue[cursor++];
      if (!nextWord) break;
      try {
        await fetchEdgeAudioUrl(nextWord, rateBucket, signal);
      } catch {
        // Ignore individual prefetch failures or aborts
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()),
  );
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

  const cacheKey = `${rateBucket.toFixed(2)}::${cleaned.toLowerCase()}`;
  const abort = new AbortController();
  activeAbort = abort;

  try {
    const url = await fetchEdgeAudioUrl(cleaned, rateBucket, abort.signal);
    if (myGen !== speakGeneration) {
      soundEngine.setTtsActive(false);
      return;
    }

    try {
      await playBlobUrl(url);
    } catch {
      URL.revokeObjectURL(url);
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

  // Fallback: Browser Web Speech Synthesis
  speakWithBrowserFallback(cleaned, rate);
  window.setTimeout(() => soundEngine.setTtsActive(false), 2600);
}
