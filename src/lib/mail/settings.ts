import type { Db } from "@/db/client";
import { readSettings, writeSetting } from "@/db/settings";
import { logger } from "@/lib/log";

const log = logger("mail");

export const MAIL_SWITCHES = [
  "invite",
  "share",
  "comment",
  "link_opened",
] as const;

export type MailSwitch = (typeof MAIL_SWITCHES)[number];
export type MailSettingKey = "enabled" | MailSwitch;
export type MailSettings = Record<MailSettingKey, boolean>;
// Which switch decides whether an email goes out; "always" ignores them all.
export type MailGate = MailSwitch | "always";

const KEYS: readonly MailSettingKey[] = ["enabled", ...MAIL_SWITCHES];

const storedKey = (key: MailSettingKey) => `mail.${key}`;

function allOn(): MailSettings {
  return Object.fromEntries(KEYS.map((k) => [k, true])) as MailSettings;
}

// Only a stored "false" turns a switch off: a missing or broken value must not
// stop email.
export function readMailSettings(db: Db): MailSettings {
  try {
    const stored = readSettings(db, KEYS.map(storedKey));
    const settings = allOn();
    for (const key of KEYS) {
      settings[key] = stored.get(storedKey(key)) !== "false";
    }
    return settings;
  } catch (e) {
    log.error({ err: e }, "Could not read the email settings");
    return allOn();
  }
}

export function setMailSetting(db: Db, key: MailSettingKey, on: boolean): void {
  writeSetting(db, storedKey(key), String(on));
}

// Server Action input comes from the browser, so check it before it is stored.
export function parseMailSwitch(
  key: unknown,
  on: unknown,
): { key: MailSettingKey; on: boolean } | null {
  const known = KEYS.find((k) => k === key);
  if (!known || typeof on !== "boolean") return null;
  return { key: known, on };
}

export function isMailAllowed(settings: MailSettings, gate: MailGate): boolean {
  if (gate === "always") return true;
  return settings.enabled && settings[gate];
}
