import crypto from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "doodledo_child_session";

export interface ChildSessionPayload {
  childId: number;
  parentId: string;
  issuedAt: number;
}

function getSecret(): string {
  return (
    process.env.CHILD_SESSION_SECRET || "doodledo-dev-secret-change-in-prod"
  );
}

function sign(data: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(data)
    .digest("base64url");
}

export function createChildSessionToken(payload: ChildSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = sign(encoded);
  return `${encoded}.${sig}`;
}

export function verifyChildSessionToken(
  token: string | undefined,
): ChildSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = sign(encoded);

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as ChildSessionPayload;
    if (
      typeof parsed.childId !== "number" ||
      typeof parsed.parentId !== "string" ||
      typeof parsed.issuedAt !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getChildSession(): Promise<ChildSessionPayload | null> {
  const store = await cookies();
  return verifyChildSessionToken(store.get(COOKIE_NAME)?.value);
}

export async function setChildSessionCookie(payload: ChildSessionPayload) {
  const store = await cookies();
  store.set(COOKIE_NAME, createChildSessionToken(payload), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearChildSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}
