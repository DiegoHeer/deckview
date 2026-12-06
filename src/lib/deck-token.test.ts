import { describe, expect, it } from "vitest";
import { signDeckToken, verifyDeckToken } from "./deck-token";

const secret = "s".repeat(32);
const now = 1_765_000_000_000;
const id = "0f8b2c4e-1111-4222-8333-944455556666";

function parts(token: string): [string, string, string] {
  const [a, b, c] = token.split(".");
  return [a, b, c];
}

describe("deck token", () => {
  it("round-trips the version id", () => {
    expect(verifyDeckToken(signDeckToken(id, secret, now), secret, now)).toBe(
      id,
    );
  });

  it("rejects a changed id, expiry or signature", () => {
    const [v, exp, sig] = parts(signDeckToken(id, secret, now));
    const other = `${v.slice(0, -1)}7`;
    expect(verifyDeckToken(`${other}.${exp}.${sig}`, secret, now)).toBeNull();
    expect(
      verifyDeckToken(`${v}.${Number(exp) + 1}.${sig}`, secret, now),
    ).toBeNull();
    const flipped = sig[0] === "A" ? `B${sig.slice(1)}` : `A${sig.slice(1)}`;
    expect(verifyDeckToken(`${v}.${exp}.${flipped}`, secret, now)).toBeNull();
  });

  it("rejects another secret", () => {
    const token = signDeckToken(id, secret, now);
    expect(verifyDeckToken(token, "x".repeat(32), now)).toBeNull();
  });

  it("lives 12 hours", () => {
    const token = signDeckToken(id, secret, now);
    expect(verifyDeckToken(token, secret, now + 43_199_000)).toBe(id);
    expect(verifyDeckToken(token, secret, now + 43_200_000)).toBeNull();
  });

  it("rejects malformed tokens", () => {
    for (const token of ["", "a.b", "a.b.c.d", "a.x.c", ".1.c"]) {
      expect(verifyDeckToken(token, secret, now)).toBeNull();
    }
  });
});
