import { beforeEach, describe, expect, it } from "vitest";
import {
  resetVisitGates,
  settleVisit,
  startVisit,
  whenVisitSettled,
} from "./visit-ready";

const pending = Symbol("pending");

async function isSettled(name: string): Promise<boolean> {
  const result = await Promise.race([
    whenVisitSettled(name).then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(pending), 0)),
  ]);
  return result !== pending;
}

describe("visit gate", () => {
  beforeEach(resetVisitGates);

  it("waits until the visit settles", async () => {
    expect(await isSettled("a")).toBe(false);
    settleVisit("a");
    expect(await isSettled("a")).toBe(true);
  });

  it("resolves a waiter that asked before the visit settled", async () => {
    const waiter = whenVisitSettled("a");
    settleVisit("a");
    await expect(waiter).resolves.toBeUndefined();
  });

  it("makes a fresh gate when a new visit starts after a settled one", async () => {
    settleVisit("a");
    startVisit("a");
    expect(await isSettled("a")).toBe(false);
    settleVisit("a");
    expect(await isSettled("a")).toBe(true);
  });

  it("keeps a pending gate when a visit starts", async () => {
    const waiter = whenVisitSettled("a");
    startVisit("a");
    settleVisit("a");
    await expect(waiter).resolves.toBeUndefined();
  });

  it("is per link", async () => {
    settleVisit("a");
    expect(await isSettled("b")).toBe(false);
  });
});
