// The one logger for the server and the mail worker. Never import it into browser code.
// Usage: const log = logger("upload"); log.error({ err, deckId }, "Upload failed");
import pino, { type Logger } from "pino";
import pretty from "pino-pretty";
import type { EnvVars } from "./env";

const LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"];
const FORMATS = ["pretty", "json"];

export type LogFormat = "pretty" | "json";
export type LogOptions = { level: string; format: LogFormat };

const DEFAULTS: LogOptions = { level: "info", format: "pretty" };

// Self-hosters paste logs into public issues.
const SECRET_KEY = /password|secret|token|cookie|authorization|^pass$/i;
const REDACTED = "[redacted]";

export function readLogOptions(
  env: EnvVars = process.env,
): LogOptions & { issues: string[] } {
  const issues: string[] = [];
  const pick = (name: string, allowed: string[], fallback: string) => {
    const value = env[name]?.trim().toLowerCase();
    if (!value) return fallback;
    if (allowed.includes(value)) return value;
    issues.push(`${name} "${env[name]}" is not valid, using "${fallback}"`);
    return fallback;
  };
  return {
    level: pick("LOG_LEVEL", LEVELS, DEFAULTS.level),
    format: pick("LOG_FORMAT", FORMATS, DEFAULTS.format) as LogFormat,
    issues,
  };
}

// Without `out` it writes to stdout; tests pass their own stream.
export function createLogger(
  options: LogOptions,
  out?: NodeJS.WritableStream,
): Logger {
  const settings = {
    level: options.level,
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label: string) => ({ level: label }),
      log: hideSecrets,
    },
  };
  return withSafeChildren(pino(settings, destination(options.format, out)));
}

// pino skips formatters.bindings for children; children inherit this from the root.
function withSafeChildren(root: Logger): Logger {
  const child = root.child;
  root.child = function (this: Logger, bindings, options) {
    return child.call(this, hideSecrets(bindings), options);
  } as Logger["child"];
  return root;
}

function destination(format: LogFormat, out?: NodeJS.WritableStream) {
  if (format === "json")
    return out ?? pino.destination({ dest: 1, sync: true });
  return pretty({
    sync: true,
    destination: out ?? 1,
    colorize: !out && Boolean(process.stdout.isTTY),
    translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
    ignore: "module",
    messageFormat: "{if module}[{module}] {end}{msg}",
  });
}

// Copies plain objects and arrays only, so errors and dates reach pino as they are.
export function hideSecrets<T extends object>(fields: T): T {
  const seen = new WeakSet<object>();
  const walk = (value: unknown): unknown => {
    if (!isPlain(value)) return value;
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    if (Array.isArray(value)) return value.map(walk);
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        SECRET_KEY.test(key) ? REDACTED : walk(inner),
      ]),
    );
  };
  return walk(fields) as T;
}

function isPlain(value: unknown): value is object {
  if (Array.isArray(value)) return true;
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const options = readLogOptions();
export const log = createLogger(options);
for (const issue of options.issues) log.warn(issue);

const modules = new Map<string, Logger>();

// One logger per module, so a test can spy on logger("mail").
export function logger(module: string): Logger {
  const known = modules.get(module) ?? log.child({ module });
  modules.set(module, known);
  return known;
}
