"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import {
  inviteUser,
  PeopleError,
  type Role,
  removeUser,
  setRole,
} from "@/db/people";
import { type ActionResult, peopleErrorMessage } from "@/lib/people-messages";
import { requireAdmin } from "@/lib/session";

async function asAdmin(
  change: (actorId: string) => string,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const message = change(admin.id);
    revalidatePath("/people");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof PeopleError) {
      return { ok: false, error: peopleErrorMessage(e.code) };
    }
    throw e;
  }
}

export async function invitePerson(email: string): Promise<ActionResult> {
  return asAdmin((actorId) => {
    const person = inviteUser(getDb(), { email, invitedBy: actorId });
    return `Invite sent to ${person.email}`;
  });
}

export async function changeRole(
  userId: string,
  role: Role,
): Promise<ActionResult> {
  return asAdmin((actorId) => {
    setRole(getDb(), actorId, userId, role);
    return role === "admin" ? "Now an admin" : "Now a member";
  });
}

export async function removePerson(userId: string): Promise<ActionResult> {
  return asAdmin((actorId) => {
    removeUser(getDb(), actorId, userId);
    return "Removed";
  });
}
