import { describe, expect, it, vi } from "vitest";
import { createPdfCache } from "./pdf-cache";

function fakeOpen(fail = false) {
  const destroyed: string[] = [];
  const open = vi.fn((src: string) => ({
    promise: fail ? Promise.reject(new Error("gone")) : Promise.resolve(src),
    destroy: () => destroyed.push(src),
  }));
  return { open, destroyed };
}

describe("createPdfCache", () => {
  it("opens a version once, even when its link changes", async () => {
    const { open } = fakeOpen();
    const cache = createPdfCache(open, 3);
    await cache.get("v1", "/d/a/deck.pdf");
    await cache.get("v1", "/d/b/deck.pdf");
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("frees the oldest document past the limit", async () => {
    const { open, destroyed } = fakeOpen();
    const cache = createPdfCache(open, 2);
    await cache.get("v1", "one");
    await cache.get("v2", "two");
    await cache.get("v1", "one");
    await cache.get("v3", "three");
    expect(destroyed).toEqual(["two"]);
  });

  it("forgets a failed load so a later try opens it again", async () => {
    const { open, destroyed } = fakeOpen(true);
    const cache = createPdfCache(open, 2);
    await expect(cache.get("v1", "one")).rejects.toThrow("gone");
    await expect(cache.get("v1", "one")).rejects.toThrow("gone");
    expect(open).toHaveBeenCalledTimes(2);
    expect(destroyed).toEqual(["one", "one"]);
  });
});
