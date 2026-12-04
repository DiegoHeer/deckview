# DeckView

Show and share HTML and PowerPoint decks from a short link or QR code.
Self-hosted, one Docker container, sign-in with your own SSO.

**Status:** early. The app answers `/api/health`, shows a placeholder page and creates its
database at start.

## Quickstart

Local development (Node 24, or 26 and newer; pnpm 12):

```bash
pnpm install
DATA_DIR=./data pnpm dev
```

Docker:

```bash
docker run -p 3000:3000 -v ./data:/data ghcr.io/diegoheer/deckview:latest
```

The host `./data` folder must be owned by uid 1000, the user the app runs as. It holds the
SQLite database (`app.db`) and the uploaded decks.

## Configuration

The required vars are used from PR 4 on (sign-in). Today the app needs none of them.

| Var                                     | Required | Notes                                                                             |
| --------------------------------------- | -------- | --------------------------------------------------------------------------------- |
| `APP_URL`                               | yes      | Public base URL, used for the OIDC redirect and short links                       |
| `AUTH_SECRET`                           | yes      | Signs sessions, cookies and deck tokens                                           |
| `OIDC_ISSUER`                           | yes      | Discovery at `/.well-known/openid-configuration`                                  |
| `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` | yes      |                                                                                   |
| `OIDC_SCOPES`                           | no       | Default `openid email profile`                                                    |
| `OIDC_LOGOUT_URL`                       | no       | Where to send the browser after logout (Authelia: `https://auth.<domain>/logout`) |
| `OIDC_PROVIDER_NAME`                    | no       | Sign-in button label, default "SSO"                                               |
| `DATA_DIR`                              | no       | Default `/data`                                                                   |
| `PORT`                                  | no       | Default `3000`                                                                    |

## Licence

[AGPL-3.0-or-later](LICENSE). If you run a changed version as a service for others, you must
offer them its source code.
