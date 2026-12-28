import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import { analyzeCharacterImage } from "@/lib/ai/gemini";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  imageDataUrl: z.string().min(10).max(7_000_000),
});

export async function POST(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`ai-analyze:${getClientIp(request)}`, {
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
    const { imageDataUrl } = bodySchema.parse(await request.json());
    const analysis = await analyzeCharacterImage(imageDataUrl);
    return NextResponse.json({ analysis });
  } catch {
    return NextResponse.json({ error: "Invalid image payload" }, { status: 400 });
  }
}
