import { createServer, type Server } from "node:net";
import { afterAll, describe, expect, it } from "vitest";
import { busyPorts } from "./ports";

const listen = (server: Server) =>
  new Promise<number>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve(typeof address === "object" && address ? address.port : 0);
    });
  });
const close = (server: Server) =>
  new Promise((resolve) => server.close(resolve));

describe("busyPorts", () => {
  const taken = createServer();
  afterAll(() => close(taken));

  it("lists only the ports something listens on", async () => {
    const busy = await listen(taken);
    const probe = createServer();
    const free = await listen(probe);
    await close(probe);
    expect(await busyPorts([busy, free])).toEqual([busy]);
  });
});
