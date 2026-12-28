import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPairingCode } from "@/lib/data/store";
import { setChildSessionCookie } from "@/lib/auth/child-session";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  code: z.string().trim().min(1).max(16),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`pair:${ip}`, { limit: 15, windowMs: 5 * 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan kode. Tunggu sebentar lalu coba lagi." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  try {
    const json = await request.json();
    const { code } = bodySchema.parse(json);
    const child = await verifyPairingCode(code);

    if (!child) {
      return NextResponse.json(
        { error: "Kode tidak valid atau kedaluwarsa." },
        { status: 400 },
      );
    }

    await setChildSessionCookie({
      childId: child.id,
      parentId: child.parentId,
      issuedAt: Date.now(),
    });

    return NextResponse.json({ child });
  } catch {
    return NextResponse.json({ error: "Input tidak valid." }, { status: 400 });
  }
}
