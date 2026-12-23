import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import { analyzeCharacterImage } from "@/lib/ai/gemini";

const bodySchema = z.object({
  imageDataUrl: z.string().min(10),
});

export async function POST(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { imageDataUrl } = bodySchema.parse(await request.json());
    const analysis = await analyzeCharacterImage(imageDataUrl);
    return NextResponse.json({ analysis });
  } catch {
    return NextResponse.json({ error: "Invalid image payload" }, { status: 400 });
  }
}
