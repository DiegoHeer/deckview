---
title: Local development
---

Node 24 (or 26 and newer) and pnpm 12. Start a mock OIDC provider, where you sign in by
typing any email:

```bash
docker run -d --name oidc -p 8080:8080 -e JSON_CONFIG="$(cat e2e/mock-oidc.json)" \
  ghcr.io/navikt/mock-oauth2-server:7.0.2
pnpm install
DATA_DIR=./data APP_URL=http://localhost:3000 AUTH_SECRET=$(openssl rand -hex 32) \
  OIDC_ISSUER=http://localhost:8080/default OIDC_CLIENT_ID=deckview OIDC_CLIENT_SECRET=dev \
  pnpm dev
```

PowerPoint uploads need the `office2pdf` binary (v0.11.1, from its
[release page](https://github.com/developer0hye/office2pdf/releases/tag/v0.11.1)) and the
Carlito and Caladea fonts. Put it on your `PATH` or set `OFFICE2PDF_BIN`. The Docker image
has both.

## Docs

The docs site lives in `docs/`, a separate pnpm project:

```bash
cd docs
pnpm install
pnpm dev
```

## Demo clips

The clips in the README and on the user guide pages are recorded by a script. It is not
part of CI. You need Docker, `ffmpeg` with `libwebp_anim`, and free ports 443, 3927 and
8927.

```bash
pnpm clips
```

It builds the app image from your branch and starts a throwaway copy at
`https://decks.example.com`, with a mock sign-in and a Caddy TLS proxy. The browser maps
that name to your machine; nothing changes in your system settings. The example deck is in
`clips/deck/`, and the people in it are made up. The script writes the clips to
`docs/public/clips/` and fails when a clip is over its size budget. At the end it removes
its own containers (`deckview-clips-*`) and its database.
