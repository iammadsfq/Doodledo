import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import { transcribeChildAudio } from "@/lib/ai/gemini";

const bodySchema = z.object({
  audioBase64: z.string().min(10),
  mimeType: z.string().default("audio/webm"),
  expectedText: z.string().max(1000).optional(),
  characterName: z.string().max(40).optional(),
});

export async function POST(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { audioBase64, mimeType, expectedText, characterName } =
      bodySchema.parse(await request.json());
    const transcript = await transcribeChildAudio(audioBase64, mimeType, {
      expectedText,
      characterName,
    });
    return NextResponse.json({ transcript });
  } catch {
    return NextResponse.json({ error: "Audio transcription failed" }, { status: 400 });
  }
}
