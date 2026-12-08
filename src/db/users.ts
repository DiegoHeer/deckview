import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import { normaliseEmail } from "@/lib/email";
import type { Db } from "./client";
import { deckShare, type User, user } from "./schema";
import { type ShareAccess, type SharePerson, setShare } from "./shares";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type Role = User["role"];
export type UserSummary = Pick<
  User,
  "id" | "name" | "email" | "role" | "status"
>;

export type UserErrorCode =
  | "invalid_email"
  | "already_exists"
  | "last_admin"
  | "self"
  | "not_found";

export class UserError extends Error {
  constructor(readonly code: UserErrorCode) {
    super(code);
    this.name = "UserError";
  }
}

const userColumns = {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  status: user.status,
};

function requireEmail(input: string): string {
  const email = normaliseEmail(input);
  if (!email) throw new UserError("invalid_email");
  return email;
}

// emailVerified: true lets Better Auth link the first OIDC login to this row.
function insertInvite(
  db: Db | Tx,
  email: string,
  invitedBy: string,
): UserSummary {
  return db
    .insert(user)
    .values({
      name: "",
      email,
      emailVerified: true,
      role: "member",
      status: "invited",
      invitedBy,
    })
    .returning(userColumns)
    .get();
}

function userIdByEmail(db: Db | Tx, email: string): string | undefined {
  return db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .get()?.id;
}

export function inviteUser(
  db: Db,
  input: { email: string; invitedBy: string },
): UserSummary {
  const email = requireEmail(input.email);
  if (userIdByEmail(db, email)) throw new UserError("already_exists");
  return insertInvite(db, email, input.invitedBy);
}

// Shares with the existing user when the email is already in DeckView.
export function inviteAndShare(
  db: Db,
  input: {
    email: string;
    invitedBy: string;
    deckId: string;
    access: ShareAccess;
  },
): { person: SharePerson; invited: boolean; isNewShare: boolean } {
  const email = requireEmail(input.email);
  return db.transaction((tx) => {
    const knownId = userIdByEmail(tx, email);
    const userId = knownId ?? insertInvite(tx, email, input.invitedBy).id;
    const isNewShare = !hasShare(tx, input.deckId, userId);
    const person = setShare(tx, input.deckId, userId, input.access);
    return { person, invited: !knownId, isNewShare };
  });
}

function hasShare(db: Db | Tx, deckId: string, userId: string): boolean {
  const row = db
    .select({ userId: deckShare.userId })
    .from(deckShare)
    .where(and(eq(deckShare.deckId, deckId), eq(deckShare.userId, userId)))
    .get();
  return row !== undefined;
}

export function inviteMany(
  db: Db,
  emails: string[],
  invitedBy: string,
): UserSummary[] {
  const wanted = [...new Set(emails.map(requireEmail))];
  return db.transaction((tx) => {
    const known = new Set(
      tx
        .select({ email: user.email })
        .from(user)
        .where(inArray(user.email, wanted))
        .all()
        .map((r) => r.email),
    );
    return wanted
      .filter((email) => !known.has(email))
      .map((email) => insertInvite(tx, email, invitedBy));
  });
}

export function listUsers(db: Db): UserSummary[] {
  return db
    .select(userColumns)
    .from(user)
    .orderBy(
      asc(sql`case when ${user.role} = 'admin' then 0 else 1 end`),
      asc(
        sql`coalesce(nullif(${user.name}, ''), ${user.email}) collate nocase`,
      ),
    )
    .all();
}

function otherAdminCount(db: Db, userId: string): number {
  return (
    db
      .select({ n: count() })
      .from(user)
      .where(and(eq(user.role, "admin"), ne(user.id, userId)))
      .get()?.n ?? 0
  );
}

function roleOf(db: Db, userId: string): Role | undefined {
  return db
    .select({ role: user.role })
    .from(user)
    .where(eq(user.id, userId))
    .get()?.role;
}

function guardChange(
  db: Db,
  actorId: string,
  userId: string,
  losesAdmin: boolean,
) {
  if (actorId === userId) throw new UserError("self");
  const role = roleOf(db, userId);
  if (!role) throw new UserError("not_found");
  if (losesAdmin && role === "admin" && otherAdminCount(db, userId) === 0) {
    throw new UserError("last_admin");
  }
}

export function setRole(
  db: Db,
  actorId: string,
  userId: string,
  role: Role,
): void {
  guardChange(db, actorId, userId, role !== "admin");
  db.update(user).set({ role }).where(eq(user.id, userId)).run();
}

// Sessions cascade; the user's decks keep their files with ownerId set to null.
export function removeUser(db: Db, actorId: string, userId: string): void {
  guardChange(db, actorId, userId, true);
  db.delete(user).where(eq(user.id, userId)).run();
}
