import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUTH_SECRET_FILE, loadAuthSecret } from "./auth-secret";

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
});
