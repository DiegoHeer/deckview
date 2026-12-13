import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { CONTAINERS, DATA } from "./global-setup";

// Removes only the clip containers, by name, and the clip database.
export default function globalTeardown() {
  for (const name of CONTAINERS) {
    try {
      execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
    } catch {
      // Not running: nothing to remove.
    }
  }
  rmSync(DATA, { recursive: true, force: true });
}
