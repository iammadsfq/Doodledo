import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import {
  listPracticeWordsForChild,
  markPracticeWordMastered,
} from "@/lib/data/store";

export async function GET() {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const words = await listPracticeWordsForChild(child.id, false);
  return NextResponse.json({ words });
}

const patchSchema = z.object({
  wordId: z.number().int().positive(),
});

export async function PATCH(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { wordId } = patchSchema.parse(await request.json());
    const updated = await markPracticeWordMastered(wordId, child.id);
    if (!updated) {
      return NextResponse.json({ error: "Word not found" }, { status: 404 });
    }
    return NextResponse.json({ word: updated });
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
}
