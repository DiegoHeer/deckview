import { describe, expect, it } from "vitest";
import { missingAuthEnv } from "@/lib/env";
import { readSmtpEnv, smtpEnvIssues } from "./config";

const minimal = {
  SMTP_HOST: "mail.example.com",
  SMTP_FROM: "DeckView <dv@example.com>",
};

describe("readSmtpEnv", () => {
  it("is off when no SMTP var is set", () => {
    expect(readSmtpEnv({})).toBeNull();
    expect(smtpEnvIssues({})).toEqual([]);
  });

  it("reads a host and sender with the default port", () => {
    expect(readSmtpEnv(minimal)).toEqual({
      host: "mail.example.com",
      port: 587,
      secure: false,
      user: undefined,
      password: undefined,
      from: "DeckView <dv@example.com>",
    });
  });

  it("uses implicit TLS on port 465", () => {
    expect(readSmtpEnv({ ...minimal, SMTP_PORT: "465" })).toMatchObject({
      port: 465,
      secure: true,
    });
  });

  it("reads a login", () => {
    expect(
      readSmtpEnv({ ...minimal, SMTP_USER: "dv", SMTP_PASSWORD: "pw" }),
    ).toMatchObject({ user: "dv", password: "pw" });
  });

  it("is off and names SMTP_FROM when only the host is set", () => {
    const env = { SMTP_HOST: "mail.example.com" };
    expect(readSmtpEnv(env)).toBeNull();
    expect(smtpEnvIssues(env)).toEqual(["SMTP_FROM"]);
  });

  it.each(["abc", "70000", "0"])("rejects SMTP_PORT=%s", (port) => {
    const env = { ...minimal, SMTP_PORT: port };
    expect(readSmtpEnv(env)).toBeNull();
    expect(smtpEnvIssues(env)).toContain("SMTP_PORT");
  });

  it("needs a password with a user", () => {
    const env = { ...minimal, SMTP_USER: "dv" };
    expect(readSmtpEnv(env)).toBeNull();
    expect(smtpEnvIssues(env)).toEqual(["SMTP_PASSWORD"]);
  });

  it("needs a user with a password", () => {
    const env = { ...minimal, SMTP_PASSWORD: "pw" };
    expect(readSmtpEnv(env)).toBeNull();
    expect(smtpEnvIssues(env)).toEqual(["SMTP_USER"]);
  });

  it("treats empty strings as unset", () => {
    const env = { SMTP_HOST: " ", SMTP_FROM: "", SMTP_PORT: "" };
    expect(readSmtpEnv(env)).toBeNull();
    expect(smtpEnvIssues(env)).toEqual([]);
    expect(readSmtpEnv({ ...minimal, SMTP_PORT: "" })).toMatchObject({
      port: 587,
    });
  });

  it("never changes what the auth check reports", () => {
    expect(missingAuthEnv({ SMTP_HOST: "x" })).toEqual(missingAuthEnv({}));
  });
});
