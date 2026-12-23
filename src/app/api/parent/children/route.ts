import { NextResponse } from "next/server";
import { z } from "zod";
import { getParentUser } from "@/lib/auth/parent-session";
import { upsertChildProfile } from "@/lib/data/store";

const bodySchema = z.object({
  childId: z.number().int().positive().optional(),
  nickname: z.string().min(1).max(32).optional(),
  ageYears: z.number().int().min(4).max(10).optional(),
  regenerateCode: z.boolean().optional(),
});

export async function POST(request: Request) {
  const user = await getParentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const input = bodySchema.parse(await request.json());
    const child = await upsertChildProfile(user.id, input);
    return NextResponse.json({ child });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bad request" },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  return POST(request);
}
