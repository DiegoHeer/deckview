import { describe, expect, it } from "vitest";
import { gatePassed, isGated, signGate } from "./link-gate";

const secret = "s".repeat(32);
const link = { id: "l1", requireEmail: true, passwordHash: null };

describe("gate cookie", () => {
  it("passes for the link it was made for", () => {
    expect(gatePassed(signGate(link, secret), link, secret)).toBe(true);
  });

  it("does not open another link", () => {
    expect(
      gatePassed(signGate(link, secret), { ...link, id: "l2" }, secret),
    ).toBe(false);
  });

  it("refuses another secret, a forged value and no cookie", () => {
    expect(gatePassed(signGate(link, "o".repeat(32)), link, secret)).toBe(
      false,
    );
    expect(gatePassed("l1.forged", link, secret)).toBe(false);
    expect(gatePassed(undefined, link, secret)).toBe(false);
  });

  it("fails after the password changes", () => {
    const cookie = signGate({ ...link, passwordHash: "scrypt$a$b" }, secret);
    expect(
      gatePassed(cookie, { ...link, passwordHash: "scrypt$c$d" }, secret),
    ).toBe(false);
  });

  it("fails after the password is set or removed", () => {
    const withPassword = { ...link, passwordHash: "scrypt$a$b" };
    expect(gatePassed(signGate(link, secret), withPassword, secret)).toBe(
      false,
    );
    expect(gatePassed(signGate(withPassword, secret), link, secret)).toBe(
      false,
    );
  });

  it("fails after the email gate is switched", () => {
    const cookie = signGate({ ...link, passwordHash: "h" }, secret);
    expect(
      gatePassed(
        cookie,
        { ...link, requireEmail: false, passwordHash: "h" },
        secret,
      ),
    ).toBe(false);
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
});
