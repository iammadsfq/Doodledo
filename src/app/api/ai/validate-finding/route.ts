import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import {
  getParentSettings,
  getStoryWithChapters,
  recordChapterHunt,
} from "@/lib/data/store";
import { validateTreasureHuntPhoto } from "@/lib/ai/gemini";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  storyId: z.number().int().positive(),
  chapterId: z.number().int().positive(),
  /** Face-blurred photo sent exclusively to AI Vision for object validation. */
  imageDataUrl: z.string().min(5).max(7_000_000),
  /** Clean EXIF-stripped photo shown in child/parent UI & stored in private album. */
  displayImageDataUrl: z.string().min(5).max(7_000_000).optional(),
});

export async function POST(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`ai-validate:${getClientIp(request)}`, {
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
    const input = bodySchema.parse(await request.json());
    const story = await getStoryWithChapters(
      input.storyId,
      { childId: child.id },
      { includeFindingMedia: false },
    );
    const chapter = story?.chapters?.find((c) => c.id === input.chapterId);
    if (!story || !chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    const attemptNumber = chapter.huntAttempts + 1;
    const validation = await validateTreasureHuntPhoto({
      imageDataUrl: input.imageDataUrl,
      targetObjectName: chapter.targetObjectName,
      hints: chapter.hints,
      attemptNumber,
    });

    const storedPhotoUrl = input.displayImageDataUrl ?? input.imageDataUrl;
    const settings = await getParentSettings(child.parentId);
    const recorded = await recordChapterHunt({
      chapterId: chapter.id,
      childId: child.id,
      parentId: child.parentId,
      passed: validation.matched,
      findingImageDataUrl: validation.matched ? storedPhotoUrl : undefined,
      failedImageDataUrl:
        !validation.matched && !settings.deleteRawPhotos
          ? storedPhotoUrl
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
