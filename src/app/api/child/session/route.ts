import { NextResponse } from "next/server";
import { clearChildSessionCookie } from "@/lib/auth/child-session";
import { requireActiveChild } from "@/lib/auth/require-child";
import {
  listPracticeWordsForChild,
  listStoriesForChild,
} from "@/lib/data/store";

export async function GET() {
  const child = await requireActiveChild();
  if (!child) {
    return NextResponse.json({ child: null }, { status: 401 });
  }

  const [stories, practiceWords] = await Promise.all([
    listStoriesForChild(child.id),
    listPracticeWordsForChild(child.id, true),
  ]);

  return NextResponse.json({
    child,
    stories,
    unmasteredWordCount: practiceWords.length,
  });
}

export async function DELETE() {
  await clearChildSessionCookie();
  return NextResponse.json({ ok: true });
}
