import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import { evaluateReading } from "@/lib/speech/evaluator";
import {
  getChapterStoryContextForChild,
  recordChapterReading,
} from "@/lib/data/store";

const bodySchema = z.object({
  storyText: z.string().max(4000).optional(),
  transcript: z.string().max(4000),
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
    const { transcript, characterName } = bodySchema.parse(
      await request.json(),
    );
    const chapterCtx = await getChapterStoryContextForChild({
      chapterId: id,
      childId: child.id,
      parentId: child.parentId,
    });
    if (!chapterCtx) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    const evaluation = evaluateReading(
      chapterCtx.storyText,
      transcript,
      undefined,
      {
        characterName: chapterCtx.characterName ?? characterName,
      },
    );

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
