import { connect } from "node:net";

// A connect test, not a listen test: binding 443 needs root, connecting does not.
function inUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "127.0.0.1" });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(false));
  });
}

/** The ports from the list that something already listens on. */
export async function busyPorts(ports: number[]): Promise<number[]> {
  const used = await Promise.all(ports.map(inUse));
  return ports.filter((_, i) => used[i]);
}
