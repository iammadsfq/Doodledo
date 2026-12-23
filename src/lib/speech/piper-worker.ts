/// <reference lib="webworker" />

import * as ort from "onnxruntime-web";

const VOICE_ONNX_URL =
  "https://huggingface.co/rhasspy/piper-voices/resolve/main/id/id_ID/news_tts/medium/id_ID-news_tts-medium.onnx";
const VOICE_JSON_URL = `${VOICE_ONNX_URL}.json`;
const PIPER_WASM_BASE =
  "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";
const CACHE_NAME = "doodledo-piper-id-v1";

interface PiperConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: {
    noise_scale: number;
    length_scale: number;
    noise_w: number;
  };
  speaker_id_map?: Record<string, number>;
}

type PiperModuleFactory = (arg: {
  print?: (data: string) => void;
  printErr?: (msg: string) => void;
  locateFile?: (file: string) => string;
}) => Promise<{ callMain: (args: string[]) => void }>;

let initPromise: Promise<void> | null = null;
let ortSession: ort.InferenceSession | null = null;
let piperConfig: PiperConfig | null = null;
let createPiperPhonemize: PiperModuleFactory | null = null;
let piperWasmBlobUrl: string | null = null;
let piperDataBlobUrl: string | null = null;

async function fetchCachedBytes(
  url: string,
  onProgress?: (percent: number) => void,
): Promise<ArrayBuffer> {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) {
        onProgress?.(100);
        return hit.arrayBuffer();
      }
    } catch {
      // Cache API unavailable (e.g. strict private mode)
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Download failed (${res.status}): ${url}`);
  }

  const total = Number(res.headers.get("Content-Length") || 0);
  const reader = res.body?.getReader();

  let buffer: ArrayBuffer;
  if (reader && total > 0 && onProgress) {
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress(Math.min(99, Math.round((loaded / total) * 100)));
    }
    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    buffer = merged.buffer;
    onProgress(100);
  } else {
    buffer = await res.arrayBuffer();
    onProgress?.(100);
  }

  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(
        url,
        new Response(buffer.slice(0), {
          headers: {
            "Content-Type":
              res.headers.get("Content-Type") || "application/octet-stream",
          },
        }),
      );
    } catch {
      // Ignore cache write failures
    }
  }

  return buffer;
}

async function ensureReady() {
  if (ortSession && piperConfig && createPiperPhonemize) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({ type: "status", state: "loading", progress: 2 });

    const ortVersion =
      (ort.env as unknown as { versions?: { web?: string } }).versions?.web ||
      "1.31.1";
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVersion}/dist/`;

    const [jsBuf, wasmBuf, dataBuf, configBuf] = await Promise.all([
      fetchCachedBytes(`${PIPER_WASM_BASE}.js`),
      fetchCachedBytes(`${PIPER_WASM_BASE}.wasm`),
      fetchCachedBytes(`${PIPER_WASM_BASE}.data`),
      fetchCachedBytes(VOICE_JSON_URL),
    ]);

    piperConfig = JSON.parse(new TextDecoder().decode(configBuf)) as PiperConfig;

    piperWasmBlobUrl = URL.createObjectURL(
      new Blob([wasmBuf], { type: "application/wasm" }),
    );
    piperDataBlobUrl = URL.createObjectURL(
      new Blob([dataBuf], { type: "application/octet-stream" }),
    );

    const jsText = new TextDecoder().decode(jsBuf);
    const esmUrl = URL.createObjectURL(
      new Blob([`${jsText}\nexport default createPiperPhonemize;`], {
        type: "text/javascript",
      }),
    );
    try {
      const mod = (await import(/* webpackIgnore: true */ esmUrl)) as {
        default: PiperModuleFactory;
      };
      createPiperPhonemize = mod.default;
    } finally {
      URL.revokeObjectURL(esmUrl);
    }

    const modelBuf = await fetchCachedBytes(VOICE_ONNX_URL, (pct) => {
      self.postMessage({ type: "status", state: "loading", progress: pct });
    });

    ortSession = await ort.InferenceSession.create(modelBuf, {
      executionProviders: ["wasm"],
    });

    self.postMessage({ type: "status", state: "ready", progress: 100 });
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

function phonemize(text: string): Promise<number[]> {
  return new Promise((resolve, reject) => {
    if (!createPiperPhonemize || !piperConfig) {
      reject(new Error("Piper not initialized"));
      return;
    }

    let resolved = false;
    createPiperPhonemize({
      print: (line) => {
        if (resolved) return;
        try {
          const parsed = JSON.parse(line) as { phoneme_ids?: number[] };
          if (Array.isArray(parsed.phoneme_ids)) {
            resolved = true;
            resolve(parsed.phoneme_ids);
          }
        } catch {
          // Ignore non-JSON log lines
        }
      },
      printErr: (msg) => {
        if (!resolved && msg && msg.toLowerCase().includes("error")) {
          resolved = true;
          reject(new Error(msg));
        }
      },
      locateFile: (file) => {
        if (file.endsWith(".wasm") && piperWasmBlobUrl) return piperWasmBlobUrl;
        if (file.endsWith(".data") && piperDataBlobUrl) return piperDataBlobUrl;
        return file;
      },
    })
      .then((mod) => {
        mod.callMain([
          "-l",
          piperConfig!.espeak.voice || "id",
          "--input",
          JSON.stringify([{ text: text.trim() }]),
          "--espeak_data",
          "/espeak-ng-data",
        ]);
      })
      .catch(reject);
  });
}

function encodeWav(pcm: Float32Array, sampleRate: number): ArrayBuffer {
  const numChannels = 1;
  const headerLength = 44;
  const buffer = new ArrayBuffer(headerLength + pcm.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcm.length * 2, true);

  let pos = headerLength;
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }
  return buffer;
}

async function synthesize(text: string): Promise<ArrayBuffer> {
  await ensureReady();
  if (!ortSession || !piperConfig) {
    throw new Error("Piper session unavailable");
  }

  const phonemeIds = await phonemize(text);
  if (!phonemeIds.length) {
    throw new Error("Empty phonemes");
  }

  const inputTensor = new ort.Tensor(
    "int64",
    BigInt64Array.from(phonemeIds.map((n) => BigInt(n))),
    [1, phonemeIds.length],
  );
  const lengthsTensor = new ort.Tensor(
    "int64",
    BigInt64Array.from([BigInt(phonemeIds.length)]),
    [1],
  );
  const scalesTensor = new ort.Tensor(
    "float32",
    new Float32Array([
      piperConfig.inference.noise_scale,
      piperConfig.inference.length_scale,
      piperConfig.inference.noise_w,
    ]),
    [3],
  );

  const feeds: Record<string, ort.Tensor> = {
    input: inputTensor,
    input_lengths: lengthsTensor,
    scales: scalesTensor,
  };

  if (
    piperConfig.speaker_id_map &&
    Object.keys(piperConfig.speaker_id_map).length > 0
  ) {
    feeds.sid = new ort.Tensor("int64", BigInt64Array.from([BigInt(0)]), [1]);
  }

  const results = await ortSession.run(feeds);
  const output = results.output ?? Object.values(results)[0];
  const pcm = output.data as Float32Array;
  return encodeWav(pcm, piperConfig.audio.sample_rate || 22050);
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as { type: "preload" | "synthesize"; id: number; text?: string };

  try {
    if (msg.type === "preload") {
      await ensureReady();
      self.postMessage({ type: "done", id: msg.id });
      return;
    }

    if (msg.type === "synthesize" && msg.text) {
      self.postMessage({ type: "status", state: "working" });
      const wav = await synthesize(msg.text);
      self.postMessage({ type: "status", state: "ready" });
      self.postMessage({ type: "audio", id: msg.id, wav }, [wav]);
    }
  } catch (err) {
    self.postMessage({
      type: "error",
      id: msg.id,
      message: err instanceof Error ? err.message : "Piper TTS failed",
    });
  }
};
