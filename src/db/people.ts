import { and, asc, count, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "./client";
import { type User, user } from "./schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type Role = User["role"];
export type Person = Pick<User, "id" | "name" | "email" | "role" | "status">;

export type PeopleErrorCode =
  | "invalid_email"
  | "already_exists"
  | "last_admin"
  | "self";

export class PeopleError extends Error {
  constructor(readonly code: PeopleErrorCode) {
    super(code);
    this.name = "PeopleError";
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const personColumns = {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  status: user.status,
};

export function normaliseEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return EMAIL.test(email) ? email : null;
}

function requireEmail(input: string): string {
  const email = normaliseEmail(input);
  if (!email) throw new PeopleError("invalid_email");
  return email;
}

// emailVerified: true lets Better Auth link the first OIDC login to this row.
function insertInvite(db: Db | Tx, email: string, invitedBy: string): Person {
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
    .returning(personColumns)
    .get();
}

function emailExists(db: Db, email: string): boolean {
  return !!db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .get();
}

export function inviteUser(
  db: Db,
  input: { email: string; invitedBy: string },
): Person {
  const email = requireEmail(input.email);
  if (emailExists(db, email)) throw new PeopleError("already_exists");
  return insertInvite(db, email, input.invitedBy);
}

export function inviteMany(
  db: Db,
  emails: string[],
  invitedBy: string,
): Person[] {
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

export function listPeople(db: Db): Person[] {
  return db
    .select(personColumns)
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

function isAdmin(db: Db, userId: string): boolean {
  return (
    db.select({ role: user.role }).from(user).where(eq(user.id, userId)).get()
      ?.role === "admin"
  );
}

function guardChange(
  db: Db,
  actorId: string,
  userId: string,
  losesAdmin: boolean,
) {
  if (actorId === userId) throw new PeopleError("self");
  if (losesAdmin && isAdmin(db, userId) && otherAdminCount(db, userId) === 0) {
    throw new PeopleError("last_admin");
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
