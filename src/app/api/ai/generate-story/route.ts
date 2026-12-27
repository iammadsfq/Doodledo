import { NextResponse } from "next/server";
import { z } from "zod";
import { requireActiveChild } from "@/lib/auth/require-child";
import { generateDynamicStory } from "@/lib/ai/gemini";
import { sanitizeCharacterRig } from "@/lib/motion/rig";
import {
  createStoryWithChapters,
  getRecentStoryContextForChild,
} from "@/lib/data/store";

const bodySchema = z.object({
  characterName: z.string().min(1).max(32),
  characterType: z.string().min(1).max(32),
  motionArchetype: z.enum(["flyer", "bouncy", "walker", "roller", "floater"]),
  dominantColors: z.array(z.string()).default(["#18181b"]),
  visualTraits: z.array(z.string()).optional(),
  mood: z.string().optional(),
  localHour: z.number().int().min(0).max(23).optional(),
  characterImageDataUrl: z.string().min(5),
  characterRig: z.unknown().optional(),
});

export async function POST(request: Request) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const input = bodySchema.parse(await request.json());
    const recentContext = await getRecentStoryContextForChild(child.id);
    const generated = await generateDynamicStory({
      characterName: input.characterName,
      characterType: input.characterType,
      motionArchetype: input.motionArchetype,
      dominantColors: input.dominantColors,
      visualTraits: input.visualTraits,
      mood: input.mood,
      localHour: input.localHour,
      characterImageDataUrl: input.characterImageDataUrl,
      ageYears: child.ageYears,
      recentStoryTitles: recentContext.recentTitles,
      recentTargets: recentContext.recentTargets,
    });

    const characterRig = input.characterRig
      ? sanitizeCharacterRig(input.characterRig)
      : undefined;

    const story = await createStoryWithChapters({
      parentId: child.parentId,
      childId: child.id,
      title: generated.title,
      characterName: input.characterName,
      characterType: input.characterType,
      motionArchetype: input.motionArchetype,
      dominantColors: input.dominantColors,
      characterImageDataUrl: input.characterImageDataUrl,
      characterRig,
      chapters: generated.chapters,
    });

    return NextResponse.json({ story });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate story" },
      { status: 400 },
    );
  }
}
