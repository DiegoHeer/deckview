import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deckHtml } from "../deck/deck";
import { makePptx } from "../deck/make-pptx";
import { DECK } from "../lib/files";
import { busyPorts } from "../lib/ports";
import { OUT, RAW } from "../lib/record";

// A throwaway copy of the app for the clips: this branch's image on :3927, a mock
// sign-in on :8927 and Caddy on :443, all on the host network. It never touches
// any other container.

const PORTS = [3927, 8927, 443];
const IMAGE = "deckview:clips";
const OIDC_IMAGE = "ghcr.io/navikt/mock-oauth2-server:7.0.2";
const CADDY_IMAGE = "caddy:2";
const STACK = join(process.cwd(), "clips/stack");
const DATA = join(OUT, "data");

const docker = (...args: string[]) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

async function refuseIfBusy() {
  const leftovers = docker(
    "ps",
    "-a",
    "--filter",
    "name=^deckview-clips-",
    "--format",
    "{{.Names}}",
  )
    .split("\n")
    .filter(Boolean);
  if (leftovers.length) {
    throw new Error(
      `Left from an earlier run: ${leftovers.join(", ")}. Remove them with: docker rm -f ${leftovers.join(" ")}`,
    );
  }
  const busy = await busyPorts(PORTS);
  if (busy.length)
    throw new Error(
      `Port ${busy.join(", ")} is in use. The clips need ${PORTS.join(", ")}.`,
    );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitUntil(what: string, ready: () => Promise<boolean>) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (await ready().catch(() => false)) return;
    await sleep(1000);
  }
  throw new Error(`${what} was not ready within 90 s`);
}

const answers = (url: string) => () => fetch(url).then((res) => res.ok);

function writeDecks() {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(DECK.html, deckHtml(1));
  writeFileSync(DECK.v2, deckHtml(2));
  return makePptx(DECK.pptx);
}

// The app runs as uid 1000 and owns what it writes: change the data folder as root.
const asRoot = (command: string) =>
  docker(
    "run",
    "--rm",
    "--user",
    "0",
    "--entrypoint",
    "sh",
    "-v",
    `${OUT}:/out:Z`,
    IMAGE,
    "-c",
    command,
  );

const freshData = () => {
  mkdirSync(OUT, { recursive: true });
  asRoot("rm -rf /out/data && mkdir /out/data && chown 1000:1000 /out/data");
};

// Removes only what this run started, by name, and its database.
function cleanUp(started: string[]) {
  for (const name of started) {
    try {
      docker("rm", "-f", name);
    } catch {
      // Already gone.
    }
  }
  if (started.includes("deckview-clips-app")) asRoot("rm -rf /out/data");
}

// Playwright runs the returned function as the teardown: never after a refused start.
export default async function globalSetup() {
  await refuseIfBusy();
  docker("build", "-q", "-t", IMAGE, process.cwd());
  rmSync(RAW, { recursive: true, force: true });
  freshData();

  const started: string[] = [];
  try {
    await startStack(started);
    await writeDecks();
  } catch (err) {
    cleanUp(started);
    throw err;
  }
  return () => cleanUp(started);
}

async function startStack(started: string[]) {
  started.push("deckview-clips-oidc");
  docker(
    "run",
    "-d",
    "--name",
    "deckview-clips-oidc",
    "--network",
    "host",
    "-e",
    "SERVER_PORT=8927",
    "-e",
    "JSON_CONFIG_PATH=/cfg/mock-oidc.json",
    "-v",
    `${join(STACK, "mock-oidc.json")}:/cfg/mock-oidc.json:ro,z`,
    OIDC_IMAGE,
  );
  await waitUntil(
    "The mock sign-in",
    answers("http://localhost:8927/default/.well-known/openid-configuration"),
  );

  started.push("deckview-clips-app");
  docker(
    "run",
    "-d",
    "--name",
    "deckview-clips-app",
    "--network",
    "host",
    "-e",
    "PORT=3927",
    "-e",
    "APP_URL=https://decks.example.com",
    "-e",
    "AUTH_SECRET=clips-throwaway-secret-0123456789abcdef0123456789",
    "-e",
    "OIDC_ISSUER=http://localhost:8927/default",
    "-e",
    "OIDC_CLIENT_ID=deckview",
    "-e",
    "OIDC_CLIENT_SECRET=clips-secret",
    "-e",
    "LOG_LEVEL=warn",
    "-v",
    `${DATA}:/data:Z`,
    IMAGE,
  );
  await waitUntil("The app", answers("http://localhost:3927/api/health"));

  started.push("deckview-clips-proxy");
  docker(
    "run",
    "-d",
    "--name",
    "deckview-clips-proxy",
    "--network",
    "host",
    "-v",
    `${join(STACK, "Caddyfile")}:/etc/caddy/Caddyfile:ro,z`,
    CADDY_IMAGE,
  );
  await waitUntil("Caddy", async () => (await busyPorts([443])).length === 1);
}
