import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const DEMO_PARENT_COOKIE = "doodledo_demo_parent";
export const DEMO_PARENT_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_PARENT_EMAIL = "parent@doodledo.demo";

export interface ParentAuthUser {
  id: string;
  email: string;
  isDemo: boolean;
}

export async function getParentUser(): Promise<ParentAuthUser | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? "",
      isDemo: false,
    };
  }

  const store = await cookies();
  const demoEmail = store.get(DEMO_PARENT_COOKIE)?.value;
  if (!demoEmail) return null;
  return {
    id: DEMO_PARENT_ID,
    email: demoEmail,
    isDemo: true,
  };
}

export async function setDemoParentCookie(email = DEMO_PARENT_EMAIL) {
  const store = await cookies();
  store.set(DEMO_PARENT_COOKIE, email, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearDemoParentCookie() {
  const store = await cookies();
  store.delete(DEMO_PARENT_COOKIE);
}
