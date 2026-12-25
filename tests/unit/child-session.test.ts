import { describe, expect, it } from "vitest";
import {
  createChildSessionToken,
  verifyChildSessionToken,
} from "@/lib/auth/child-session";

describe("child session token signing", () => {
  it("roundtrips a valid signed payload", () => {
    const payload = {
      childId: 42,
      parentId: "parent-uuid-123",
      issuedAt: 1735100000000,
    };
    const token = createChildSessionToken(payload);
    expect(verifyChildSessionToken(token)).toEqual(payload);
  });

  it("rejects tampered payloads and invalid signatures", () => {
    const token = createChildSessionToken({
      childId: 1,
      parentId: "parent-a",
      issuedAt: Date.now(),
    });
    const [encoded, sig] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ childId: 999, parentId: "parent-a", issuedAt: Date.now() }),
    ).toString("base64url");

    expect(verifyChildSessionToken(`${tamperedPayload}.${sig}`)).toBeNull();
    expect(verifyChildSessionToken(`${encoded}.bad-signature`)).toBeNull();
    expect(verifyChildSessionToken(undefined)).toBeNull();
    expect(verifyChildSessionToken("not-a-valid-token")).toBeNull();
  });
});
