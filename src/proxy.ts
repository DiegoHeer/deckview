import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { authSecretProblem } from "@/lib/auth-secret";
import { missingAuthEnv } from "@/lib/env";
import { clientIp, isLinkLimited } from "@/lib/link-limit";
import { isPublicPath } from "@/lib/route-access";

// Optimistic check only: it sees a cookie, not a valid session.
// Pages and Server Actions must still call requireUser().
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/api/health") return NextResponse.next();

  const missing = missingAuthEnv();
  if (missing.length > 0) {
    return new Response(
      `DeckView is not configured. Missing or invalid: ${missing.join(", ")}. See https://diegoheer.github.io/deckview/.\n`,
      { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  const secretProblem = authSecretProblem();
  if (secretProblem) {
    return new Response(`DeckView cannot start. ${secretProblem}\n`, {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  if (pathname.startsWith("/s/") && isLinkLimited(clientIp(request.headers))) {
    return new Response("Too many tries. Wait an hour and try again.\n", {
      status: 429,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  if (isPublicPath(pathname) || getSessionCookie(request)) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const signIn = new URL("/sign-in", request.url);
  if (pathname !== "/") {
    signIn.searchParams.set("next", pathname + request.nextUrl.search);
  }
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
