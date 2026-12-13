<p align="center">
  <img src="src/app/icon.svg" width="96" alt="">
</p>

<h1 align="center">DeckView</h1>

<p align="center">
  Show and share HTML, PowerPoint and PDF decks from a short link or QR code.<br>
  Self-hosted, one Docker container, sign-in with your own SSO.
</p>

![Share a deck from a laptop, open the link on the meeting-room TV, and use a phone as the remote](docs/public/clips/main.webp)

Presenting to a client should not start with a fight. The attachment is blocked by their mail
filter. USB sticks are not allowed. The HDMI cable does not fit, the remote clicker will not
pair, and the laptop battery is at 4%. Their IT blocks the `.html` deck you made with an AI
tool.

With DeckView the deck is a link. Open it on any screen in the room, or send it before the
meeting. Your phone is the remote. Clients comment on the slides without Office or Google
accounts, and you see which slides they read.

## Features

- **Any deck:** HTML (also AI-made decks and zipped sites), PowerPoint, PDF and pictures. [Upload decks](https://diegoheer.github.io/deckview/use/upload/)
- **Phone as remote:** scan a QR code and your phone moves the slides. No app, no pairing.
- **Public links:** a short name like `/s/brave-otter`, a QR code, an optional email or password, downloads and an expiry date. [Share links](https://diegoheer.github.io/deckview/use/share-links/)
- **Team share:** share a deck with a teammate, to view or to upload versions. [Team share](https://diegoheer.github.io/deckview/use/team-share/)
- **Versions:** drop a new file on the deck; links show the newest. Switch versions on the same slide. [Versions](https://diegoheer.github.io/deckview/use/versions/)
- **Comments:** pin a question to a spot on a slide. Visitors on a public link can comment too. [Comments](https://diegoheer.github.io/deckview/use/comments/)
- **Analytics:** who opened the link, and how long each slide held them. [Analytics](https://diegoheer.github.io/deckview/use/analytics/)
- **Your own sign-in:** any OIDC provider (Authelia, Pocket ID, Authentik, Keycloak, Zitadel, Tinyauth, …). The first person is the admin; everyone after that is invited. [Connect an OIDC provider](https://diegoheer.github.io/deckview/getting-started/oidc/)
- **Safe by default:** decks run sandboxed, with no access to cookies or the app.

## Quickstart

You need Docker, a domain with HTTPS and an OIDC provider: see
[Before you start](https://diegoheer.github.io/deckview/getting-started/quickstart/#before-you-start).
For HTTPS, [`deploy/`](deploy/) also has ready-made setups with Caddy or a Cloudflare Tunnel.

Docker Compose: in a new folder, download [`deploy/basic/compose.yml`](deploy/basic/compose.yml)
and set `APP_URL`, `OIDC_ISSUER` and `OIDC_CLIENT_ID` in it. Then:

```bash
curl -O https://raw.githubusercontent.com/DiegoHeer/deckview/main/deploy/basic/compose.yml
# set APP_URL, OIDC_ISSUER and OIDC_CLIENT_ID in compose.yml
echo "OIDC_CLIENT_SECRET='your-client-secret'" > .env
docker compose up -d
```

Then open `APP_URL`: whoever signs in first becomes the admin. Plain `docker run`, image
tags and the first sign-in: see the full
[Quickstart](https://diegoheer.github.io/deckview/getting-started/quickstart/).

## Docs

Read the docs at **https://diegoheer.github.io/deckview/**: setup, sign-in providers, every
feature, email, reverse proxy, backups, every setting and the limits. The source is in
[`docs/`](docs/).

## Contributing

Found a bug or have an idea? See [CONTRIBUTING.md](CONTRIBUTING.md). Report security
problems in private, as [SECURITY.md](SECURITY.md) explains.

## Licence

[AGPL-3.0-or-later](LICENSE). If you run a changed version as a service for others, you must
offer them its source code.
