---
title: Environment variables
---

| Var                                     | Required | Notes                                                                                    |
| --------------------------------------- | -------- | ---------------------------------------------------------------------------------------- |
| `APP_URL`                               | yes      | Public base URL, used for the OIDC redirect and short links                              |
| `AUTH_SECRET`                           | no       | At least 32 characters; signs sessions, cookies and deck tokens. When unset, DeckView makes one and keeps it in `<DATA_DIR>/auth-secret` |
| `OIDC_ISSUER`                           | yes      | Discovery at `/.well-known/openid-configuration`                                         |
| `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` | yes      |                                                                                          |
| `OIDC_SCOPES`                           | no       | Default `openid email profile`                                                           |
| `OIDC_LOGOUT_URL`                       | no       | Where to send the browser after logout when the provider has no `end_session_endpoint` (Authelia: `https://auth.<domain>/logout`). See [Sign out](../getting-started/oidc.md#sign-out) |
| `OIDC_PROVIDER_NAME`                    | no       | Sign-in button label, default "SSO"                                                      |
| `OIDC_REQUIRE_VERIFIED_EMAIL`           | no       | `true` or `false` (default). With `true`, sign-in needs `email_verified: true` from the provider. See [Connect an OIDC provider](../getting-started/oidc.md#users-must-not-change-their-own-email) |
| `DATA_DIR`                              | no       | Default `/data`                                                                          |
| `PORT`                                  | no       | Default `3000`                                                                           |
| `LOG_LEVEL`                             | no       | `fatal`, `error`, `warn`, `info` (default), `debug`, `trace` or `silent`. Above `info`, the audit lines of admin actions are not written. See [Logs](../server/logs-and-troubleshooting.md) |
| `LOG_FORMAT`                            | no       | `pretty` (default): readable lines; `json`: one JSON object per line, for log tools      |
| `OFFICE2PDF_BIN`                        | no       | PowerPoint converter, default `office2pdf` (found on `PATH`)                             |
| `OFFICE2PDF_FONTS`                      | no       | Font folder for the converter, default `/usr/share/fonts/truetype/crosextra`             |
| `SMTP_HOST`                             | no       | SMTP server; email is on only when this is set (see [Email](../server/email.md))       |
| `SMTP_PORT`                             | no       | Default `587` (STARTTLS); `465` means implicit TLS                                       |
| `SMTP_USER` / `SMTP_PASSWORD`           | no       | SMTP login; a user needs a password                                                      |
| `SMTP_FROM`                             | no       | Sender, e.g. `DeckView <deckview@example.com>`; required with `SMTP_HOST`                |
