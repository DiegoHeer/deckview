import { defineConfig } from "@playwright/test";
import { APP } from "./lib/people";

// The demo clips: `pnpm clips`. Not part of CI. Needs Docker, ffmpeg and port 443.
export default defineConfig({
  testDir: "specs",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 5 * 60_000,
  reporter: "list",
  globalSetup: "./stack/global-setup.ts",
  use: {
    baseURL: APP,
    ignoreHTTPSErrors: true,
    permissions: ["clipboard-read", "clipboard-write"],
    viewport: { width: 1280, height: 720 },
    screen: { width: 1280, height: 720 },
    colorScheme: "dark",
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP decks.example.com 127.0.0.1",
        "--window-size=1280,720",
      ],
    },
  },
});
