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
vars. `/api/health` always answers.

Open `APP_URL`. The first visit shows the onboarding page; whoever signs in first becomes
the admin and can invite people right away. With [email](#email) set up, an invite is emailed;
without it, use "Copy sign-in link" on the Users page and send the link yourself.

## Set up your OIDC provider

- Redirect URI: `<APP_URL>/api/auth/callback/oidc`
- Scopes: `openid email profile` (the `email` claim is how DeckView matches invites)
- DeckView links a login to the user with the same email and trusts the provider's email
  claim. Users must not be able to set or change their own email at the provider; otherwise
  they can sign in as another user. Authelia with admin-managed users is fine.
- Authelia has no end-session endpoint. Set `OIDC_LOGOUT_URL=https://auth.<domain>/logout`
  so "Sign out" also ends the Authelia session.

## Local development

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

## Configuration

| Var                                     | Required | Notes                                                                             |
| --------------------------------------- | -------- | --------------------------------------------------------------------------------- |
| `APP_URL`                               | yes      | Public base URL, used for the OIDC redirect and short links                       |
| `AUTH_SECRET`                           | yes      | At least 32 characters; signs sessions, cookies and deck tokens                   |
| `OIDC_ISSUER`                           | yes      | Discovery at `/.well-known/openid-configuration`                                  |
| `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` | yes      |                                                                                   |
| `OIDC_SCOPES`                           | no       | Default `openid email profile`                                                    |
| `OIDC_LOGOUT_URL`                       | no       | Where to send the browser after logout (Authelia: `https://auth.<domain>/logout`) |
| `OIDC_PROVIDER_NAME`                    | no       | Sign-in button label, default "SSO"                                               |
| `DATA_DIR`                              | no       | Default `/data`                                                                   |
| `PORT`                                  | no       | Default `3000`                                                                    |
| `OFFICE2PDF_BIN`                        | no       | PowerPoint converter, default `office2pdf` (found on `PATH`)                      |
| `OFFICE2PDF_FONTS`                      | no       | Font folder for the converter, default `/usr/share/fonts/truetype/crosextra`      |
| `SMTP_HOST`                             | no       | SMTP server; email is on only when this is set (see [Email](#email))              |
| `SMTP_PORT`                             | no       | Default `587` (STARTTLS); `465` means implicit TLS                                |
| `SMTP_USER` / `SMTP_PASSWORD`           | no       | SMTP login; a user needs a password                                               |
| `SMTP_FROM`                             | no       | Sender, e.g. `DeckView <deckview@example.com>`; required with `SMTP_HOST`         |

## Email

Email is optional. Without `SMTP_HOST`, DeckView sends nothing and works as before. With it,
the app writes each email to the `email_outbox` table, and a mail worker sends it: a second
process in the same container, started next to the server. A failed send is tried again after
1, 5 and 30 minutes, then marked failed and logged. A missing or wrong SMTP var never stops
the app: it logs `Email is off …` at start and sends nothing.

Invites (Users page and onboarding) send the new person a sign-in link. Sharing a deck emails
the person: a link to the deck, or a sign-in link when the share also invites them. Changing
the access of an existing share sends nothing. "Copy sign-in link" stays, as a fallback when
an email bounces.

Link analytics can alert a deck owner when one of their public links is opened on a new
device (`notifyLinkOpened` in `src/lib/mail/`; at most one email per link every 15 minutes).

A new comment or reply emails the deck owner and the other people in that thread, never the writer (`notifyComment` in `src/lib/mail/`; at most one comment email per person and deck every 15 minutes). The link opens that thread.

## Uploads

- Accepted files: `.html` (or `.htm`), `.zip`, `.pptx` and `.pdf`, up to 25 MB. Old
  `.ppt` files are refused: save them as `.pptx` first.
- A website `.zip` needs `index.html` at the top, or in one folder at the top. Any `.zip`
  can hold at most 2,000 files and 100 MB unpacked. Paths with `..`, absolute paths,
  backslashes, symlinks and password-protected files are refused. `__MACOSX/`,
  `.DS_Store`, `Thumbs.db` and `desktop.ini` are skipped.
- A `.zip` with only `.jpg`, `.png`, `.webp` or `.gif` pictures (in any folders) is a photo
  deck: one picture per slide, in file-name order (`Slide2` before `Slide10`). Pictures
  picked or dropped together become one photo deck the same way. A photo deck takes
  `.pptx`, `.pdf` and picture versions.
- Each version lives in `<DATA_DIR>/decks/<deckId>/v<n>/`: the file as uploaded
  (`original.<ending>`), plus the site to show (`site/`) for HTML and ZIP decks, the
  slides as a PDF (`render/deck.pdf`) for PowerPoint and PDF decks, or the pictures as
  `slides/0001.<ext>`, … for photo decks. For a PDF it is a hard link to the original.
- A `.pptx` is turned into a PDF at upload. If that fails or takes more than 60 s, the
  upload is refused.
- A `.pdf` is shown as it is. A PDF that needs a password to open, or that is damaged,
  is refused. A `.pdf` and a `.pptx` can be versions of the same deck.
- An upload is built in `<DATA_DIR>/tmp/` first. That folder is emptied at start.

## Viewer

- Click a card to open its deck. Keys: `→`, `PageDown` or `Space` for next; `←` or
  `PageUp` for back; `F` for full screen; `Esc` to leave it. On a phone, swipe, or tap the
  left or right side. In full screen the controls hide after 1.5 s without movement.
- The version chip lists older versions. An old version shows a short note under the bar (not in full screen); the owner can
  make it current again (a new version that reuses its files). Download gives the file as
  uploaded.
- Decks run sandboxed: their files come from `/d/<token>/…`, a link that is valid for
  12 hours for one version, with a `sandbox` CSP and no access to cookies or the app API.
  DeckView adds one small script to each page for navigation.
- PowerPoint and PDF decks show as slides, with the same keys, taps and full screen. Animations
  and transitions are not shown. Slides keep their own shape: a 4:3 slide or a portrait
  page gets a box of that shape. A version uploaded before slides were supported shows
  a download button; upload it again to see the slides.
- Phone as remote: press the phone button (or `R`) in the viewer bar, on a public link page
  too, and scan the QR code with a phone. The phone needs no sign-in: the first phone that
  opens the code gets the remote, and the code works once. The phone gets big Back and Next buttons. "Remote on" in the bar pairs another phone or
  ends the remote. Rooms live in memory: a restart or a reload of the screen ends the remote.
  The remote uses server-sent events under `/api/remote/`; a reverse proxy must not buffer
  them (nginx: `proxy_buffering off` for that path).

## Contributing

Found a bug or have an idea? See [CONTRIBUTING.md](CONTRIBUTING.md). Report security
problems in private, as [SECURITY.md](SECURITY.md) explains.

## Licence

[AGPL-3.0-or-later](LICENSE). If you run a changed version as a service for others, you must
offer them its source code.
