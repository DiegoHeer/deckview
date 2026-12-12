import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDeck, reassignDeck } from "@/db/decks";
import { inviteUser, listUsers, setRole, UserError } from "@/db/users";
import { logger } from "@/lib/log";
import { emailInvite } from "@/lib/mail";
import {
  changeRole,
  deleteOrphan,
  giveOrphan,
  inviteUserAction,
  removeUserAction,
} from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  requireAdmin: async () => ({ id: "admin-1", name: "Ada", email: "a@x.io" }),
}));
vi.mock("@/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/db/users", async (original) => ({
  ...(await original<typeof import("@/db/users")>()),
  inviteUser: vi.fn(),
  listUsers: vi.fn(),
  removeUser: vi.fn(),
  setRole: vi.fn(),
}));
vi.mock("@/db/decks", async (original) => ({
  ...(await original<typeof import("@/db/decks")>()),
  deleteDeck: vi.fn(),
  getDeck: vi.fn(),
  reassignDeck: vi.fn(),
}));
vi.mock("@/lib/mail", () => ({ emailInvite: vi.fn() }));
vi.mock("@/lib/upload/store", () => ({ removeDeckFiles: vi.fn() }));

let audit: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  audit = vi.spyOn(logger("audit"), "info");
});

afterEach(() => vi.restoreAllMocks());

describe("admin user actions", () => {
  it("logs an invite by id, without the email address", async () => {
    vi.mocked(inviteUser).mockReturnValue({
      id: "user-2",
      name: "",
      email: "new@x.io",
      role: "member",
      status: "invited",
    });
    vi.mocked(emailInvite).mockReturnValue(true);
    await inviteUserAction("new@x.io");
    expect(audit).toHaveBeenCalledWith(
      { adminId: "admin-1", userId: "user-2", emailed: true },
      "User invited",
    );
  });

  it("logs a role change", async () => {
    await changeRole("user-2", "admin");
    expect(audit).toHaveBeenCalledWith(
      { adminId: "admin-1", userId: "user-2", role: "admin" },
      "Role changed",
    );
  });

  it("logs a removed user", async () => {
    await removeUserAction("user-2");
    expect(audit).toHaveBeenCalledWith(
      { adminId: "admin-1", userId: "user-2" },
      "User removed",
    );
  });

  it("logs nothing when the change fails", async () => {
    vi.mocked(setRole).mockImplementation(() => {
      throw new UserError("last_admin");
    });
    const result = await changeRole("admin-1", "member");
    expect(result.ok).toBe(false);
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("orphan deck actions", () => {
  it("logs a deck given to a user", async () => {
    vi.mocked(listUsers).mockReturnValue([
      {
        id: "user-2",
        name: "Bo",
        email: "b@x.io",
        role: "member",
        status: "active",
      },
    ]);
    await giveOrphan("deck-1", "user-2");
    expect(reassignDeck).toHaveBeenCalled();
    expect(audit).toHaveBeenCalledWith(
      { adminId: "admin-1", deckId: "deck-1", userId: "user-2" },
      "Deck given away",
    );
  });

  it("logs a deleted orphan deck", async () => {
    vi.mocked(getDeck).mockReturnValue({
      id: "deck-1",
      ownerId: null,
      title: "Q3",
    } as ReturnType<typeof getDeck>);
    await deleteOrphan("deck-1");
    expect(audit).toHaveBeenCalledWith(
      { adminId: "admin-1", deckId: "deck-1" },
      "Orphan deck deleted",
    );
  });

  it("logs nothing when the deck is not an orphan", async () => {
    vi.mocked(getDeck).mockReturnValue({
      id: "deck-1",
      ownerId: "user-2",
      title: "Q3",
    } as ReturnType<typeof getDeck>);
    const result = await deleteOrphan("deck-1");
    expect(result.ok).toBe(false);
    expect(audit).not.toHaveBeenCalled();
  });
});
