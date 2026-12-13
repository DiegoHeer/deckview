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

type UserInfoCheck = {
  user: { emailVerified?: boolean };
  source: { action: string };
};

const NOT_INVITED = {
  error: "not_invited",
  errorDescription: "This email has not been invited",
};

const EMAIL_NOT_VERIFIED = {
  error: "email_not_verified",
  errorDescription: "The sign-in provider has not verified this email",
};

// Better Auth's validateUserInfo: a login may only create the very first user,
// and with requireVerifiedEmail every login needs a provider-verified email.
export function createUserInfoGate(
  db: Db,
  { requireVerifiedEmail }: { requireVerifiedEmail: boolean },
) {
  return ({ user, source }: UserInfoCheck) => {
    if (requireVerifiedEmail && !user.emailVerified) return EMAIL_NOT_VERIFIED;
    if (source.action === "create-user" && !isUserTableEmpty(db))
      return NOT_INVITED;
  };
}

export function activateInvited(db: Db, userId: string): void {
  db.update(user)
    .set({ status: "active" })
    .where(and(eq(user.id, userId), eq(user.status, "invited")))
    .run();
}

// Browsers drop tabs and newlines from a URL, so "/\t/x" would become "//x".
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching them is the point
const UNSAFE = /[\x00-\x1f\x7f\\]/;

// Where to go after sign-in: only a path on this site, never back to /sign-in.
export function safeNextPath(next: string | undefined): string {
  if (!next?.startsWith("/") || next.startsWith("//") || UNSAFE.test(next))
    return "/";
  if (next === "/sign-in" || next.startsWith("/sign-in?")) return "/";
  return next;
}
