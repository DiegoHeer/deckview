---
title: Quickstart
---

Docker Compose: copy [`docker-compose.yml`](https://github.com/DiegoHeer/deckview/blob/main/docker-compose.yml)
into a new folder and set `APP_URL`, `OIDC_ISSUER` and `OIDC_CLIENT_ID` in it. Then:

```bash
printf "AUTH_SECRET='%s'\nOIDC_CLIENT_SECRET='%s'\n" "$(openssl rand -hex 32)" 'your-client-secret' > .env
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
```

Or plain Docker:

```bash
docker run -p 3000:3000 -v ./data:/data \
  -e APP_URL=https://deck.example.com \
  -e AUTH_SECRET="$(openssl rand -hex 32)" \
  -e OIDC_ISSUER=https://auth.example.com \
  -e OIDC_CLIENT_ID=deckview -e OIDC_CLIENT_SECRET=... \
  ghcr.io/diegoheer/deckview:latest
```

The image runs on amd64 and arm64 (for example a Raspberry Pi 4 or 5 with a 64-bit OS).

Image tags:

- `:latest`: the newest release.
- `:1`, `:1.0`, `:1.0.0`: pin a major, minor or exact release. `:1` gets new features but no
  breaking changes; `:1.0` gets fixes only.
- `:edge`: the newest build of `main`, which may not be released yet.

Keep `AUTH_SECRET` the same across restarts, or everyone is signed out. The host `./data`
folder must be owned by uid 1000, the user the app runs as. It holds the SQLite database
(`app.db`) and the uploaded decks.

Until the required vars are set, every page answers `503` with the names of the missing
vars. `/api/health` always answers. See [Environment variables](../reference/environment-variables.md)
for every setting.

Open `APP_URL`. The first visit shows the onboarding page; whoever signs in first becomes
the admin and can invite people right away. With [email](../self-hosting/email.md) set up, an
invite is emailed; without it, use "Copy sign-in link" on the Users page and send the link
yourself.
