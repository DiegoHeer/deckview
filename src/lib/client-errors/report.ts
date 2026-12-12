// Browser side. Sends an error to the server log; never throws, never waits.
export function reportClientError(source: string, error: unknown): void {
  const err = error instanceof Error ? error : undefined;
  const body = JSON.stringify({
    source,
    message: err?.message ?? String(error),
    stack: err?.stack,
  });
  fetch("/api/client-errors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
