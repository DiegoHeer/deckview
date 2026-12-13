export type IssuerCheck =
  | { ok: true; issuer: string }
  | {
      ok: false;
      reason: "unreachable" | "bad-status" | "not-json";
      detail: string;
    };

const TIMEOUT_MS = 5000;
const CACHE_MS = 60_000;

export async function checkIssuer(
  issuer: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): Promise<IssuerCheck> {
  let response: Response;
  try {
    response = await fetchFn(`${issuer}/.well-known/openid-configuration`, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (err) {
    return { ok: false, reason: "unreachable", detail: errorDetail(err) };
  }
  if (!response.ok) {
    return {
      ok: false,
      reason: "bad-status",
      detail: `HTTP ${response.status}`,
    };
  }
  try {
    const document = (await response.json()) as { issuer?: unknown };
    const discovered =
      typeof document.issuer === "string" ? document.issuer : "";
    return { ok: true, issuer: discovered };
  } catch {
    return {
      ok: false,
      reason: "not-json",
      detail: "the answer is not JSON",
    };
  }
}

function errorDetail(err: unknown): string {
  const error = err as { name?: string; message?: string; cause?: unknown };
  const code = (error.cause as { code?: unknown } | undefined)?.code;
  if (typeof code === "string") return code;
  return error.name === "TimeoutError"
    ? "no answer within 5 seconds"
    : (error.message ?? String(err));
}

const cache = new Map<string, { at: number; check: Promise<IssuerCheck> }>();

export function cachedIssuerCheck(
  issuer: string,
  now: () => number = Date.now,
  fetchFn: typeof fetch = fetch,
): Promise<IssuerCheck> {
  const hit = cache.get(issuer);
  if (hit && now() - hit.at < CACHE_MS) return hit.check;
  const check = checkIssuer(issuer, fetchFn);
  cache.set(issuer, { at: now(), check });
  return check;
}

const withoutSlash = (url: string) => url.replace(/\/$/, "");

export function issuerMismatch(
  configured: string,
  discovered: string,
): boolean {
  return (
    discovered !== "" && withoutSlash(configured) !== withoutSlash(discovered)
  );
}

export function issuerProblemText(
  issuer: string,
  check: IssuerCheck,
): string | null {
  if (check.ok) return null;
  if (check.reason === "unreachable") {
    return `DeckView cannot reach ${issuer} from inside its container: ${check.detail}.`;
  }
  return `${issuer} answered, but not with an OpenID configuration (${check.detail}). Check OIDC_ISSUER.`;
}
