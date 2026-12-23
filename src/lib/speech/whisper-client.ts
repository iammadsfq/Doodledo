"use client";

import { setSpeechStatus } from "./status-store";

interface PendingJob {
  resolve: (text: string) => void;
  reject: (err: Error) => void;
}

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, PendingJob>();

function getWhisperWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }
  if (!worker) {
    worker = new Worker(new URL("./whisper-worker.ts", import.meta.url), {
      type: "module",
    });

    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data as {
        type: "status" | "result" | "done" | "error";
        id?: number;
        state?: "loading" | "ready" | "working";
        progress?: number;
        text?: string;
        message?: string;
      };

      if (msg.type === "status") {
        setSpeechStatus({
          asrEngine: "whisper",
          asrState: msg.state ?? "ready",
          asrProgress: msg.progress ?? null,
        });
        return;
      }

      if (msg.type === "result" && typeof msg.id === "number") {
        const job = pending.get(msg.id);
        pending.delete(msg.id);
        job?.resolve(msg.text ?? "");
        return;
      }

      if (msg.type === "done" && typeof msg.id === "number") {
        const job = pending.get(msg.id);
        pending.delete(msg.id);
        job?.resolve("");
        return;
      }

      if (msg.type === "error") {
        setSpeechStatus({ asrState: "error" });
        if (typeof msg.id === "number") {
          const job = pending.get(msg.id);
          pending.delete(msg.id);
          job?.reject(new Error(msg.message || "Whisper failed"));
        }
      }
    };

    worker.onerror = () => {
      pending.forEach((job) => job.reject(new Error("Whisper worker error")));
      pending.clear();
      worker?.terminate();
      worker = null;
      setSpeechStatus({ asrState: "error" });
    };
  }
  return worker;
}

export function preloadWhisperModel() {
  const w = getWhisperWorker();
  if (!w) return;
  const id = ++seq;
  pending.set(id, { resolve: () => {}, reject: () => {} });
  w.postMessage({ type: "preload", id });
}

export function transcribeWithWhisper(pcm16k: Float32Array): Promise<string> {
  const w = getWhisperWorker();
  if (!w) return Promise.reject(new Error("Web Worker unavailable"));

  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    // Transfer buffer ownership for zero-copy performance
    const copy = new Float32Array(pcm16k);
    w.postMessage({ type: "transcribe", id, audio: copy }, [copy.buffer]);
  });
}
