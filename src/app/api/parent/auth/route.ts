import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clearDemoParentCookie,
  DEMO_PARENT_EMAIL,
  getParentUser,
  setDemoParentCookie,
} from "@/lib/auth/parent-session";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import {
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/env";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const bodySchema = z.object({
  mode: z.enum(["demo", "login", "signup"]),
  email: z.string().trim().email("Format email tidak valid.").optional(),
  password: z.string().min(6, "Kata sandi minimal 6 karakter.").optional(),
});

function formatAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("already registered") || lower.includes("already been registered")) {
    return "Email ini sudah terdaftar. Silakan masuk di tab Masuk.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Email atau kata sandi salah. Coba periksa lagi.";
  }
  if (lower.includes("password")) {
    return "Kata sandi minimal 6 karakter.";
  }
  if (lower.includes("rate limit")) {
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  }
  return message;
}

export async function GET() {
  const user = await getParentUser();
  return NextResponse.json({
    user,
    supabaseConfigured: isSupabaseConfigured(),
  });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`parent-auth:${ip}`, {
    limit: 20,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  try {
    const raw = await request.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Input tidak valid.";
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    const body = parsed.data;

    if (!isSupabaseConfigured()) {
      await setDemoParentCookie(body.email || DEMO_PARENT_EMAIL);
      const user = await getParentUser();
      return NextResponse.json({ user });
    }

    if (body.mode === "demo") {
      return NextResponse.json(
        { error: "Mode demo tidak tersedia pada server produksi." },
        { status: 403 },
      );
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase || !body.email || !body.password) {
      return NextResponse.json(
        { error: "Email dan kata sandi wajib diisi." },
        { status: 400 }
      );
    }

    if (body.mode === "signup") {
      if (isSupabaseAdminConfigured()) {
        const admin = createSupabaseAdminClient();
        if (admin) {
          const { error: createErr } = await admin.auth.admin.createUser({
            email: body.email,
            password: body.password,
            email_confirm: true,
          });
          if (createErr) {
            return NextResponse.json(
              { error: formatAuthError(createErr.message) },
              { status: 400 }
            );
          }

          await clearDemoParentCookie();
          const { data: signInData, error: signInErr } =
            await supabase.auth.signInWithPassword({
              email: body.email,
              password: body.password,
            });
          if (signInErr) {
            return NextResponse.json(
              { error: formatAuthError(signInErr.message) },
              { status: 400 }
            );
          }
          return NextResponse.json({ user: signInData.user });
        }
      }

      const { data, error } = await supabase.auth.signUp({
        email: body.email,
        password: body.password,
      });
      if (error) {
        return NextResponse.json(
          { error: formatAuthError(error.message) },
          { status: 400 }
        );
      }
      await clearDemoParentCookie();
      return NextResponse.json({ user: data.user });
    }

    await clearDemoParentCookie();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });
    if (error) {
      return NextResponse.json(
        { error: formatAuthError(error.message) },
        { status: 401 }
      );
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
