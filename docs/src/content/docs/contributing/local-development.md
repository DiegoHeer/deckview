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
