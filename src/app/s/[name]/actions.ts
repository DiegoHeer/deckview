"use server";

import { cookies, headers } from "next/headers";
import { getDb } from "@/db/client";
import { readAuthEnv } from "@/lib/env";
import { type GateCodeRequest, requestGateCode } from "@/lib/gate-code";
import { type GateInput, passGate } from "@/lib/gate-pass";
import { GATE_COOKIE } from "@/lib/link-gate";
import { clientIp } from "@/lib/link-limit";

const THIRTY_DAYS_S = 30 * 24 * 3600;

export type GateResult = { ok: true } | { ok: false; error: string };

export async function passGateAction(
  name: string,
  input: GateInput,
): Promise<GateResult> {
  const requestHeaders = await headers();
  const { secret, appUrl } = readAuthEnv();
  const result = await passGate(
    getDb(),
    secret,
    String(name),
    cleanInput(input),
    {
      ip: clientIp(requestHeaders),
      userAgent: requestHeaders.get("user-agent"),
    },
  );
  if (!result.ok) return result;
  if (result.cookie) {
    (await cookies()).set(GATE_COOKIE, result.cookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: appUrl.startsWith("https:"),
      path: `/s/${result.linkName}`,
      maxAge: THIRTY_DAYS_S,
    });
  }
  return { ok: true };
}

export async function sendGateCodeAction(
  name: string,
  input: GateInput,
): Promise<GateCodeRequest> {
  const ip = clientIp(await headers());
  const { secret } = readAuthEnv();
  return requestGateCode(getDb(), secret, String(name), cleanInput(input), {
    ip,
  });
}

// Server actions take any JSON from the client: keep only known string fields.
function cleanInput(input: GateInput): GateInput {
  const out: GateInput = {};
  if (typeof input?.email === "string") out.email = input.email;
  if (typeof input?.password === "string") out.password = input.password;
  if (typeof input?.code === "string") out.code = input.code;
  return out;
}
