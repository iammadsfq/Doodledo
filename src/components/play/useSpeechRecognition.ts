"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decodeBlobTo16kMono, blobToBase64 } from "@/lib/speech/audio-recorder";
import {
  preloadWhisperModel,
  transcribeWithWhisper,
} from "@/lib/speech/whisper-client";
import { getSpeechStatus, setSpeechStatus } from "@/lib/speech/status-store";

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

export function useSpeechRecognition(options?: {
  onFinalTranscript?: (text: string) => void;
  /** Keep mic open across pauses until user explicitly taps Stop (default: true). */
  continuous?: boolean;
  /** Auto-stop mic after this many ms of silence (default: 10000ms / 10 seconds). */
  silenceTimeoutMs?: number;
}) {
  const keepOpen = options?.continuous ?? true;
  const silenceTimeoutMs = options?.silenceTimeoutMs ?? 10_000;

  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onFinalRef = useRef(options?.onFinalTranscript);
  useEffect(() => {
    onFinalRef.current = options?.onFinalTranscript;
  }, [options?.onFinalTranscript]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const committedPrefixRef = useRef("");
  const currentSegmentRef = useRef("");
  const latestTextRef = useRef("");
  const manualStopRef = useRef(false);
  const switchingToOfflineRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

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
    setIsListening(false);
  }, [clearSilenceTimer]);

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
      cleanupStream();
    };
  }, [cleanupStream, clearSilenceTimer]);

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
          const pcm16k = await decodeBlobTo16kMono(blob);
          let text = await transcribeWithWhisper(pcm16k);

          // Optional server fallback (Gemini Audio) if Whisper returns empty
          if (!text) {
            try {
              const audioBase64 = await blobToBase64(blob);
              const res = await fetch("/api/ai/transcribe-audio", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  audioBase64,
                  mimeType: blob.type || "audio/webm",
                }),
              });
              if (res.ok) {
                const data = (await res.json()) as { transcript?: string };
                text = (data.transcript ?? "").trim();
              }
            } catch {
              // ignore optional fallback error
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
            err instanceof Error ? err.message : "Gagal memproses suara offline."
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
            setSpeechStatus({
              asrEngine: "whisper",
              asrPreferOffline: true,
            });
            setIsListening(false);
            void startOfflineRecording();
            return;
          }
          // Ignore transient no-speech / aborted when keeping mic open for slow child readers
          if (code === "no-speech" || code === "aborted") {
            return;
          }
          manualStopRef.current = true;
          setError(`Mic error: ${code}`);
          setIsListening(false);
        };

        rec.onend = () => {
          recognitionRef.current = null;
          if (switchingToOfflineRef.current) return;

          // If the browser auto-paused on silence while user has NOT clicked Stop,
          // commit what was heard so far and seamlessly restart recognition.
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
            try {
              launchSession();
              return;
            } catch {
              // Fall through to finish cleanly if browser blocks restart
            }
          }

          setIsListening(false);
          clearSilenceTimer();
          const finalText = latestTextRef.current.trim();
          if (finalText) {
            onFinalRef.current?.(finalText);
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
    [clearSilenceTimer, keepOpen, resetSilenceTimer, startOfflineRecording]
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

    if (Ctor && !preferOffline && !sessionWebSpeechFailed) {
      try {
        startWebSpeechSession(Ctor);
        return;
      } catch {
        sessionWebSpeechFailed = true;
      }
    }

    await startOfflineRecording();
  }, [startOfflineRecording, startWebSpeechSession]);

  return {
    isListening,
    isProcessing,
    transcript,
    setTranscript,
    error,
    start,
    stop,
  };
}
