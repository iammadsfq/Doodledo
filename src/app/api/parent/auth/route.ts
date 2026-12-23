import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearDemoParentCookie,
  DEMO_PARENT_EMAIL,
  getParentUser,
  setDemoParentCookie,
} from "@/lib/auth/parent-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const bodySchema = z.object({
  mode: z.enum(["demo", "login", "signup"]),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
});

export async function GET() {
  const user = await getParentUser();
  return NextResponse.json({
    user,
    supabaseConfigured: isSupabaseConfigured(),
  });
}

export async function POST(request: Request) {
  try {
    const body = bodySchema.parse(await request.json());

    if (!isSupabaseConfigured() || body.mode === "demo") {
      await setDemoParentCookie(body.email || DEMO_PARENT_EMAIL);
      const user = await getParentUser();
      return NextResponse.json({ user });
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase || !body.email || !body.password) {
      return NextResponse.json(
        { error: "Email dan password wajib diisi." },
        { status: 400 },
      );
    }

    if (body.mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: body.email,
        password: body.password,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ user: data.user });
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ user: data.user });
  } catch {
    return NextResponse.json({ error: "Input tidak valid." }, { status: 400 });
  }
}

export async function DELETE() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }
  await clearDemoParentCookie();
  return NextResponse.json({ ok: true });
}
