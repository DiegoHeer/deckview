import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./link-password";
import { passwordError, suggestPassword } from "./password-rules";

describe("link password", () => {
  it("verifies the right password and refuses a wrong one", async () => {
    const stored = hashPassword("k7pm-x2qa-9fdz");
    expect(await verifyPassword("k7pm-x2qa-9fdz", stored)).toBe(true);
    expect(await verifyPassword("k7pm-x2qa-9fdx", stored)).toBe(false);
  });

  it("refuses a password longer than 128 characters without hashing it", async () => {
    const stored = hashPassword("a".repeat(128));
    expect(await verifyPassword("a".repeat(128), stored)).toBe(true);
    expect(await verifyPassword("a".repeat(1_000_000), stored)).toBe(false);
  });

  it("salts: the same password hashes twice to different strings", () => {
    expect(hashPassword("secret1")).not.toBe(hashPassword("secret1"));
  });

  it("never contains the password", () => {
    expect(hashPassword("secret1")).not.toContain("secret1");
  });

  it("refuses a malformed stored value", async () => {
    expect(await verifyPassword("x", "nope")).toBe(false);
    expect(await verifyPassword("x", "scrypt$a$b")).toBe(false);
  });

  it("checks the length", () => {
    expect(passwordError("12345")).toBe("Use at least 6 characters.");
    expect(passwordError("123456")).toBeNull();
    expect(passwordError("a".repeat(128))).toBeNull();
    expect(passwordError("a".repeat(129))).toBe("Use at most 128 characters.");
  });

  it("suggests a readable password with no look-alike characters", () => {
    const p = suggestPassword();
    expect(passwordError(p)).toBeNull();
    expect(p).toMatch(
      /^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/,
    );
    expect(suggestPassword()).not.toBe(p);
  });
});
