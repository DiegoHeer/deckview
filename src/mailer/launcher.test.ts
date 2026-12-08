import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { launch } from "./launcher";

const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/${name}.mjs`, import.meta.url));
const OK = fixture("child-ok");
const CRASH = fixture("child-crash");
const HANG = fixture("child-hang");

let dir: string;
let log: string;

function children(): { name: string; pid: number }[] {
  let text = "";
  try {
    text = readFileSync(log, "utf8");
  } catch {}
  return text
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [name, pid] = line.split(" ");
      return { name, pid: Number(pid) };
    });
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitFor(check: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 20));
  }
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "launcher-"));
  log = join(dir, "children.log");
  vi.stubEnv("LAUNCH_LOG", log);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  for (const { pid } of children()) {
    if (alive(pid)) process.kill(pid, "SIGKILL");
  }
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("launch", () => {
  it("stops the server and the mailer on SIGTERM", async () => {
    const app = launch({ serverPath: OK, mailerPath: OK });
    await waitFor(() => children().length === 2);
    const started = Date.now();
    expect(await app.stop("SIGTERM")).toBe(0);
    expect(Date.now() - started).toBeLessThan(1000);
    for (const { pid } of children()) expect(alive(pid)).toBe(false);
  });

  it("kills a child that ignores SIGTERM", async () => {
    const app = launch({ serverPath: OK, mailerPath: HANG, killAfterMs: 300 });
    await waitFor(() => children().length === 2);
    const started = Date.now();
    await app.stop("SIGTERM");
    expect(Date.now() - started).toBeLessThan(1000);
    for (const { pid } of children()) expect(alive(pid)).toBe(false);
  });

  it("restarts a crashing mailer while the server keeps running", async () => {
    const app = launch({
      serverPath: OK,
      mailerPath: CRASH,
      restartDelayMs: 50,
    });
    await waitFor(
      () => children().filter((c) => c.name === "crash").length >= 3,
    );
    const server = children().find((c) => c.name === "ok");
    expect(server && alive(server.pid)).toBe(true);
    await app.stop("SIGTERM");
  });

  it("exits with the server's code when the server exits", async () => {
    const app = launch({ serverPath: CRASH, mailerPath: OK });
    expect(await app.exited).toBe(1);
    await waitFor(() => children().every((c) => !alive(c.pid)));
  });

  it("resolves exited only after a slow mailer is gone", async () => {
    const app = launch({ serverPath: OK, mailerPath: HANG, killAfterMs: 300 });
    await waitFor(() => children().length === 2);
    void app.stop("SIGTERM");
    await app.exited;
    for (const { pid } of children()) expect(alive(pid)).toBe(false);
  });

  it("starts only the server without a mailer path", async () => {
    const app = launch({ serverPath: OK });
    await waitFor(() => children().length === 1);
    await new Promise((r) => setTimeout(r, 200));
    expect(children()).toHaveLength(1);
    await app.stop("SIGTERM");
  });
});
