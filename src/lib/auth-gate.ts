import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user } from "@/db/schema";

export function isUserTableEmpty(db: Db): boolean {
  return !db.select({ id: user.id }).from(user).limit(1).get();
}

export function firstUserFields() {
  return { role: "admin", status: "active" } as const;
}

// Check and claim run in one synchronous step, so two first logins that
// arrive together cannot both pass. One container means one process.
export function createFirstAdminClaim(db: Db): () => boolean {
  let claimed = false;
  return () => {
    if (claimed || !isUserTableEmpty(db)) return false;
    claimed = true;
    return true;
  };
}

export function activateInvited(db: Db, userId: string): void {
  db.update(user)
    .set({ status: "active" })
    .where(and(eq(user.id, userId), eq(user.status, "invited")))
    .run();
}

// Where to go after sign-in: only a path on this site, never back to /sign-in.
export function safeNextPath(next: string | undefined): string {
  if (!next?.startsWith("/") || next.startsWith("//") || next.startsWith("/\\"))
    return "/";
  if (next === "/sign-in" || next.startsWith("/sign-in?")) return "/";
  return next;
}
