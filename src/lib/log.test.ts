import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger, type LogOptions, logger, readLogOptions } from "./log";

function capture(options: LogOptions) {
  const lines: string[] = [];
  const out = new Writable({
    write(chunk, _encoding, done) {
      lines.push(String(chunk));
      done();
    },
  });
  return { log: createLogger(options, out), lines };
}

const json = (options: Partial<LogOptions> = {}) =>
  capture({ level: "info", format: "json", ...options });

const parsed = (lines: string[]) => lines.map((line) => JSON.parse(line));

describe("readLogOptions", () => {
  it("defaults to info and pretty", () => {
    expect(readLogOptions({})).toEqual({
      level: "info",
      format: "pretty",
      issues: [],
    });
  });

  it("reads LOG_LEVEL and LOG_FORMAT in any case", () => {
    expect(readLogOptions({ LOG_LEVEL: "DEBUG", LOG_FORMAT: "Json" })).toEqual({
      level: "debug",
      format: "json",
      issues: [],
    });
  });

  it("treats an empty value as unset", () => {
    expect(readLogOptions({ LOG_LEVEL: " ", LOG_FORMAT: "" }).issues).toEqual(
      [],
    );
  });

  it("falls back to the default and names a bad value", () => {
    const options = readLogOptions({ LOG_LEVEL: "loud", LOG_FORMAT: "xml" });
    expect(options.level).toBe("info");
    expect(options.format).toBe("pretty");
    expect(options.issues).toEqual([
      'LOG_LEVEL "loud" is not valid, using "info"',
      'LOG_FORMAT "xml" is not valid, using "pretty"',
    ]);
  });
});

describe("createLogger", () => {
  it("writes one JSON line with a level name, time and message", () => {
    const { log, lines } = json();
    log.info({ deckId: "d1" }, "Deck uploaded");
    const [line] = parsed(lines);
    expect(line).toMatchObject({
      level: "info",
      deckId: "d1",
      msg: "Deck uploaded",
    });
    expect(Number.isNaN(Date.parse(line.time))).toBe(false);
    expect(line).not.toHaveProperty("pid");
    expect(line).not.toHaveProperty("hostname");
  });

  it("drops lines below the level", () => {
    const { log, lines } = json({ level: "warn" });
    log.info("hidden");
    log.warn("shown");
    expect(parsed(lines).map((line) => line.msg)).toEqual(["shown"]);
  });

  it("keeps the fields of a child logger", () => {
    const { log, lines } = json();
    log.child({ module: "upload" }).info("ok");
    expect(parsed(lines)[0].module).toBe("upload");
  });

  it("writes an error with its stack and its cause", () => {
    const { log, lines } = json();
    const err = new Error("convert failed", { cause: new Error("disk full") });
    log.error({ err }, "Upload failed");
    const logged = parsed(lines)[0].err;
    expect(logged.message).toContain("convert failed");
    expect(logged.stack).toContain("caused by: Error: disk full");
  });

  it("hides secrets at any depth, in any case, by part of the key", () => {
    const { log, lines } = json();
    log.info({
      password: "p",
      auth: { clientSecret: "s", pass: "p" },
      req: { headers: { Cookie: "c", Authorization: "a" } },
      list: [{ deckToken: "t" }],
      deckId: "d1",
    });
    expect(parsed(lines)[0]).toMatchObject({
      password: "[redacted]",
      auth: { clientSecret: "[redacted]", pass: "[redacted]" },
      req: { headers: { Cookie: "[redacted]", Authorization: "[redacted]" } },
      list: [{ deckToken: "[redacted]" }],
      deckId: "d1",
    });
  });

  it("hides secrets in the fields of a child logger", () => {
    const { log, lines } = json();
    log
      .child({ module: "mailer" })
      .child({ smtp: { password: "p" } })
      .info("ok");
    expect(parsed(lines)[0]).toMatchObject({
      module: "mailer",
      smtp: { password: "[redacted]" },
    });
  });

  it("leaves the object it was given unchanged", () => {
    const { log } = json();
    const fields = { auth: { clientSecret: "s" } };
    log.info(fields);
    expect(fields.auth.clientSecret).toBe("s");
  });

  it("keeps keys that only look like a secret word", () => {
    const { log, lines } = json();
    log.info({ passed: 3, bypass: true });
    expect(parsed(lines)[0]).toMatchObject({ passed: 3, bypass: true });
  });

  it("logs an object that points to itself", () => {
    const { log, lines } = json();
    const loop: Record<string, unknown> = { password: "p" };
    loop.self = loop;
    log.info({ loop });
    expect(parsed(lines)[0].loop.password).toBe("[redacted]");
  });

  it("writes readable lines with the module in front", () => {
    const { log, lines } = capture({ level: "info", format: "pretty" });
    log.child({ module: "upload" }).warn({ deckId: "d1" }, "Slow upload");
    const text = lines.join("");
    expect(text).toContain("WARN");
    expect(text).toContain("[upload] Slow upload");
    expect(text).toContain('deckId: "d1"');
    expect(text).not.toContain("{");
  });

  it("writes plain text without colour codes", () => {
    const { log, lines } = capture({ level: "info", format: "pretty" });
    log.error("Oops");
    // biome-ignore lint/suspicious/noControlCharactersInRegex: matching the escape code is the point
    expect(lines.join("")).not.toMatch(/\x1b\[/);
  });
});

describe("logger", () => {
  it("gives the same logger for the same module", () => {
    expect(logger("mail")).toBe(logger("mail"));
    expect(logger("mail")).not.toBe(logger("upload"));
  });
});
