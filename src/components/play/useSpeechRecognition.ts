"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeBlobTo16kMono, blobToBase64 } from "@/lib/speech/audio-recorder";
import { evaluateReading } from "@/lib/speech/evaluator";
import { soundEngine } from "@/lib/audio/sound-engine";

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart?: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

/**
 * Remember across clicks in this tab if browser Web Speech API is unavailable
 * (e.g., Brave blocks Google Speech servers, or Chromium Linux lacks keys),
 * preventing repeated Red -> Orange -> Red UI blips on every tap.
 */
let webSpeechUnavailable = false;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

async function isBraveBrowser(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & {
    brave?: { isBrave?: () => Promise<boolean> };
  };
  if (!nav.brave?.isBrave) return false;
  try {
    return await nav.brave.isBrave();
  } catch {
    return false;
  }
}

function getSupportedRecorderMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

function isPcmAudible(pcm: Float32Array): boolean {
  if (!pcm.length) return false;
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const abs = Math.abs(pcm[i]);
    if (abs > peak) peak = abs;
    sumSq += pcm[i] * pcm[i];
  }
  const rms = Math.sqrt(sumSq / pcm.length);
  return peak >= 0.015 || rms >= 0.004;
}

/**
 * Safely merges SpeechRecognitionResultList while avoiding the Android Chrome
 * continuous-mode quirk where earlier transcripts repeat across result indices.
 */
function extractSessionTranscript(
  results: SpeechRecognitionEventLike["results"],
): string {
  let finalPart = "";
  let interimPart = "";

  for (let i = 0; i < results.length; i++) {
    const chunk = (results[i]?.[0]?.transcript ?? "").trim();
    if (!chunk) continue;

    if (results[i].isFinal) {
      if (
        finalPart &&
        chunk.toLowerCase().startsWith(finalPart.toLowerCase())
      ) {
        finalPart = chunk;
      } else {
        finalPart = finalPart ? `${finalPart} ${chunk}` : chunk;
      }
    } else {
      interimPart = interimPart ? `${interimPart} ${chunk}` : chunk;
    }
  }

  if (
    finalPart &&
    interimPart &&
    interimPart.toLowerCase().startsWith(finalPart.toLowerCase())
  ) {
    return interimPart;
  }
  return [finalPart, interimPart].filter(Boolean).join(" ").trim();
}

async function requestGeminiTranscription(
  blob: Blob,
  context: { characterName?: string },
  externalSignal?: AbortSignal,
): Promise<string> {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onParentAbort, { once: true });
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  try {
    const audioBase64 = await blobToBase64(blob);
    if (controller.signal.aborted) return "";
    const res = await fetch("/api/ai/transcribe-audio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioBase64,
        mimeType: blob.type || "audio/webm",
        characterName: context.characterName,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return "";
    const data = (await res.json()) as { transcript?: string };
    return (data.transcript ?? "").trim();
  } catch {
    return "";
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", onParentAbort);
  }
}

export function useSpeechRecognition(options?: {
  onFinalTranscript?: (text: string) => void;
  /** Keep mic open across breathing pauses until user clicks Stop (default: true). */
  continuous?: boolean;
  /** Optional auto-stop silence timeout in ms (default: 0 = manual Stop button only). */
  silenceTimeoutMs?: number;
  /** Enable rolling incremental transcription during fallback recording (Brave/Firefox). */
  liveFallback?: boolean;
  /** Target story/word text for fallback Gemini transcription disambiguation. */
  expectedText?: string;
  /** Custom character name for fallback Gemini transcription disambiguation. */
  characterName?: string;
}) {
  const keepOpen = options?.continuous ?? true;
  const silenceTimeoutMs = options?.silenceTimeoutMs ?? 0;
  const liveFallback = options?.liveFallback ?? false;

  const [isStarting, setIsStarting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onFinalRef = useRef(options?.onFinalTranscript);
  const expectedTextRef = useRef(options?.expectedText);
  const characterNameRef = useRef(options?.characterName);
  useEffect(() => {
    onFinalRef.current = options?.onFinalTranscript;
    expectedTextRef.current = options?.expectedText;
    characterNameRef.current = options?.characterName;
  }, [options?.onFinalTranscript, options?.expectedText, options?.characterName]);

  const micBusy = isStarting || isListening || isProcessing;
  useEffect(() => {
    if (!micBusy) return;
    soundEngine.setMicActive(true);
    return () => {
      soundEngine.setMicActive(false);
    };
  }, [micBusy]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Live fallback voice-activity & incremental transcription refs
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const liveTimerRef = useRef<number | null>(null);
  const liveAbortRef = useRef<AbortController | null>(null);
  const liveInFlightRef = useRef(false);
  const hasNewVoiceRef = useRef(false);
  const lastLiveChunksRef = useRef(0);
  const recordingStartMsRef = useRef(0);

  const isStartingRef = useRef(false);
  const isListeningRef = useRef(false);
  const isProcessingRef = useRef(false);
  const committedPrefixRef = useRef("");
  const currentSegmentRef = useRef("");
  const latestTextRef = useRef("");
  const manualStopRef = useRef(false);
  const finalizedRef = useRef(false);
  const switchingToFallbackRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const webStartGuardRef = useRef<number | null>(null);

  const setStartingState = useCallback((v: boolean) => {
    isStartingRef.current = v;
    setIsStarting(v);
  }, []);

  const setListeningState = useCallback((v: boolean) => {
    isListeningRef.current = v;
    setIsListening(v);
  }, []);

  const setProcessingState = useCallback((v: boolean) => {
    isProcessingRef.current = v;
    setIsProcessing(v);
  }, []);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (webStartGuardRef.current !== null) {
      window.clearTimeout(webStartGuardRef.current);
      webStartGuardRef.current = null;
    }
  }, []);

  const stopLivePolling = useCallback(() => {
    if (liveTimerRef.current !== null) {
      window.clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (liveAbortRef.current) {
      liveAbortRef.current.abort();
      liveAbortRef.current = null;
    }
    liveInFlightRef.current = false;
    if (meterCtxRef.current) {
      void meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
  }, []);

  const cleanupStream = useCallback(() => {
    stopLivePolling();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, [stopLivePolling]);

  const finalizeWebSpeech = useCallback(() => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    clearTimers();
    setStartingState(false);
    setListeningState(false);

    const finalText = latestTextRef.current.trim();
    if (finalText) {
      onFinalRef.current?.(finalText);
    } else if (manualStopRef.current) {
      setError(
        "Suara belum terdengar. Coba tekan Baca Nyaring dan bacakan dengan jelas ya.",
      );
    }
  }, [clearTimers, setListeningState, setStartingState]);

  const stop = useCallback(() => {
    manualStopRef.current = true;
    clearTimers();
    stopLivePolling();

    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        rec.stop();
      } catch {
        finalizeWebSpeech();
      }
      window.setTimeout(() => {
        if (!finalizedRef.current && manualStopRef.current) {
          finalizeWebSpeech();
        }
      }, 450);
      return;
    }

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      const rec = mediaRecorderRef.current;
      const liveSnapshot = latestTextRef.current.trim();
      const liveAlreadyComplete =
        Boolean(liveSnapshot) &&
        Boolean(expectedTextRef.current) &&
        evaluateReading(
          expectedTextRef.current!,
          liveSnapshot,
          undefined,
          { characterName: characterNameRef.current },
        ).missedWords.length === 0;
      const canReuseLive =
        liveFallback &&
        Boolean(liveSnapshot) &&
        (!hasNewVoiceRef.current || liveAlreadyComplete);

      if (canReuseLive) {
        // 0ms fast path: all words already matched or no new voice since last live pass
        rec.onstop = null;
        mediaRecorderRef.current = null;
        try {
          rec.stop();
        } catch {
          // ignore
        }
        cleanupStream();
        setStartingState(false);
        setListeningState(false);
        setProcessingState(false);
        setTranscript(liveSnapshot);
        onFinalRef.current?.(liveSnapshot);
        return;
      }

      // Transition directly from Listening -> Processing in the same tick
      // so the button never blips back to "Baca Nyaring" while onstop fires.
      setStartingState(false);
      setListeningState(false);
      setProcessingState(true);
      try {
        rec.stop();
      } catch {
        cleanupStream();
        mediaRecorderRef.current = null;
        setProcessingState(false);
      }
      return;
    }

    finalizeWebSpeech();
  }, [
    cleanupStream,
    clearTimers,
    finalizeWebSpeech,
    liveFallback,
    setListeningState,
    setProcessingState,
    setStartingState,
    stopLivePolling,
  ]);

  const resetSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (silenceTimeoutMs > 0 && typeof window !== "undefined") {
      silenceTimerRef.current = window.setTimeout(() => {
        stop();
      }, silenceTimeoutMs);
    }
  }, [silenceTimeoutMs, stop]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      finalizedRef.current = true;
      clearTimers();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupStream();
    };
  }, [cleanupStream, clearTimers]);

  /**
   * Single-mic Gemini Audio fallback (Brave, Firefox, or when Web Speech
   * throws network/service-not-allowed). Supports rolling incremental live
   * transcription (Option A) so words light up progressively while reading.
   */
  const startRecorderFallback = useCallback(async () => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setStartingState(false);
      setListeningState(false);
      setError("Mic butuh HTTPS atau localhost.");
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setStartingState(false);
      setListeningState(false);
      setError("Browser tidak mendukung rekaman audio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (manualStopRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        setStartingState(false);
        setListeningState(false);
        return;
      }
      streamRef.current = stream;

      const mimeType = getSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      hasNewVoiceRef.current = false;
      lastLiveChunksRef.current = 0;
      recordingStartMsRef.current = Date.now();

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      // Lightweight local voice-activity detector so rolling live passes
      // only hit Gemini when the child is actually speaking.
      if (liveFallback && typeof window !== "undefined") {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          try {
            const ctx = new AudioCtx();
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            source.connect(analyser);
            meterCtxRef.current = ctx;

            const samples = new Float32Array(analyser.fftSize);
            meterTimerRef.current = window.setInterval(() => {
              analyser.getFloatTimeDomainData(samples);
              let peak = 0;
              for (let i = 0; i < samples.length; i++) {
                const abs = Math.abs(samples[i]);
                if (abs > peak) peak = abs;
              }
              if (peak >= 0.018) {
                hasNewVoiceRef.current = true;
              }
            }, 120);
          } catch {
            // If AudioContext fails, fall back to chunk-based live polling
            hasNewVoiceRef.current = true;
          }
        } else {
          hasNewVoiceRef.current = true;
        }

        liveTimerRef.current = window.setInterval(() => {
          if (
            manualStopRef.current ||
            liveInFlightRef.current ||
            recorder.state !== "recording"
          ) {
            return;
          }
          const chunkCount = chunksRef.current.length;
          if (chunkCount <= lastLiveChunksRef.current) return;
          if (!hasNewVoiceRef.current) return;

          const snapshotBlob = new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (snapshotBlob.size < 400) return;

          liveInFlightRef.current = true;
          hasNewVoiceRef.current = false;
          lastLiveChunksRef.current = chunkCount;

          const abort = new AbortController();
          liveAbortRef.current = abort;

          void requestGeminiTranscription(
            snapshotBlob,
            {
              characterName: characterNameRef.current,
            },
            abort.signal,
          )
            .then((liveText) => {
              if (abort.signal.aborted || manualStopRef.current) return;
              if (!liveText) return;
              // Physical speech-rate sanity check (guards against audio hallucination spikes)
              const elapsedSec = Math.max(
                1,
                (Date.now() - recordingStartMsRef.current) / 1000,
              );
              const liveWordCount = liveText.split(/\s+/).filter(Boolean).length;
              const maxPlausibleWords = Math.max(8, Math.ceil(elapsedSec * 5.5) + 4);
              if (liveWordCount > maxPlausibleWords) return;

              latestTextRef.current = liveText;
              setTranscript(liveText);
            })
            .finally(() => {
              liveInFlightRef.current = false;
              if (liveAbortRef.current === abort) liveAbortRef.current = null;
            });
        }, 1600);
      }

      recorder.onstop = async () => {
        const hadNewVoice = hasNewVoiceRef.current;
        const liveSnapshot = latestTextRef.current.trim();
        const liveAlreadyComplete =
          Boolean(liveSnapshot) &&
          Boolean(expectedTextRef.current) &&
          evaluateReading(
            expectedTextRef.current!,
            liveSnapshot,
            undefined,
            { characterName: characterNameRef.current },
          ).missedWords.length === 0;
        // Note: recorder.stop() always flushes one final trailing chunk even during
        // silence, so check voice activity or 100% completion instead of chunk count.
        const canReuseLive =
          liveFallback &&
          Boolean(liveSnapshot) &&
          (!hadNewVoice || liveAlreadyComplete);

        cleanupStream();
        mediaRecorderRef.current = null;
        setStartingState(false);
        setListeningState(false);

        if (canReuseLive) {
          setTranscript(liveSnapshot);
          onFinalRef.current?.(liveSnapshot);
          setProcessingState(false);
          return;
        }

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 200) {
          setProcessingState(false);
          setError("Suara terlalu singkat. Coba lagi.");
          return;
        }

        setProcessingState(true);
        setError(null);
        try {
          const pcm16k = await decodeBlobTo16kMono(blob);
          if (!isPcmAudible(pcm16k)) {
            if (liveSnapshot) {
              onFinalRef.current?.(liveSnapshot);
              return;
            }
            setError(
              "Suara belum terdengar. Coba tekan Baca Nyaring dan bacakan dengan jelas ya.",
            );
            return;
          }

          const text =
            (await requestGeminiTranscription(blob, {
              characterName: characterNameRef.current,
            })) || liveSnapshot;

          if (!text) {
            setError("Suara tidak terdeteksi. Coba lebih jelas.");
            return;
          }

          latestTextRef.current = text;
          setTranscript(text);
          onFinalRef.current?.(text);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Gagal memproses suara.",
          );
        } finally {
          setProcessingState(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(liveFallback ? 1000 : undefined);
      setStartingState(false);
      setListeningState(true);
    } catch {
      cleanupStream();
      setStartingState(false);
      setListeningState(false);
      setError("Izin mikrofon ditolak.");
    }
  }, [
    cleanupStream,
    liveFallback,
    setListeningState,
    setProcessingState,
    setStartingState,
  ]);

  const startWebSpeechSession = useCallback(
    (Ctor: SpeechCtor) => {
      const launchSession = () => {
        const rec = new Ctor();
        rec.lang = "id-ID";
        rec.continuous = keepOpen;
        rec.interimResults = true;

        const markStarted = () => {
          if (recognitionRef.current !== rec || switchingToFallbackRef.current) {
            return;
          }
          if (webStartGuardRef.current !== null) {
            window.clearTimeout(webStartGuardRef.current);
            webStartGuardRef.current = null;
          }
          setStartingState(false);
          setListeningState(true);
          resetSilenceTimer();
        };

        rec.onstart = () => {
          markStarted();
        };

        rec.onresult = (event) => {
          markStarted();
          const seg = extractSessionTranscript(event.results);
          currentSegmentRef.current = seg;
          const combined = [
            committedPrefixRef.current,
            currentSegmentRef.current,
          ]
            .filter(Boolean)
            .join(" ")
            .trim();
          if (combined !== latestTextRef.current) {
            resetSilenceTimer();
          }
          latestTextRef.current = combined;
          setTranscript(combined);
        };

        rec.onerror = (event) => {
          const code = event.error;
          if (code === "not-allowed") {
            manualStopRef.current = true;
            finalizedRef.current = true;
            recognitionRef.current = null;
            clearTimers();
            setStartingState(false);
            setListeningState(false);
            setError("Izin mikrofon ditolak.");
            return;
          }
          if (
            code === "network" ||
            code === "service-not-allowed" ||
            code === "language-not-supported" ||
            code === "audio-capture"
          ) {
            if (code !== "audio-capture") {
              webSpeechUnavailable = true;
            }
            switchingToFallbackRef.current = true;
            recognitionRef.current = null;
            clearTimers();
            // Do NOT flip isListening back to false mid-transition (avoids Red->Orange->Red blip).
            void startRecorderFallback();
            return;
          }
          if (code === "no-speech" || code === "aborted") {
            return;
          }
          manualStopRef.current = true;
          finalizedRef.current = true;
          recognitionRef.current = null;
          clearTimers();
          setStartingState(false);
          setListeningState(false);
          setError(`Mic error: ${code}`);
        };

        rec.onend = () => {
          if (recognitionRef.current === rec) {
            recognitionRef.current = null;
          }
          if (switchingToFallbackRef.current) return;

          if (keepOpen && !manualStopRef.current) {
            if (currentSegmentRef.current) {
              committedPrefixRef.current = [
                committedPrefixRef.current,
                currentSegmentRef.current,
              ]
                .filter(Boolean)
                .join(" ")
                .trim();
              currentSegmentRef.current = "";
            }
            restartTimerRef.current = window.setTimeout(() => {
              restartTimerRef.current = null;
              if (manualStopRef.current || switchingToFallbackRef.current) {
                finalizeWebSpeech();
                return;
              }
              try {
                launchSession();
              } catch {
                finalizeWebSpeech();
              }
            }, 120);
            return;
          }

          finalizeWebSpeech();
        };

        recognitionRef.current = rec;
        rec.start();
        // Guard for browsers/test mocks that emit onresult without onstart
        webStartGuardRef.current = window.setTimeout(() => {
          webStartGuardRef.current = null;
          markStarted();
        }, 40);
      };

      launchSession();
    },
    [
      clearTimers,
      finalizeWebSpeech,
      keepOpen,
      resetSilenceTimer,
      setListeningState,
      setStartingState,
      startRecorderFallback,
    ],
  );

  const start = useCallback(async () => {
    if (isStartingRef.current || isListeningRef.current || isProcessingRef.current) {
      return;
    }

    clearTimers();
    stopLivePolling();
    setError(null);
    setTranscript("");
    committedPrefixRef.current = "";
    currentSegmentRef.current = "";
    latestTextRef.current = "";
    manualStopRef.current = false;
    finalizedRef.current = false;
    switchingToFallbackRef.current = false;

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError("Mic butuh HTTPS atau localhost.");
      return;
    }

    setStartingState(true);

    if (!webSpeechUnavailable && (await isBraveBrowser())) {
      webSpeechUnavailable = true;
    }

    if (manualStopRef.current) {
      setStartingState(false);
      return;
    }

    const Ctor = webSpeechUnavailable ? null : getSpeechCtor();
    if (Ctor) {
      try {
        startWebSpeechSession(Ctor);
        return;
      } catch {
        // Fall through cleanly to single-mic Gemini recorder fallback
      }
    }

    await startRecorderFallback();
  }, [
    clearTimers,
    setStartingState,
    startRecorderFallback,
    startWebSpeechSession,
    stopLivePolling,
  ]);

  return {
    isStarting,
    isListening,
    isProcessing,
    transcript,
    error,
    start,
    stop,
  };
}
