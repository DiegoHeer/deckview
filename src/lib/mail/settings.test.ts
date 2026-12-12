import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { writeSetting } from "@/db/settings";
import { createTestDb } from "@/db/test-db";
import { logger } from "@/lib/log";
import {
  isMailAllowed,
  MAIL_SWITCHES,
  type MailSettings,
  parseMailSwitch,
  readMailSettings,
  setMailSetting,
} from "./settings";

const allOn: MailSettings = {
  enabled: true,
  invite: true,
  share: true,
  comment: true,
  link_opened: true,
};

let db: Db;

beforeEach(() => {
  db = createTestDb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("readMailSettings", () => {
  it("is all on with nothing stored", () => {
    expect(readMailSettings(db)).toEqual(allOn);
  });

  it("reads a switch turned off", () => {
    setMailSetting(db, "comment", false);
    expect(readMailSettings(db)).toEqual({ ...allOn, comment: false });
  });

  it("reads a switch turned back on", () => {
    setMailSetting(db, "enabled", false);
    setMailSetting(db, "enabled", true);
    expect(readMailSettings(db).enabled).toBe(true);
  });

  it("reads a broken stored value as on", () => {
    writeSetting(db, "mail.share", "nope");
    expect(readMailSettings(db).share).toBe(true);
  });

  it("reads all on when the read fails", () => {
    const error = vi.spyOn(logger("mail"), "error");
    vi.spyOn(db, "select").mockImplementation(() => {
      throw new Error("no table");
    });
    expect(readMailSettings(db)).toEqual(allOn);
    expect(error).toHaveBeenCalled();
  });
});

describe("parseMailSwitch", () => {
  it.each(["enabled", ...MAIL_SWITCHES])("accepts %s", (key) => {
    expect(parseMailSwitch(key, true)).toEqual({ key, on: true });
    expect(parseMailSwitch(key, false)).toEqual({ key, on: false });
  });

  it.each(["link_code", "mail.invite", "", 3, null, "toString"])(
    "refuses the key %s",
    (key) => {
      expect(parseMailSwitch(key, true)).toBeNull();
    },
  );

  it.each(["true", 1, null, undefined])("refuses the value %s", (on) => {
    expect(parseMailSwitch("invite", on)).toBeNull();
  });
});

describe("isMailAllowed", () => {
  it.each(MAIL_SWITCHES)("blocks %s when its switch is off", (key) => {
    expect(isMailAllowed({ ...allOn, [key]: false }, key)).toBe(false);
  });

  it.each(MAIL_SWITCHES)("blocks %s when the main switch is off", (key) => {
    expect(isMailAllowed({ ...allOn, enabled: false }, key)).toBe(false);
  });

  it.each(MAIL_SWITCHES)(
    "allows %s when it and the main switch are on",
    (key) => {
      expect(isMailAllowed(allOn, key)).toBe(true);
    },
  );

  it("always allows the always gate, even with everything off", () => {
    const allOff: MailSettings = {
      enabled: false,
      invite: false,
      share: false,
      comment: false,
      link_opened: false,
    };
    expect(isMailAllowed(allOff, "always")).toBe(true);
  });
});
