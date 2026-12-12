import { afterEach, describe, expect, it, vi } from "vitest";
import { inviteMany } from "@/db/users";
import { logger } from "@/lib/log";
import { sendInvites } from "./actions";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));
vi.mock("@/lib/session", () => ({
  requireAdmin: async () => ({ id: "admin-1", name: "Ada", email: "a@x.io" }),
}));
vi.mock("@/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/db/users", async (original) => ({
  ...(await original<typeof import("@/db/users")>()),
  inviteMany: vi.fn(),
}));
vi.mock("@/lib/mail", () => ({ emailInvite: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

describe("sendInvites", () => {
  it("logs the invited users by id", async () => {
    vi.mocked(inviteMany).mockReturnValue([
      {
        id: "u1",
        name: "",
        email: "a@y.io",
        role: "member",
        status: "invited",
      },
      {
        id: "u2",
        name: "",
        email: "b@y.io",
        role: "member",
        status: "invited",
      },
    ]);
    const audit = vi.spyOn(logger("audit"), "info");
    await expect(sendInvites(["a@y.io", "b@y.io"])).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(audit).toHaveBeenCalledWith(
      { adminId: "admin-1", userIds: ["u1", "u2"] },
      "Users invited",
    );
  });
});
