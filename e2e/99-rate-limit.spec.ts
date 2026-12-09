import { expect, test } from "@playwright/test";

// Last file of the whole suite: it blocks /s/* for this IP for an hour.
// Never run it against a server people use.

// Made by 11-public-viewer (renamed there, then revoked): known, so without
// the block it would answer 200 with the "not active" page.
const KNOWN = "pitch-e2e-2";

test("unknown names are rate-limited", async ({ request }) => {
  // Earlier files already spent misses, so count up to the block instead of
  // assuming a fresh IP; the unit test pins the number.
  // Every other try goes through the download route: it must count too.
  let misses = 0;
  let status = 404;
  while (status === 404 && misses < 25) {
    const path = misses % 2 ? "/download?v=1" : "";
    status = (await request.get(`/s/nope-${misses}${path}`)).status();
    if (status === 404) misses++;
  }
  expect(status).toBe(429);
  expect(misses).toBeGreaterThan(0);
  expect(misses).toBeLessThanOrEqual(21);
  const real = await request.get(`/s/${KNOWN}`);
  expect(real.status()).toBe(429);
});
