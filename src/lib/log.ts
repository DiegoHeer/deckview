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
const SECRET_KEYS = ["password", "secret", "token", "cookie", "authorization"];
const REDACT = SECRET_KEYS.flatMap((key) => [key, `*.${key}`]);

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
    formatters: { level: (label: string) => ({ level: label }) },
    redact: { paths: REDACT, censor: "[redacted]" },
  };
  return pino(settings, destination(options.format, out));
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

const options = readLogOptions();
export const log = createLogger(options);
for (const issue of options.issues) log.warn(issue);

export function logger(module: string): Logger {
  return log.child({ module });
}
