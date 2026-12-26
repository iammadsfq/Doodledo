"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeBlobTo16kMono, blobToBase64 } from "@/lib/speech/audio-recorder";
import {
  preloadWhisperModel,
  transcribeWithWhisper,
} from "@/lib/speech/whisper-client";
import { evaluateReading, READING_PASS_THRESHOLD } from "@/lib/speech/evaluator";
import { getSpeechStatus, setSpeechStatus } from "@/lib/speech/status-store";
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

let sessionWebSpeechFailed = false;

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

async function requestReferenceAwareTranscription(
  blob: Blob,
  context: { expectedText?: string; characterName?: string },
): Promise<string> {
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
    });
    if (!res.ok) return "";
    const data = (await res.json()) as { transcript?: string };
    return (data.transcript ?? "").trim();
  } catch {
    return "";
  }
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

async function hasAudibleSpeech(blob: Blob): Promise<boolean> {
  try {
    const pcm = await decodeBlobTo16kMono(blob);
    return isPcmAudible(pcm);
  } catch {
    return false;
  }
}

export function useSpeechRecognition(options?: {
  onFinalTranscript?: (text: string) => void;
  /** Keep mic open across pauses until user explicitly taps Stop (default: true). */
  continuous?: boolean;
  /** Auto-stop mic after this many ms of silence (default: 0 = manual stop only). */
  silenceTimeoutMs?: number;
  /** Target story/word text for reference-aware audio alignment (Layer 2). */
  expectedText?: string;
  /** Custom character name for phonetic disambiguation (e.g. "Jumbo"). */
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

  // Pause BGM while microphone is active or audio is being processed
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

  // Shadow recorder captures raw audio during Web Speech so Layer 2 (Gemini
  // reference-aware alignment) can rescue misheard child words like "Jumbo".
  const shadowRecorderRef = useRef<MediaRecorder | null>(null);
  const shadowStreamRef = useRef<MediaStream | null>(null);
  const shadowChunksRef = useRef<Blob[]>([]);
  const shadowAudioPromiseRef = useRef<Promise<Blob | null> | null>(null);
  const shadowResolveRef = useRef<((blob: Blob | null) => void) | null>(null);

  const committedPrefixRef = useRef("");
  const currentSegmentRef = useRef("");
  const latestTextRef = useRef("");
  const manualStopRef = useRef(false);
  const switchingToOfflineRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);

  const clearSilenceTimer = useCallback(() => {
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

  const cleanupShadowStream = useCallback(() => {
    shadowStreamRef.current?.getTracks().forEach((t) => t.stop());
    shadowStreamRef.current = null;
    shadowRecorderRef.current = null;
  }, []);

  const stopShadowRecorder = useCallback((): Promise<Blob | null> => {
    const rec = shadowRecorderRef.current;
    if (!rec || rec.state === "inactive") {
      cleanupShadowStream();
      return shadowAudioPromiseRef.current ?? Promise.resolve(null);
    }
    try {
      rec.stop();
    } catch {
      cleanupShadowStream();
      shadowResolveRef.current?.(null);
      shadowResolveRef.current = null;
    }
    return shadowAudioPromiseRef.current ?? Promise.resolve(null);
  }, [cleanupShadowStream]);

  const startShadowRecorder = useCallback(async () => {
    if (
      !expectedTextRef.current ||
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      shadowStreamRef.current = stream;
      const mimeType = getSupportedRecorderMime();
      const rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      shadowChunksRef.current = [];
      shadowAudioPromiseRef.current = new Promise<Blob | null>((resolve) => {
        shadowResolveRef.current = resolve;
      });

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) shadowChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(shadowChunksRef.current, {
          type: rec.mimeType || "audio/webm",
        });
        cleanupShadowStream();
        shadowResolveRef.current?.(blob.size >= 400 ? blob : null);
        shadowResolveRef.current = null;
      };

      shadowRecorderRef.current = rec;
      rec.start();
    } catch {
      // Some mobile browsers disallow parallel getUserMedia + SpeechRecognition;
      // gracefully continue with Layer 1 Web Speech + Indonesian phonetic evaluator.
      cleanupShadowStream();
    }
  }, [cleanupShadowStream]);

  const stop = useCallback(() => {
    manualStopRef.current = true;
    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    if (
      shadowRecorderRef.current &&
      shadowRecorderRef.current.state !== "inactive"
    ) {
      try {
        shadowRecorderRef.current.stop();
      } catch {
        cleanupShadowStream();
      }
    }
    setIsListening(false);
  }, [cleanupShadowStream, clearSilenceTimer]);

  const resetSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    if (silenceTimeoutMs > 0 && typeof window !== "undefined") {
      silenceTimerRef.current = window.setTimeout(() => {
        stop();
      }, silenceTimeoutMs);
    }
  }, [clearSilenceTimer, silenceTimeoutMs, stop]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      clearSilenceTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      if (
        shadowRecorderRef.current &&
        shadowRecorderRef.current.state !== "inactive"
      ) {
        try {
          shadowRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupStream();
      cleanupShadowStream();
    };
  }, [cleanupShadowStream, cleanupStream, clearSilenceTimer]);

  const startOfflineRecording = useCallback(async () => {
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

    setSpeechStatus({ asrEngine: "whisper" });
    preloadWhisperModel();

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
          const expected = expectedTextRef.current;
          const charName = characterNameRef.current;

          const pcm16k = await decodeBlobTo16kMono(blob);
          const audible = isPcmAudible(pcm16k);
          let text = audible ? await transcribeWithWhisper(pcm16k) : "";

          // If Whisper returns empty or scores low against expectedText, try Layer 2 Gemini Audio
          const needsLayer2 =
            audible &&
            (!text ||
              (Boolean(expected) &&
                !getSpeechStatus().asrPreferOffline &&
                evaluateReading(expected!, text, READING_PASS_THRESHOLD, {
                  characterName: charName,
                }).accuracy < 80));

          if (needsLayer2) {
            const geminiText = await requestReferenceAwareTranscription(blob, {
              expectedText: expected,
              characterName: charName,
            });
            if (geminiText) {
              if (!text || !expected) {
                text = geminiText;
              } else {
                const whisperScore = evaluateReading(expected, text, READING_PASS_THRESHOLD, {
                  characterName: charName,
                }).accuracy;
                const geminiScore = evaluateReading(
                  expected,
                  geminiText,
                  READING_PASS_THRESHOLD,
                  { characterName: charName },
                ).accuracy;
                if (geminiScore >= whisperScore) {
                  setSpeechStatus({ asrEngine: "gemini" });
                  text = geminiText;
                }
              }
            }
          }

          if (!text) {
            setError("Suara tidak terdeteksi. Coba lebih jelas.");
            return;
          }

          setTranscript(text);
          onFinalRef.current?.(text);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Gagal memproses suara offline.",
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
          let seg = "";
          for (let i = 0; i < event.results.length; i++) {
            seg += event.results[i][0].transcript + " ";
          }
          currentSegmentRef.current = seg.trim();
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
            void stopShadowRecorder();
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
            sessionWebSpeechFailed = true;
            switchingToOfflineRef.current = true;
            recognitionRef.current = null;
            void stopShadowRecorder();
            setSpeechStatus({
              asrEngine: "whisper",
              asrPreferOffline: true,
            });
            setIsListening(false);
            void startOfflineRecording();
            return;
          }
          if (code === "no-speech" || code === "aborted") {
            return;
          }
          manualStopRef.current = true;
          void stopShadowRecorder();
          setError(`Mic error: ${code}`);
          setIsListening(false);
        };

        rec.onend = async () => {
          recognitionRef.current = null;
          if (switchingToOfflineRef.current) return;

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
            // Small delay prevents mobile browsers from throwing InvalidStateError
            // when restarting SpeechRecognition immediately inside onend.
            restartTimerRef.current = window.setTimeout(() => {
              restartTimerRef.current = null;
              if (manualStopRef.current || switchingToOfflineRef.current) return;
              try {
                launchSession();
              } catch {
                setIsListening(false);
              }
            }, 120);
            return;
          }

          setIsListening(false);
          clearSilenceTimer();

          let finalText = latestTextRef.current.trim();
          const expected = expectedTextRef.current;
          const charName = characterNameRef.current;

          // Layer 2: Reference-Aware Audio Alignment (Duolingo-style) when Layer 1
          // Web Speech missed words or misheard custom character names.
          const shadowBlob = await stopShadowRecorder();
          const layer1Accuracy =
            expected && finalText
              ? evaluateReading(expected, finalText, READING_PASS_THRESHOLD, {
                  characterName: charName,
                }).accuracy
              : 0;

          const audioHasSpeech =
            shadowBlob && (!finalText ? await hasAudibleSpeech(shadowBlob) : true);

          if (shadowBlob && audioHasSpeech && expected && layer1Accuracy < 85) {
            setIsProcessing(true);
            try {
              const geminiText = await requestReferenceAwareTranscription(
                shadowBlob,
                { expectedText: expected, characterName: charName },
              );
              if (geminiText) {
                const layer2Accuracy = evaluateReading(
                  expected,
                  geminiText,
                  READING_PASS_THRESHOLD,
                  { characterName: charName },
                ).accuracy;
                if (!finalText || layer2Accuracy > layer1Accuracy) {
                  finalText = geminiText;
                  setTranscript(geminiText);
                  setSpeechStatus({ asrEngine: "gemini" });
                }
              }
            } finally {
              setIsProcessing(false);
            }
          }

          if (finalText) {
            onFinalRef.current?.(finalText);
          } else if (manualStopRef.current) {
            setError("Suara belum terdengar. Coba tekan Baca Nyaring dan bacakan dengan jelas ya.");
          }
        };

        recognitionRef.current = rec;
        setSpeechStatus({ asrEngine: "webspeech" });
        rec.start();
        setIsListening(true);
        resetSilenceTimer();
      };

      launchSession();
    },
    [
      clearSilenceTimer,
      keepOpen,
      resetSilenceTimer,
      startOfflineRecording,
      stopShadowRecorder,
    ],
  );

  const start = useCallback(async () => {
    setError(null);
    setTranscript("");
    committedPrefixRef.current = "";
    currentSegmentRef.current = "";
    latestTextRef.current = "";
    manualStopRef.current = false;
    switchingToOfflineRef.current = false;

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError("Mic butuh HTTPS atau localhost.");
      return;
    }

    const preferOffline = getSpeechStatus().asrPreferOffline;
    const Ctor = getSpeechCtor();

    if (!preferOffline && Ctor && !sessionWebSpeechFailed) {
      try {
        void startShadowRecorder();
        startWebSpeechSession(Ctor);
        return;
      } catch {
        sessionWebSpeechFailed = true;
        void stopShadowRecorder();
      }
    }

    await startOfflineRecording();
  }, [
    startOfflineRecording,
    startShadowRecorder,
    startWebSpeechSession,
    stopShadowRecorder,
  ]);

  return {
    isListening,
    isProcessing,
    transcript,
    error,
    start,
    stop,
  };
}
