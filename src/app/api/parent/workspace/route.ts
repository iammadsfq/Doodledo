import { NextResponse } from "next/server";
import { getParentUser } from "@/lib/auth/parent-session";
import { getOrInitParentWorkspace } from "@/lib/data/store";
import { isGeminiConfigured, isSupabaseConfigured } from "@/lib/supabase/env";

export async function GET() {
  const user = await getParentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const workspace = await getOrInitParentWorkspace(user.id);
  return NextResponse.json({
    parent: user,
    ...workspace,
    mode: {
      supabase: isSupabaseConfigured(),
      gemini: isGeminiConfigured(),
    },
    syncedAt: new Date().toISOString(),
  });
}
