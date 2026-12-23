import { NextResponse } from "next/server";
import { getParentUser } from "@/lib/auth/parent-session";
import { deleteStoryByParent, getStoryWithChapters } from "@/lib/data/store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ storyId: string }> },
) {
  const user = await getParentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { storyId } = await context.params;
  const id = Number(storyId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid story id" }, { status: 400 });
  }

  const story = await getStoryWithChapters(id, { parentId: user.id });
  if (!story) {
    return NextResponse.json({ error: "Story not found" }, { status: 404 });
  }

  return NextResponse.json({ story });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ storyId: string }> },
) {
  const user = await getParentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { storyId } = await context.params;
  const id = Number(storyId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid story id" }, { status: 400 });
  }

  const deleted = await deleteStoryByParent(user.id, id);
  if (!deleted) {
    return NextResponse.json({ error: "Story not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
