import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import { evaluateReading } from "@/lib/speech/evaluator";
import { recordChapterReading } from "@/lib/data/store";

const bodySchema = z.object({
  storyText: z.string().min(1),
  transcript: z.string(),
  characterName: z.string().max(40).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ chapterId: string }> },
) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { chapterId } = await context.params;
  const id = Number(chapterId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid chapter id" }, { status: 400 });
  }

  try {
    const { storyText, transcript, characterName } = bodySchema.parse(
      await request.json(),
    );
    const evaluation = evaluateReading(storyText, transcript, undefined, {
      characterName,
    });

    const chapter = await recordChapterReading({
      chapterId: id,
      childId: child.id,
      parentId: child.parentId,
      accuracy: evaluation.accuracy,
      passed: evaluation.passed,
      wordResults: evaluation.wordResults,
      missedWords: evaluation.missedWords,
    });

    return NextResponse.json({ chapter, evaluation });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bad request" },
      { status: 400 },
    );
  }
}
