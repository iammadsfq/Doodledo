import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPairingCode } from "@/lib/data/store";
import { setChildSessionCookie } from "@/lib/auth/child-session";

const bodySchema = z.object({
  code: z.string().min(1),
});

export async function POST(request: Request) {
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
