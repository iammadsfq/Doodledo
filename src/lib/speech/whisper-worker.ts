/// <reference lib="webworker" />

import { env, pipeline } from "@huggingface/transformers";

const MODEL_ID = "onnx-community/whisper-base";

type AsrPipelineFn = (
  audio: Float32Array,
  options?: {
    language?: string;
    task?: "transcribe" | "translate";
    return_timestamps?: boolean;
  },
) => Promise<{ text?: string } | Array<{ text?: string }>>;

let transcriberPromise: Promise<AsrPipelineFn> | null = null;
const fileProgress = new Map<string, { loaded: number; total: number }>();

async function getTranscriber(): Promise<AsrPipelineFn> {
  if (transcriberPromise) return transcriberPromise;

  transcriberPromise = (async () => {
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.numThreads = 1;
    }

    self.postMessage({ type: "status", state: "loading", progress: 2 });

    const pipe = await pipeline("automatic-speech-recognition", MODEL_ID, {
      dtype: {
        encoder_model: "q8",
        decoder_model_merged: "q8",
      },
      device: "wasm",
      progress_callback: (info: {
        status?: string;
        file?: string;
        loaded?: number;
        total?: number;
      }) => {
        if (info.file && typeof info.loaded === "number" && typeof info.total === "number" && info.total > 0) {
          fileProgress.set(info.file, { loaded: info.loaded, total: info.total });
          let sumLoaded = 0;
          let sumTotal = 0;
          fileProgress.forEach((v) => {
            sumLoaded += v.loaded;
            sumTotal += v.total;
          });
          if (sumTotal > 0) {
            const pct = Math.min(99, Math.round((sumLoaded / sumTotal) * 100));
            self.postMessage({ type: "status", state: "loading", progress: pct });
          }
        }
      },
    });

    self.postMessage({ type: "status", state: "ready", progress: 100 });
    return pipe as unknown as AsrPipelineFn;
  })().catch((err) => {
    transcriberPromise = null;
    throw err;
  });

  return transcriberPromise;
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as {
    type: "preload" | "transcribe";
    id: number;
    audio?: Float32Array;
  };

  try {
    if (msg.type === "preload") {
      await getTranscriber();
      self.postMessage({ type: "done", id: msg.id });
      return;
    }

    if (msg.type === "transcribe" && msg.audio) {
      const transcriber = await getTranscriber();
      self.postMessage({ type: "status", state: "working" });
      const output = await transcriber(msg.audio, {
        language: "indonesian",
        task: "transcribe",
        return_timestamps: false,
      });
      const text = Array.isArray(output)
        ? output.map((o) => o.text ?? "").join(" ").trim()
        : (output.text ?? "").trim();

      self.postMessage({ type: "status", state: "ready" });
      self.postMessage({ type: "result", id: msg.id, text });
    }
  } catch (err) {
    self.postMessage({
      type: "error",
      id: msg.id,
      message: err instanceof Error ? err.message : "Whisper ASR failed",
    });
  }
};
