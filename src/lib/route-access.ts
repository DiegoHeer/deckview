const PUBLIC_EXACT = new Set([
  "/api/health",
  "/onboarding",
  "/sign-in",
  "/not-invited",
  "/favicon.ico",
  "/icon.svg",
  "/apple-icon.png",
  "/manifest.webmanifest",
  "/opengraph-image",
]);

const PUBLIC_PREFIXES = ["/s/", "/d/", "/api/auth/", "/_next/"];

// The screen of a phone remote has no session: its room key is the check.
const PUBLIC_PATTERNS = [/^\/api\/remote\/[^/]+\/(screen|slide|code|end)$/];

export function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_EXACT.has(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    PUBLIC_PATTERNS.some((pattern) => pattern.test(pathname))
  );
}
