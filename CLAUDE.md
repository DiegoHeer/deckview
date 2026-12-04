# CLAUDE.md — DeckView

Self-hosted app to show and share HTML and PowerPoint decks from a short link. Built for a
small team that signs in with SSO.

[README.md](README.md) is the user-facing guide: quickstart and the full env-var table. This
file holds only what isn't obvious from the code.

## Stack

- Node 24 in the image (local Node may be 26+; not 25: vitest does not support it), pnpm 12
- Next.js 16 App Router with `output: "standalone"`, React 19, TypeScript strict
- Tailwind v4 (CSS-first, no `tailwind.config`)
- Biome for lint and format, Vitest for unit tests, Playwright for smoke tests
- SQLite through better-sqlite3 + Drizzle ORM, migrations by drizzle-kit
- Coming: Better Auth with generic OIDC (PR 4)

## Layout

```
src/app/              routes (App Router)
src/app/api/health/   health endpoint, probed by CI and the homelab
src/db/               schema, client, migrate, deck helpers (+ test-db for tests)
src/instrumentation.ts  runs the migrations once when the server starts
drizzle/              generated SQL migrations; commit them, never edit them
e2e/                  Playwright smoke tests, run against a running server
.github/workflows/    ci.yml: verify + publish
```

## Commands

```bash
pnpm dev        # next dev
pnpm build      # next build (standalone output)
pnpm start      # next start
pnpm lint       # biome check
pnpm fmt        # biome check --write
pnpm typecheck  # next typegen && tsc --noEmit
pnpm test       # vitest run
pnpm e2e        # playwright test against BASE_URL (default http://localhost:3000)
pnpm db:generate  # write a new migration in drizzle/ after a schema change
pnpm db:migrate   # apply migrations to $DATA_DIR/app.db (the server also does this at start)
```

## Testing

- Unit tests sit next to the code as `*.test.ts` (Vitest, node environment).
- Database tests use `createTestDb()`: an in-memory SQLite with the real migrations.
- `e2e/` has no `webServer`: it only runs against a server that is already up, via `BASE_URL`.
- Tests define behaviour. When a test fails, fix the code, not the test.

## Traps

1. The image has no `curl`. A compose healthcheck must use
   `node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"`.
2. Standalone output does not include `.next/static` or `public/`. The Dockerfile copies them;
   drop those lines and the page loads unstyled.
3. `/data` must be writable by uid 1000 (the `node` user). A bind-mounted host folder must be
   owned by uid 1000.
4. `/api/health` must never import app config. It has to answer with no env vars set.
5. Local Node may be newer than 24. CI and the image use 24.
6. After a change to `src/db/schema.ts`, run `pnpm db:generate` and commit `drizzle/`. CI fails
   when the migrations and the schema differ.
7. Local dev: set `DATA_DIR=./data` (git-ignored). The default `/data` is for the container.
8. The standalone server runs from its own folder, so migrations are read from
   `<cwd>/drizzle`. The Dockerfile copies `drizzle/` next to `server.js`.
9. Store deck file paths relative to `DATA_DIR` (`decks/<deckId>/v<n>/...`), never absolute.

## Conventions

- Conventional Commits, atomic. Scopes name the surface: `viewer`, `upload`, `share`, `auth`,
  `db`, `ci`.
- PRs merge with merge commits only. Aim for about 600 changed lines per PR.

## CI

`verify` (every PR and push to `main`):

1. `pnpm install --frozen-lockfile`
2. `pnpm lint`, `pnpm typecheck`, migrations match the schema (`pnpm db:generate` changes
   nothing), `pnpm test`
3. `docker build`, then start the container with no env vars and wait for `/api/health`
4. Check `/data` is writable and `app.db` has the tables; a marker row survives `docker restart`
5. `pnpm e2e` against the container
6. `docker stop` must take less than 5 s

`publish` (only on `main`, after `verify`) pushes `ghcr.io/diegoheer/deckview:sha-<sha>` and
`:latest`.

## Design docs

Specs and plans live in `.superpowers/specs/` and `.superpowers/plans/`. They are git-ignored
and never committed. The UI source of truth is `.superpowers/reference/prototype.html`,
`components.html` and `logo.html`.
