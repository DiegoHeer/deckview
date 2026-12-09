import { describe, expect, it } from "vitest";
import { gatePassed, isGated, readGate, signGate } from "./link-gate";

const secret = "s".repeat(32);
const link = {
  id: "l1",
  requireEmail: true,
  verifyEmail: false,
  passwordHash: null,
};

describe("gate cookie", () => {
  it("passes for the link it was made for", () => {
    expect(gatePassed(signGate(link, secret, null), link, secret)).toBe(true);
  });

  it("does not open another link", () => {
    expect(
      gatePassed(signGate(link, secret, null), { ...link, id: "l2" }, secret),
    ).toBe(false);
  });

  it("refuses another secret, a forged value and no cookie", () => {
    expect(gatePassed(signGate(link, "o".repeat(32), null), link, secret)).toBe(
      false,
    );
    expect(gatePassed("l1.forged", link, secret)).toBe(false);
    expect(gatePassed(undefined, link, secret)).toBe(false);
  });

  it("fails after the password changes", () => {
    const cookie = signGate(
      { ...link, passwordHash: "scrypt$a$b" },
      secret,
      null,
    );
    expect(
      gatePassed(cookie, { ...link, passwordHash: "scrypt$c$d" }, secret),
    ).toBe(false);
  });

  it("fails after the password is set or removed", () => {
    const withPassword = { ...link, passwordHash: "scrypt$a$b" };
    expect(gatePassed(signGate(link, secret, null), withPassword, secret)).toBe(
      false,
    );
    expect(gatePassed(signGate(withPassword, secret, null), link, secret)).toBe(
      false,
    );
  });

  it("fails after the email gate is switched", () => {
    const cookie = signGate({ ...link, passwordHash: "h" }, secret, null);
    expect(
      gatePassed(
        cookie,
        { ...link, requireEmail: false, passwordHash: "h" },
        secret,
      ),
    ).toBe(false);
  });
});

describe("gate cookie with an email", () => {
  const b64 = (text: string) => Buffer.from(text).toString("base64url");

  it("round-trips the email in the cookie", () => {
    const cookie = signGate(link, secret, "jan@acme.com");
    expect(readGate(cookie, link, secret)).toEqual({ email: "jan@acme.com" });
  });

  it("still accepts an old cookie without an email", () => {
    const cookie = signGate(link, secret, null);
    expect(cookie.split(".")).toHaveLength(2);
    expect(readGate(cookie, link, secret)).toEqual({ email: null });
  });

  it("refuses a cookie whose email was swapped", () => {
    const [id, , mac] = signGate(link, secret, "jan@acme.com").split(".");
    const forged = `${id}.${b64("cfo@acme.com")}.${mac}`;
    expect(readGate(forged, link, secret)).toBeNull();
  });

  it("refuses a cookie after the password changes", () => {
    const cookie = signGate(
      { ...link, passwordHash: "scrypt$a$b" },
      secret,
      "jan@acme.com",
    );
    expect(
      readGate(cookie, { ...link, passwordHash: "scrypt$c$d" }, secret),
    ).toBeNull();
  });

  it("refuses a cookie with too many parts", () => {
    expect(readGate("l1.a.b.c", link, secret)).toBeNull();
  });
});

describe("gate cookie with verified email", () => {
  // Pinned from the signature before verifyEmail existed.
  it("keeps old cookies valid while verify is off", () => {
    const pinned = { ...link, passwordHash: "scrypt$a$b" };
    const cookie =
      "l1.amFuQGFjbWUuY29t.gwRmsKve3qyqKJ0mhO7blU6rtSgmjKQsii3P5ksBMiw";
    expect(signGate(pinned, secret, "jan@acme.com")).toBe(cookie);
    expect(signGate(link, secret, null)).toBe(
      "l1.MlRHUbtYmyFmiRC0uMm5X82h9nb7z724OaGX5eetHpY",
    );
    expect(readGate(cookie, pinned, secret)).toEqual({ email: "jan@acme.com" });
  });

  it("rejects an unverified cookie once verify is on, and the reverse", () => {
    const on = { ...link, verifyEmail: true };
    const plain = signGate(link, secret, "a@x.com");
    const verified = signGate(on, secret, "a@x.com");
    expect(readGate(plain, on, secret)).toBeNull();
    expect(readGate(verified, link, secret)).toBeNull();
    expect(readGate(verified, on, secret)).toEqual({ email: "a@x.com" });
  });

  it("refuses a cookie made before verify was turned on, even with a crafted email", () => {
    const b64 = (text: string) => Buffer.from(text).toString("base64url");
    const on = { ...link, verifyEmail: true };
    const [id, , mac] = signGate(link, secret, "victim@corp.com:v").split(".");
    const forged = `${id}.${b64("victim@corp.com")}.${mac}`;
    expect(readGate(forged, on, secret)).toBeNull();
  });
});

describe("isGated", () => {
  it("is on when the link asks for an email, a password, or both", () => {
    expect(isGated({ ...link, requireEmail: false })).toBe(false);
    expect(isGated(link)).toBe(true);
    expect(isGated({ ...link, requireEmail: false, passwordHash: "h" })).toBe(
      true,
    );
  });

  it("is on when only verifyEmail is on", () => {
    const only = { ...link, requireEmail: false, verifyEmail: true };
    expect(isGated(only)).toBe(true);
  });
});
