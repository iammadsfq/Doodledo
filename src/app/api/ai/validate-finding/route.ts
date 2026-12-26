import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import {
  getParentSettings,
  getStoryWithChapters,
  recordChapterHunt,
} from "@/lib/data/store";
import { validateTreasureHuntPhoto } from "@/lib/ai/gemini";
import { isGeminiConfigured } from "@/lib/supabase/env";

const bodySchema = z.object({
  storyId: z.number().int().positive(),
  chapterId: z.number().int().positive(),
  imageDataUrl: z.string().min(5),
  mockMismatch: z.boolean().optional(),
});

export async function POST(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const input = bodySchema.parse(await request.json());
    const story = await getStoryWithChapters(input.storyId, {
      childId: child.id,
    });
    const chapter = story?.chapters?.find((c) => c.id === input.chapterId);
    if (!story || !chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    const attemptNumber = chapter.huntAttempts + 1;
    let validation;

    if (!isGeminiConfigured() && input.mockMismatch) {
      const hintIdx = Math.min(attemptNumber - 1, Math.max(0, chapter.hints.length - 1));
      validation = {
        matched: false,
        confidence: 0.25,
        detectedObject: "benda lain",
        feedback: `Belum cocok. Coba cari ${chapter.targetObjectName}.`,
        nextHint: chapter.hints[hintIdx],
      };
    } else {
      validation = await validateTreasureHuntPhoto({
        imageDataUrl: input.imageDataUrl,
        targetObjectName: chapter.targetObjectName,
        hints: chapter.hints,
        attemptNumber,
      });
    }

    const settings = await getParentSettings(child.parentId);
    const recorded = await recordChapterHunt({
      chapterId: chapter.id,
      childId: child.id,
      parentId: child.parentId,
      passed: validation.matched,
      findingImageDataUrl: validation.matched ? input.imageDataUrl : undefined,
      failedImageDataUrl:
        !validation.matched && !settings.deleteRawPhotos
          ? input.imageDataUrl
          : undefined,
    });

    return NextResponse.json({
      validation,
      ...recorded,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Validation failed" },
      { status: 400 },
    );
  }
}
