import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/log";
import { restoreVersionAction } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireUser: async () => ({ id: "owner" }),
}));
vi.mock("@/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/db/decks", () => ({
  deckAccess: () => "owner",
  listVersions: () => [{ number: 1 }],
  restoreVersion: () => {
    throw new Error("disk full");
  },
}));

afterEach(() => vi.restoreAllMocks());

describe("restoreVersionAction", () => {
  it("logs a failed restore", async () => {
    const spy = vi.spyOn(logger("deck"), "error");
    const result = await restoreVersionAction("deck-1", 1);
    expect(result.ok).toBe(false);
    expect(spy).toHaveBeenCalledWith(
      {
        err: expect.objectContaining({ message: "disk full" }),
        deckId: "deck-1",
        number: 1,
      },
      "Could not restore a version",
    );
  });
});
