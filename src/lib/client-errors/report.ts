// Browser side. Sends an error to the server log; never throws, never waits.
// Cut here too: the server drops a body over its size limit unread.
export function reportClientError(source: string, error: unknown): void {
  const err = error instanceof Error ? error : undefined;
  const body = JSON.stringify({
    source,
    message: (err?.message ?? String(error)).slice(0, 500),
    stack: err?.stack?.slice(0, 2000),
  });
  fetch("/api/client-errors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
