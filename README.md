# DeckView

Show and share HTML, PowerPoint and PDF decks from a short link or QR code.
Self-hosted, one Docker container, sign-in with your own SSO.

**Status:** early. You can sign in with OIDC: the first person becomes the admin, and
everyone after that must be invited. The admin invites people, changes roles and removes
people on the Users page. You can upload decks (button or drag and drop), add versions,
rename and delete them; the admin gives the decks of a removed person to someone else.
You open decks in the viewer, and share a deck with your team in DeckView: they can view it,
or also upload versions. The owner can make a public link with a two-word name, a QR code,
options and an expiry date. Visitors open it at `/s/<name>` without an account; the
owner can ask for their email first, and allow downloads and older versions. Controls
have tooltips and work by keyboard, and the app fits a phone screen.

## Quickstart

Docker Compose: copy [`docker-compose.yml`](docker-compose.yml) into a new folder and set
`APP_URL`, `OIDC_ISSUER` and `OIDC_CLIENT_ID` in it. Then:

```bash
printf "AUTH_SECRET='%s'\nOIDC_CLIENT_SECRET='%s'\n" "$(openssl rand -hex 32)" 'your-client-secret' > .env
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
```

Then open `APP_URL`: whoever signs in first becomes the admin. Plain `docker run`, image
tags and the first sign-in: see the full
[Quickstart](docs/src/content/docs/getting-started/quickstart.md).

## Docs

Read the docs at **https://diegoheer.github.io/deckview/**. The source is in `docs/`:

- [Quickstart](docs/src/content/docs/getting-started/quickstart.md): compose, Docker, image tags, first sign-in
- [Connect an OIDC provider](docs/src/content/docs/sign-in/oidc.md): what every provider needs, with guides for Authelia, Pocket ID and Authentik
- [Upload decks](docs/src/content/docs/use/upload.md): file types, limits, where versions are stored
- [Viewer](docs/src/content/docs/use/viewer.md): keys, versions, sandbox, phone remote
- [Send email (SMTP)](docs/src/content/docs/self-hosting/email.md): set up with Gmail or another account, what it sends
- [Reverse proxy](docs/src/content/docs/self-hosting/reverse-proxy.md): Caddy, Traefik and nginx examples
- [Back up and upgrade](docs/src/content/docs/self-hosting/backup-and-upgrade.md): what to back up, restore, upgrade
- [Environment variables](docs/src/content/docs/reference/environment-variables.md): every setting
- [Limits](docs/src/content/docs/reference/limits.md): what DeckView does not do
- [Local development](docs/src/content/docs/contributing/local-development.md): run the app and the docs locally

## Contributing

Found a bug or have an idea? See [CONTRIBUTING.md](CONTRIBUTING.md). Report security
problems in private, as [SECURITY.md](SECURITY.md) explains.

## Licence

[AGPL-3.0-or-later](LICENSE). If you run a changed version as a service for others, you must
offer them its source code.
