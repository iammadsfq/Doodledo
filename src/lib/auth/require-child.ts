import { getChildSession } from "@/lib/auth/child-session";
import { getActiveChild } from "@/lib/data/store";
import type { ChildProfile } from "@/types/doodledo";

export async function requireActiveChild(): Promise<ChildProfile | null> {
  const session = await getChildSession();
  if (!session) return null;
  return getActiveChild(session.childId, session.issuedAt);
}
