import {
  chmodSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_SECRET_FILE,
  authSecretProblem,
  loadAuthSecret,
} from "./auth-secret";

let dir: string;
const file = () => join(dir, AUTH_SECRET_FILE);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "auth-secret-"));
});

afterEach(() => {
  chmodSync(dir, 0o700);
  rmSync(dir, { recursive: true, force: true });
});

describe("loadAuthSecret", () => {
  it("creates a 64-character hex secret with mode 600", () => {
    expect(loadAuthSecret(dir)).toMatch(/^[0-9a-f]{64}$/);
    expect(statSync(file()).mode & 0o777).toBe(0o600);
  });

  it("returns the same secret on the next call", () => {
    expect(loadAuthSecret(dir)).toBe(loadAuthSecret(dir));
  });

  it("reads a secret that is already there", () => {
    writeFileSync(file(), `${"y".repeat(40)}\n`);
    expect(loadAuthSecret(dir)).toBe("y".repeat(40));
  });

  it("refuses a stored secret shorter than 32", () => {
    writeFileSync(file(), "short");
    expect(() => loadAuthSecret(dir)).toThrow(file());
    expect(readFileSync(file(), "utf8")).toBe("short");
  });

  it.skipIf(process.getuid?.() === 0)(
    "throws a clear error when the folder is not writable",
    () => {
      chmodSync(dir, 0o500);
      expect(() => loadAuthSecret(dir)).toThrow(dir);
    },
  );

  it("leaves only the secret file behind", () => {
    loadAuthSecret(dir);
    expect(readdirSync(dir)).toEqual([AUTH_SECRET_FILE]);
  });

  it("tightens a stored file that others can read to mode 600", () => {
    writeFileSync(file(), "y".repeat(40), { mode: 0o644 });
    chmodSync(file(), 0o644);
    loadAuthSecret(dir);
    expect(statSync(file()).mode & 0o777).toBe(0o600);
  });
});

describe("authSecretProblem", () => {
  it("is null when AUTH_SECRET is set", () => {
    const load = vi.fn(() => "z".repeat(64));
    expect(authSecretProblem({ AUTH_SECRET: "x".repeat(32) }, load)).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  it("is null when the stored secret loads", () => {
    expect(authSecretProblem({}, () => "z".repeat(64))).toBeNull();
  });

  it("is the error message when the stored secret cannot load", () => {
    const load = () => {
      throw new Error("Cannot create the sign-in secret /data/auth-secret.");
    };
    expect(authSecretProblem({ AUTH_SECRET: " " }, load)).toBe(
      "Cannot create the sign-in secret /data/auth-secret.",
    );
  });
});
