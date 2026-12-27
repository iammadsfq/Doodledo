"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeBlobTo16kMono, blobToBase64 } from "@/lib/speech/audio-recorder";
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
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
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
  context: { expectedText?: string; characterName?: string },
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  try {
    const audioBase64 = await blobToBase64(blob);
    const res = await fetch("/api/ai/transcribe-audio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioBase64,
        mimeType: blob.type || "audio/webm",
        expectedText: context.expectedText,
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
  }
}

export function useSpeechRecognition(options?: {
  onFinalTranscript?: (text: string) => void;
  /** Keep mic open across breathing pauses until user clicks Stop (default: true). */
  continuous?: boolean;
  /** Optional auto-stop silence timeout in ms (default: 0 = manual Stop button only). */
  silenceTimeoutMs?: number;
  /** Target story/word text for fallback Gemini transcription disambiguation. */
  expectedText?: string;
  /** Custom character name for fallback Gemini transcription disambiguation. */
  characterName?: string;
}) {
  const keepOpen = options?.continuous ?? true;
  const silenceTimeoutMs = options?.silenceTimeoutMs ?? 0;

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

  const micBusy = isListening || isProcessing;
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

  const committedPrefixRef = useRef("");
  const currentSegmentRef = useRef("");
  const latestTextRef = useRef("");
  const manualStopRef = useRef(false);
  const finalizedRef = useRef(false);
  const switchingToFallbackRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const finalizeWebSpeech = useCallback(() => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    clearTimers();
    setIsListening(false);

    const finalText = latestTextRef.current.trim();
    if (finalText) {
      onFinalRef.current?.(finalText);
    } else if (manualStopRef.current) {
      setError(
        "Suara belum terdengar. Coba tekan Baca Nyaring dan bacakan dengan jelas ya.",
      );
    }
  }, [clearTimers]);

  const stop = useCallback(() => {
    manualStopRef.current = true;
    clearTimers();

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
      mediaRecorderRef.current.stop();
      setIsListening(false);
      return;
    }

    finalizeWebSpeech();
  }, [clearTimers, finalizeWebSpeech]);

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
   * Single-mic Gemini Audio fallback (used only on browsers without Web Speech
   * API, such as Firefox, or if Web Speech throws a network/capture error).
   */
  const startRecorderFallback = useCallback(async () => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError("Mic butuh HTTPS atau localhost.");
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Browser tidak mendukung rekaman audio.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = getSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        cleanupStream();
        mediaRecorderRef.current = null;
        setIsListening(false);

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 200) {
          setError("Suara terlalu singkat. Coba lagi.");
          return;
        }

        setIsProcessing(true);
        setError(null);
        try {
          const pcm16k = await decodeBlobTo16kMono(blob);
          if (!isPcmAudible(pcm16k)) {
            setError(
              "Suara belum terdengar. Coba tekan Baca Nyaring dan bacakan dengan jelas ya.",
            );
            return;
          }

          const text = await requestGeminiTranscription(blob, {
            expectedText: expectedTextRef.current,
            characterName: characterNameRef.current,
          });

          if (!text) {
            setError("Suara tidak terdeteksi. Coba lebih jelas.");
            return;
          }

          setTranscript(text);
          onFinalRef.current?.(text);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Gagal memproses suara.",
          );
        } finally {
          setIsProcessing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
    } catch {
      cleanupStream();
      setError("Izin mikrofon ditolak.");
    }
  }, [cleanupStream]);

  const startWebSpeechSession = useCallback(
    (Ctor: SpeechCtor) => {
      const launchSession = () => {
        const rec = new Ctor();
        rec.lang = "id-ID";
        rec.continuous = keepOpen;
        rec.interimResults = true;

        rec.onresult = (event) => {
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
            setError("Izin mikrofon ditolak.");
            setIsListening(false);
            return;
          }
          if (
            code === "network" ||
            code === "service-not-allowed" ||
            code === "language-not-supported" ||
            code === "audio-capture"
          ) {
            switchingToFallbackRef.current = true;
            recognitionRef.current = null;
            clearTimers();
            setIsListening(false);
            void startRecorderFallback();
            return;
          }
          if (code === "no-speech" || code === "aborted") {
            return;
          }
          manualStopRef.current = true;
          finalizedRef.current = true;
          recognitionRef.current = null;
          setError(`Mic error: ${code}`);
          setIsListening(false);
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
        setIsListening(true);
        resetSilenceTimer();
      };

      launchSession();
    },
    [
      clearTimers,
      finalizeWebSpeech,
      keepOpen,
      resetSilenceTimer,
      startRecorderFallback,
    ],
  );

  const start = useCallback(async () => {
    clearTimers();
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

    const Ctor = getSpeechCtor();
    if (Ctor) {
      try {
        startWebSpeechSession(Ctor);
        return;
      } catch {
        // Fall through cleanly to single-mic Gemini recorder fallback
      }
    }

    await startRecorderFallback();
  }, [clearTimers, startRecorderFallback, startWebSpeechSession]);

  return {
    isListening,
    isProcessing,
    transcript,
    error,
    start,
    stop,
  };
}
