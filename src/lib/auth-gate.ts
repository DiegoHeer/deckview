import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user } from "@/db/schema";

export function isUserTableEmpty(db: Db): boolean {
  return !db.select({ id: user.id }).from(user).limit(1).get();
}

export function firstUserFields() {
  return { role: "admin", status: "active" } as const;
}

export function activateInvited(db: Db, userId: string): void {
  db.update(user)
    .set({ status: "active" })
    .where(and(eq(user.id, userId), eq(user.status, "invited")))
    .run();
}
