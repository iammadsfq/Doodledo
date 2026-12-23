import { NextResponse } from "next/server";
import { z } from "zod";
import { getParentUser } from "@/lib/auth/parent-session";
import {
  deleteAllChildDataByParent,
  updatePrivacySettings,
} from "@/lib/data/store";

const patchSchema = z.object({
  stripGpsMetadata: z.boolean().optional(),
  deleteRawPhotos: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const user = await getParentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const patch = patchSchema.parse(await request.json());
    const settings = await updatePrivacySettings(user.id, patch);
    return NextResponse.json({ settings });
  } catch {
    return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
  }
}

export async function DELETE() {
  const user = await getParentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await deleteAllChildDataByParent(user.id);
  return NextResponse.json({ ok: true });
}
