import { NextResponse } from "next/server";
import { requireActiveChild } from "@/lib/auth/require-child";
import { getStoryWithChapters } from "@/lib/data/store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ storyId: string }> },
) {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { storyId } = await context.params;
  const id = Number(storyId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid story id" }, { status: 400 });
  }

  const story = await getStoryWithChapters(
    id,
    { childId: child.id },
    { includeFindingMedia: false },
  );
  if (!story) {
    return NextResponse.json({ error: "Story not found" }, { status: 404 });
  }

  return NextResponse.json({ story });
}
