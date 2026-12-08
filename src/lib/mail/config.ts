import { z } from "zod";
import { type EnvVars, optional } from "@/lib/env";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
};

const IMPLICIT_TLS_PORT = 465;

const schema = z
  .object({
    SMTP_HOST: optional(z.string().trim()),
    SMTP_PORT: optional(z.coerce.number().int().min(1).max(65535)),
    SMTP_USER: optional(z.string()),
    SMTP_PASSWORD: optional(z.string()),
    SMTP_FROM: optional(z.string().trim()),
  })
  .superRefine((e, ctx) => {
    if (!e.SMTP_FROM) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_FROM"],
        message: "required",
      });
    }
    if (e.SMTP_USER && !e.SMTP_PASSWORD) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_PASSWORD"],
        message: "required with SMTP_USER",
      });
    }
    if (e.SMTP_PASSWORD && !e.SMTP_USER) {
      ctx.addIssue({
        code: "custom",
        path: ["SMTP_USER"],
        message: "required with SMTP_PASSWORD",
      });
    }
  });

const varOrder = Object.keys(schema.shape);

// SMTP is off, not broken, while SMTP_HOST is unset.
function isOff(env: EnvVars): boolean {
  return !env.SMTP_HOST?.trim();
}

export function smtpEnvIssues(env: EnvVars = process.env): string[] {
  if (isOff(env)) return [];
  const result = schema.safeParse(env);
  if (result.success) return [];
  const names = new Set(result.error.issues.map((i) => String(i.path[0])));
  return varOrder.filter((name) => names.has(name));
}

export function readSmtpEnv(env: EnvVars = process.env): SmtpConfig | null {
  if (isOff(env)) return null;
  const result = schema.safeParse(env);
  if (!result.success) return null;
  const e = result.data;
  const port = e.SMTP_PORT ?? 587;
  return {
    host: e.SMTP_HOST as string,
    port,
    secure: port === IMPLICIT_TLS_PORT,
    user: e.SMTP_USER,
    password: e.SMTP_PASSWORD,
    from: e.SMTP_FROM as string,
  };
}

export function mailEnabled(): boolean {
  return readSmtpEnv() !== null;
}
