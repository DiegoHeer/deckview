---
title: Quickstart
---

## Before you start

DeckView needs four things. Get them ready in this order:

1. **A machine with Docker.** A 64-bit machine (amd64 or arm64) that is always on, with
   Docker and Docker Compose: [install Docker Engine](https://docs.docker.com/engine/install/).
2. **A domain for DeckView.** A domain or subdomain only for DeckView, such as
   `deck.example.com`, with a DNS record. A sub-path such as `example.com/deckview` does not
   work (see [Limits](../reference/limits.md)).
3. **A way to serve it over HTTPS.** Pick one of the setups under [Install](#install), or
   your own reverse proxy. See [Reverse proxy](../self-hosting/reverse-proxy.md), Caddy's
   [automatic HTTPS](https://caddyserver.com/docs/automatic-https) and
   [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/).
4. **An OIDC provider with a client for DeckView.** This is the sign-in (SSO) service, such
   as Authentik, Keycloak or Pocket ID. The client needs DeckView's redirect URL, so set it up
   after the domain. See [OIDC](../sign-in/oidc.md).

Every setup needs the client secret from step 4, so start DeckView only when all four are
ready.

Optional: [email](../self-hosting/email.md) for invites and notices. Your job:
[backups](../self-hosting/backup-and-upgrade.md).

DeckView also works on a LAN or over a VPN, but then public links do not reach people
outside it.

## Install

Pick one setup from [`deploy/`](https://github.com/DiegoHeer/deckview/tree/main/deploy) and
run its lines in a new, empty folder. The comments at the top of each `compose.yml` say the
same.

### Your own proxy (`deploy/basic/`)

DeckView on port `3000`, for the proxy you already run.

```bash
curl -O https://raw.githubusercontent.com/DiegoHeer/deckview/main/deploy/basic/compose.yml
# set APP_URL, OIDC_ISSUER and OIDC_CLIENT_ID in compose.yml
echo "OIDC_CLIENT_SECRET='your-client-secret'" > .env
docker compose up -d
```

Then point your proxy at port `3000`: see
[Your own proxy](../self-hosting/reverse-proxy.md#your-own-proxy).

### Caddy (`deploy/caddy/`)

Caddy gets the HTTPS certificate. Point the domain's DNS record at this machine and open
ports 80 and 443 to it.

```bash
curl -O https://raw.githubusercontent.com/DiegoHeer/deckview/main/deploy/caddy/compose.yml
curl -O https://raw.githubusercontent.com/DiegoHeer/deckview/main/deploy/caddy/Caddyfile
# set OIDC_ISSUER and OIDC_CLIENT_ID in compose.yml
echo "DECKVIEW_DOMAIN=deck.example.com" > .env
echo "OIDC_CLIENT_SECRET='your-client-secret'" >> .env
docker compose up -d
```

### Cloudflare Tunnel (`deploy/cloudflare-tunnel/`)

No open ports. Your domain must be on Cloudflare.
[Create a tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/create-remote-tunnel/),
copy its token, and give it a public hostname (your domain) with the service
`http://deckview:3000`.

```bash
curl -O https://raw.githubusercontent.com/DiegoHeer/deckview/main/deploy/cloudflare-tunnel/compose.yml
# set OIDC_ISSUER and OIDC_CLIENT_ID in compose.yml
echo "DECKVIEW_DOMAIN=deck.example.com" > .env
echo "TUNNEL_TOKEN='your-tunnel-token'" >> .env
echo "OIDC_CLIENT_SECRET='your-client-secret'" >> .env
docker compose up -d
```

### Plain Docker

Behind your own proxy, without Compose:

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
