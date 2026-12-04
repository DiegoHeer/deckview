import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth, type SessionUser } from "./auth";
import { isUserTableEmpty } from "./auth-gate";

export async function getSessionUser(): Promise<SessionUser | null> {
  // Read the request first: it makes the page dynamic before anything opens the database.
  const requestHeaders = await headers();
  const result = await getAuth().api.getSession({ headers: requestHeaders });
  return result?.user ?? null;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(isUserTableEmpty(getDb()) ? "/onboarding" : "/sign-in");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") notFound();
  return user;
}
