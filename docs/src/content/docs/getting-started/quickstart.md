---
title: Quickstart
---

Docker Compose: in a new folder, download
[`deploy/basic/compose.yml`](https://github.com/DiegoHeer/deckview/blob/main/deploy/basic/compose.yml)
and set `APP_URL`, `OIDC_ISSUER` and `OIDC_CLIENT_ID` in it. Then:

```bash
curl -O https://raw.githubusercontent.com/DiegoHeer/deckview/main/deploy/basic/compose.yml
# set APP_URL, OIDC_ISSUER and OIDC_CLIENT_ID in compose.yml
echo "OIDC_CLIENT_SECRET='your-client-secret'" > .env
docker compose up -d
```

Or plain Docker:

```bash
docker run -p 3000:3000 -v deckview-data:/data \
  -e APP_URL=https://deck.example.com \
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

The data lives in the Docker volume `deckview-data`. Docker gives it the right owner, so you
do not need `chown`. It holds the SQLite database (`app.db`), the uploaded decks and the
sign-in secret (`auth-secret`). DeckView makes that secret at the first start. Delete the
file to sign everyone out. To back up the volume, see
[Back up and upgrade](../self-hosting/backup-and-upgrade.md).

An older install with a host folder (`./data`, from the root `docker-compose.yml`) keeps
working as it is.

Until the required vars are set, every page answers `503` with the names of the missing
vars. `/api/health` always answers. See [Environment variables](../reference/environment-variables.md)
for every setting.

Open `APP_URL`. The first visit shows the onboarding page; whoever signs in first becomes
the admin and can invite people right away. With [email](../self-hosting/email.md) set up, an
invite is emailed; without it, use "Copy sign-in link" on the Users page and send the link
yourself.
