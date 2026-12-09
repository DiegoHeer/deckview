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

const PUBLIC_PREFIXES = ["/s/", "/d/", "/remote/", "/api/auth/", "/_next/"];

// The remote has no session: its room and phone keys are the check.
const PUBLIC_PATTERNS = [
  /^\/api\/remote\/[^/]+\/(screen|slide|code|end|phone|nav)$/,
  /^\/api\/remote\/claim$/,
];

export function isPublicPath(pathname: string): boolean {
  return (
    PUBLIC_EXACT.has(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    PUBLIC_PATTERNS.some((pattern) => pattern.test(pathname))
  );
}
