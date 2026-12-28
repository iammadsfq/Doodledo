import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";
import { isTestMode } from "@/lib/supabase/env";
import { requireActiveChild } from "@/lib/auth/require-child";
import { getParentUser } from "@/lib/auth/parent-session";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

const VOICE_NAME = "id-ID-GadisNeural";
const MAX_CACHE_ENTRIES = 300;

const audioCache = new Map<string, Uint8Array>();
const inFlightSynth = new Map<string, Promise<Uint8Array>>();

let warmTts: MsEdgeTTS | null = null;
let warmTtsPromise: Promise<MsEdgeTTS> | null = null;

async function getWarmEdgeTts(): Promise<MsEdgeTTS> {
  if (warmTts) return warmTts;
  if (warmTtsPromise) return warmTtsPromise;

  const init = (async () => {
    const client = new MsEdgeTTS({
      connectionTimeoutMs: 6000,
      synthesisTimeoutMs: 12000,
    });
    await client.setMetadata(
      VOICE_NAME,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
    );
    warmTts = client;
    return client;
  })();

  warmTtsPromise = init.finally(() => {
    if (warmTtsPromise === init) warmTtsPromise = null;
  });

  return warmTtsPromise;
}

function resetWarmEdgeTts(failedClient?: MsEdgeTTS) {
  if (failedClient && warmTts && warmTts !== failedClient) return;
  const old = warmTts;
  warmTts = null;
  if (old) {
    try {
      old.close();
    } catch {
      // ignore close errors on stale socket
    }
  }
}

const bodySchema = z.object({
  text: z.string().trim().min(1).max(600),
  rate: z.number().min(0.6).max(1.3).optional(),
});

function escapeXml(input: string): string {
  return input
    .replace(/&/g, " dan ")
    .replace(/</g, " ")
    .replace(/>/g, " ")
    .replace(/[;—–]/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function toProsodyRate(rate = 0.95): string {
  const pct = Math.round((rate - 1) * 100);
  const clamped = Math.max(-30, Math.min(20, pct));
  return `${clamped >= 0 ? "+" : ""}${clamped}%`;
}

async function synthesizeEdgeMp3(
  text: string,
  prosodyRate: string,
): Promise<Uint8Array> {
  const pitch = text.endsWith("!") || text.endsWith("?") ? "+4Hz" : "+3Hz";
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    let client: MsEdgeTTS | undefined;
    try {
      client = await getWarmEdgeTts();
      const { audioStream } = client.toStream(text, {
        rate: prosodyRate,
        pitch,
      });

      const chunks: Buffer[] = [];
      for await (const chunk of audioStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }

      const buffer = Buffer.concat(chunks);
      if (buffer.byteLength === 0) {
        throw new Error("Empty audio stream from Edge TTS");
      }
      return new Uint8Array(buffer);
    } catch (err) {
      lastError = err;
      resetWarmEdgeTts(client);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Edge TTS failed");
}

export async function POST(request: Request) {
  if (isTestMode()) {
    return NextResponse.json(
      { error: "Edge TTS skipped in test mode" },
      { status: 503 },
    );
  }

  const [child, parent] = await Promise.all([
    requireActiveChild(),
    getParentUser(),
  ]);
  if (!child && !parent) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`tts:${ip}`, { limit: 90, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan suara. Coba sebentar lagi." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  try {
    const parsed = bodySchema.parse(await request.json());
    const safeText = escapeXml(parsed.text);
    if (!safeText) {
      return NextResponse.json({ error: "Empty text" }, { status: 400 });
    }

    const prosodyRate = toProsodyRate(parsed.rate ?? 0.95);
    const cacheKey = `${prosodyRate}::${safeText.toLowerCase()}`;

    const cached = audioCache.get(cacheKey);
    if (cached) {
      return new NextResponse(Buffer.from(cached), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "private, max-age=86400",
          "X-TTS-Cache": "HIT",
        },
      });
    }

    let synthPromise = inFlightSynth.get(cacheKey);
    if (!synthPromise) {
      synthPromise = synthesizeEdgeMp3(safeText, prosodyRate)
        .then((mp3) => {
          if (audioCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = audioCache.keys().next().value;
            if (oldestKey) audioCache.delete(oldestKey);
          }
          audioCache.set(cacheKey, mp3);
          return mp3;
        })
        .finally(() => {
          inFlightSynth.delete(cacheKey);
        });
      inFlightSynth.set(cacheKey, synthPromise);
    }

    const mp3 = await synthPromise;

    return new NextResponse(Buffer.from(mp3), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "private, max-age=86400",
        "X-TTS-Cache": "MISS",
      },
    });
  } catch (err) {
    console.error("[api/ai/tts] synthesis error:", err);
    return NextResponse.json(
      { error: "Edge TTS unavailable" },
      { status: 502 },
    );
  }
}
