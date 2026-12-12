import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/log";
import { setMailSwitchAction } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireAdmin: async () => ({ id: "admin-1" }),
}));
vi.mock("@/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/mail/settings", () => ({
  parseMailSwitch: (key: string, on: boolean) =>
    key === "invite" ? { key, on } : null,
  setMailSetting: vi.fn(),
}));

afterEach(() => vi.restoreAllMocks());

describe("setMailSwitchAction", () => {
  it("logs a changed mail setting", async () => {
    const audit = vi.spyOn(logger("audit"), "info");
    await setMailSwitchAction("invite", false);
    expect(audit).toHaveBeenCalledWith(
      { adminId: "admin-1", key: "invite", on: false },
      "Mail setting changed",
    );
  });

  it("logs nothing for an unknown setting", async () => {
    const audit = vi.spyOn(logger("audit"), "info");
    const result = await setMailSwitchAction("nope", true);
    expect(result.ok).toBe(false);
    expect(audit).not.toHaveBeenCalled();
  });
});
