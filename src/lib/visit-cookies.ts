export const VISITOR_COOKIE = "dv_vid";
export const VISIT_COOKIE = "dv_visit";

const ONE_YEAR_S = 365 * 24 * 3600;
const HALF_HOUR_S = 1800;

function base(appUrl: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: appUrl.startsWith("https:"),
  };
}

// One id per browser, shared by all links: tells unknown visitors apart.
export function visitorCookieOptions(appUrl: string) {
  return { ...base(appUrl), path: "/s", maxAge: ONE_YEAR_S };
}

// Reloads and version switches within half an hour stay in the same visit.
export function visitCookieOptions(appUrl: string, linkName: string) {
  return { ...base(appUrl), path: `/s/${linkName}`, maxAge: HALF_HOUR_S };
}
