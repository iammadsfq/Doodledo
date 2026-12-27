import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";
import { isTestMode } from "@/lib/supabase/env";

export const runtime = "nodejs";

const VOICE_NAME = "id-ID-GadisNeural";
const MAX_CACHE_ENTRIES = 150;

const audioCache = new Map<string, Uint8Array>();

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
    const tts = new MsEdgeTTS({
      connectionTimeoutMs: 6000,
      synthesisTimeoutMs: 12000,
    });

    try {
      await tts.setMetadata(
        VOICE_NAME,
        OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
      );
      const { audioStream } = tts.toStream(text, {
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
    } finally {
      tts.close();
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
          "Cache-Control": "public, max-age=86400",
          "X-TTS-Cache": "HIT",
        },
      });
    }

    const mp3 = await synthesizeEdgeMp3(safeText, prosodyRate);

    if (audioCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = audioCache.keys().next().value;
      if (oldestKey) audioCache.delete(oldestKey);
    }
    audioCache.set(cacheKey, mp3);

    return new NextResponse(Buffer.from(mp3), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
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
