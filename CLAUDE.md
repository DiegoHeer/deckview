# CLAUDE.md — DeckView

Self-hosted app to show and share HTML and PowerPoint decks from a short link. Built for a
small team that signs in with SSO.

[README.md](README.md) is the short intro and quickstart. The user guide, with the full
env-var table, is the Starlight site in `docs/`. This file holds only what isn't obvious from
the code.

## Stack

- Node 24 in the image (local Node may be 26+; not 25: vitest does not support it), pnpm 12
- Next.js 16 App Router with `output: "standalone"`, React 19, TypeScript strict
- Tailwind v4 (CSS-first, no `tailwind.config`)
- Biome for lint and format, Vitest for unit tests, Playwright for smoke tests
- SQLite through better-sqlite3 + Drizzle ORM, migrations by drizzle-kit
- Better Auth 1.7 (`better-auth/minimal`) with its generic OAuth provider `oidc`, Drizzle adapter
- PowerPoint: the `office2pdf` binary (v0.12.1, pinned by SHA-256 in the Dockerfile) turns a
  `.pptx` into a PDF at upload; fflate reads and writes the `.pptx` zip

## Layout

```
src/app/(public)/     sign-in, onboarding, not-invited: no session needed
src/app/(app)/        pages behind the session check; the layout calls requireUser()
src/app/(setup)/      admin-only setup steps without the app header (onboarding/invite)
src/app/api/auth/     Better Auth handler (OIDC callback: /api/auth/callback/oidc)
src/app/api/health/   health endpoint, probed by CI and the homelab
src/app/api/decks/    upload routes: new deck, new version (multipart field "file")
src/lib/formats/      deck kinds (registry.ts), what each kind builds (prepare.ts), and
                      picture helpers shared with the browser (pictures.ts)
src/lib/upload/       limits, file kinds, zip reader, version storage, upload handler;
                      client.ts is the browser side (file check, XHR with progress);
                      picture-batch.ts zips pictures picked together into one photo deck
src/lib/thumbnail/    slide-1 picture: pdf.js capture, file paths, image checks, route helpers
src/components/upload/  upload provider (button, drop overlay, progress), one per (app) layout
src/proxy.ts          Next 16 proxy: 503 while unconfigured, cookie check, public paths
src/lib/auth.ts       Better Auth config, lazy getAuth(); invite gate in auth-gate.ts
src/lib/session.ts    getSessionUser, requireUser, requireAdmin
src/lib/log.ts        the pino logger; LOG_LEVEL and LOG_FORMAT (pretty or json)
src/db/               schema, client, migrate, deck and user helpers (+ test-db for tests)
src/instrumentation.ts  runs the migrations once when the server starts
src/lib/mail/         optional email: SMTP config, outbox enqueue, templates
src/mailer/           mail worker + launcher (bundled by esbuild into dist/, copied next to
                      server.js in the image)
drizzle/              generated SQL migrations; commit them, never edit them
e2e/                  Playwright smoke tests, run against a running server
docs/                 Starlight docs site, a standalone pnpm project; pages in
                      docs/src/content/docs/, sidebar groups in docs/astro.config.mjs
.github/workflows/    ci.yml: verify + publish; docs-pages.yml: deploy docs/ to GitHub Pages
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
cd docs && pnpm dev    # docs site at http://localhost:4321/deckview/
cd docs && pnpm build  # build the docs; fails on a broken internal link
```

## Testing

- Unit tests sit next to the code as `*.test.ts` (Vitest, node environment).
- Database tests use `createTestDb()`: an in-memory SQLite with the real migrations.
- `e2e/` has no `webServer`: it only runs against a server that is already up, via `BASE_URL`.
  That server needs the mock OIDC provider
  (`docs/src/content/docs/contributing/local-development.md`) and a fresh database.
- e2e files run in name order (`01-`, `02-`), one worker, no retries: they share one database
  and build on each other.
- Tests define behaviour. When a test fails, fix the code, not the test.

## Traps

1. The image has no `curl`. A compose healthcheck must use
   `node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"`.
2. Standalone output does not include `.next/static` or `public/`. The Dockerfile copies them;
   drop those lines and the page loads unstyled.
3. `/data` must be writable by uid 1000 (the `node` user). The `deploy/` setups use the named
   volume `deckview-data` (fixed `name:`), which takes the owner of the image's `/data`, so
   keep the Dockerfile's `chown node:node /data`. A bind-mounted host folder (the root
   `docker-compose.yml`, kept for old installs) must be owned by uid 1000.
4. `/api/health` must never import app config. It has to answer with no env vars set.
5. Local Node may be newer than 24. CI and the image use 24.
6. After a change to `src/db/schema.ts`, run `pnpm db:generate` and commit `drizzle/`. CI fails
   when the migrations and the schema differ.
7. Local dev: set `DATA_DIR=./data` (git-ignored). The default `/data` is for the container.
8. The standalone server runs from its own folder, so migrations are read from
   `<cwd>/drizzle`. The Dockerfile copies `drizzle/` next to `server.js`.
9. Store deck file paths relative to `DATA_DIR` (`decks/<deckId>/v<n>/...`), never absolute.
10. Better Auth 1.7 has no `signIn.oauth2` and no `genericOAuthClient`. Start login with
    `authClient.signIn.social({ provider: "oidc" })`.
11. Invited rows need a lowercase email and `emailVerified: true`. Without them the OIDC
    account is not linked and the login fails with `account_not_linked`.
12. Never build Better Auth at module load: use `getAuth()`. Built early, it needs env vars
    during `next build` and fetches OIDC discovery.
13. The proxy only sees a cookie, not a valid session. Every page and Server Action must call
    `requireUser()` or `requireAdmin()`. Only `/s/<name>` (public links) skips this: it checks
    the link row, its options and the gate cookie on every request instead. The phone remote
    (`/remote/<code>`, `/api/remote/claim`, `/phone`, `/nav`) also skips it: the first phone to
    claim the code gets a phone key, and that key is the check.
14. Pages that read the database must be dynamic. `getSessionUser()` reads the request
    headers first for that; other pages call `await connection()`.
15. With a proxy, Next 16 keeps only the first 10 MB of a body. `proxyClientMaxBodySize` in
    `next.config.ts` must stay above the upload limit.
16. Version files are built in `DATA_DIR/tmp/` and moved into `decks/` inside the DB
    transaction. Never write into `decks/` directly.
17. Deck files are served only from `/d/<token>/…`, which reads no session or cookie. Never
    add `allow-same-origin`: not on the iframe `sandbox`, not in the CSP `sandbox`. Deck
    responses send `access-control-allow-origin: *`: from its opaque origin a deck needs it to
    load its own fonts and for the thumbnail capture. `/d/` reads no cookie, so this is safe.
    The capture library (`__dv/capture.js`) is SnapDOM's bundle, read by path from
    `node_modules`; the Dockerfile copies it, because the build trace leaves it out.
18. The iframe `src` must end in `/index.html`. Next strips trailing slashes, so
    `/d/<token>/` would break the deck's relative asset paths.
19. office2pdf gets the zip that `repackPptx` rebuilt, never the upload. A zip can lie about
    its sizes; only fflate's copy keeps each entry within the checked limits.
20. The image needs `office2pdf` and the crosextra fonts; the e2e pptx tests fail without them.
21. Thumbnails are `thumb.webp` or `thumb.png` in `dirname(version.filePath)`; a restored version
    shares its source's picture.
22. pdf.js runs on the server to check uploaded PDFs (`src/lib/upload/pdf.ts`). It detaches
    the buffer it gets, so pass it a copy; `pdfjs-dist` stays in `serverExternalPackages`.
23. The image starts `launcher.js`, not `server.js`. It starts the mail worker only when SMTP
    is set and forwards SIGTERM to both; keep `docker stop` under 5 s. `mailer.js` and
    `launcher.js` are esbuild bundles (`pnpm build:mailer`, part of `pnpm build`); the
    Dockerfile links `better-sqlite3` into `node_modules`, because the standalone trace hides it.
24. The app never talks to SMTP: it only writes `email_outbox` rows (`src/lib/mail/`). Mail
    code lives in `src/lib/mail/`, not `src/lib/email/`: `@/lib/email` is the email-address
    helper. Enqueue functions never throw.
25. Photo decks are served only as `slides/NNNN.<ext>` from `/d/<token>/`; the ending comes
    from the bytes, never from the upload name.
26. Each image arch builds natively (CI runs arm64 on `ubuntu-24.04-arm`). The standalone trace
    keeps only the build machine's `better-sqlite3` prebuild, so never build the app stage with
    `FROM --platform=$BUILDPLATFORM`: an arm64 image would ship the x64 `.node` file.
27. `docs/` is standalone: it has its own `package.json`, lockfile and `pnpm-workspace.yaml`
    (that file stops pnpm from using the root workspace). Never add `docs/` to the root
    workspace. The root `tsconfig.json`, `.dockerignore` and `biome.json` skip it. Docs pages
    link to each other as relative `.md` files (`../reference/environment-variables.md`), so
    the links also work on GitHub; a rehype plugin turns them into site links.

## Conventions

- Conventional Commits, atomic. Scopes name the surface: `viewer`, `upload`, `share`, `auth`,
  `db`, `ci`.
- PRs merge with merge commits only. Aim for about 600 changed lines per PR.
- Server code logs through `logger("<module>")` from `@/lib/log` (pino), not `console`. Pass
  errors as `{ err }`, so the stack and the cause are kept. Never import it into browser code.

## CI

On a PR, these jobs run:

- `checks`: `pnpm lint`, `pnpm typecheck`, migrations match the schema (`pnpm db:generate`
  changes nothing), `pnpm test`
- `docs`: installs and builds the docs site in `docs/`; the build fails on a broken internal
  link
- `image`: `docker build` for amd64 and arm64, each on its own native runner
  (`ubuntu-24.04-arm` for arm64), reading the GitHub Actions cache of its arch; hands each
  image to the next jobs as an artifact (`image-<arch>`). Only `publish` writes the cache: the
  repo cache is capped at 10 GB
- `smoke` (after `image`, both arches): with no env vars, `/api/health` answers and `/`
  answers 503; `office2pdf` turns `e2e/fixtures/smoke.pptx` into a PDF; `/data` is writable,
  `app.db` has the tables, a marker row survives `docker restart`
- `e2e` (after `image`, amd64 only): the mock OIDC provider and a configured container (host
  network), then `pnpm e2e`; uploads land in `/data/decks`; `docker stop` takes less than 5 s
- `verify`: passes only when `checks`, `docs`, `smoke` and `e2e` pass. It is the only
  required check on `main`; keep the name when you change the jobs

Playwright installs Chromium without `--with-deps`: the apt step is slow and flaky. It installs
the libraries only when Chromium fails to start.

On a push to `main`, only the publish and release jobs run. `main` only takes up-to-date PRs
that passed `verify`, so it does not test again.

- `publish` and `publish-merge`: each arch pushes its image by digest; `publish-merge` then tags
  both as one image: `ghcr.io/diegoheer/deckview:sha-<sha>` and `:edge`. It refuses to tag
  unless both digests are there.
- `release-please` (after `publish-merge`, so no release without an image): opens or updates
  the one release PR, or makes the tag `vX.Y.Z` and the GitHub Release when that PR is
  merged. It uses the PAT `RELEASE_PLEASE_TOKEN`: a PR opened with `GITHUB_TOKEN` starts no
  CI, so `verify` would never pass on it. The PAT is fine-grained, for this repo only:
  Contents, Pull requests and Issues read/write. When it expires, this job fails on every
  push to `main`.
- `publish-release`: only on a release. Tags the release commit's image `:X.Y.Z`, `:X.Y`,
  `:X` and `:latest`.

`docs-pages.yml` is a separate workflow: on a push to `main` that changes `docs/` (or by hand),
it builds `docs/` with full git history (for "Last updated") and deploys it to GitHub Pages,
https://diegoheer.github.io/deckview/. A manual run on another branch only builds. The site's
`base` is `/deckview`, set once in `docs/astro.config.mjs`.

Renovate (`renovate.json`) opens dependency PRs on Monday mornings, for versions at least 3 days
old. Patch and minor updates merge by themselves once `verify` passes; majors wait for review.
`node` and `@types/node` stay below 25. office2pdf is an `ARG` with a SHA-256, so Renovate does
not see it: update it by hand.

The commit types pick the version: `fix:`/`perf:` → patch, `feat:` → minor, `!` or
`BREAKING CHANGE:` → major. `chore:`, `ci:`, `docs:` and `test:` alone make no release. Never
edit `CHANGELOG.md` or `.release-please-manifest.json` by hand.

release-please reads history by date and stops at the last release. A branch with commits
older than that release, merged after it, drops out of the next changelog. After a release,
update open PR branches with "Update with rebase", not a merge.

## Design docs

Specs and plans live in `.superpowers/specs/` and `.superpowers/plans/`. They are git-ignored
and never committed. The UI source of truth is `.superpowers/reference/prototype.html`,
`components.html` and `logo.html`.
