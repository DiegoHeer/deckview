"use server";

import { cookies } from "next/headers";
import { requireUser } from "@/lib/session";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

const ONE_YEAR_S = 365 * 24 * 60 * 60;

export async function setThemeAction(theme: string): Promise<void> {
  await requireUser();
  (await cookies()).set(THEME_COOKIE, parseTheme(theme), {
    path: "/",
    sameSite: "lax",
    maxAge: ONE_YEAR_S,
  });
}
