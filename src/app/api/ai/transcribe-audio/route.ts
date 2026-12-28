import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import { transcribeChildAudio } from "@/lib/ai/gemini";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  audioBase64: z.string().min(10).max(8_500_000),
  mimeType: z
    .string()
    .trim()
    .max(80)
    .regex(/^audio\/[a-z0-9.+-]+(?:\s*;\s*codecs=[a-z0-9.,_-]+)?$/i)
    .default("audio/webm"),
  characterName: z.string().max(40).optional(),
});

export async function POST(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`ai-transcribe:${getClientIp(request)}`, {
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba sebentar lagi." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  try {
    const { audioBase64, mimeType, characterName } = bodySchema.parse(
      await request.json(),
    );
    const transcript = await transcribeChildAudio(audioBase64, mimeType, {
      characterName,
    });
    return NextResponse.json({ transcript });
  } catch {
    return NextResponse.json({ error: "Audio transcription failed" }, { status: 400 });
  }
}
