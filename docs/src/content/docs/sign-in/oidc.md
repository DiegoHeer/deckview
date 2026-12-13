---
title: Connect an OIDC provider
sidebar:
  order: 1
---

DeckView has no passwords of its own. People sign in through your identity provider with
OpenID Connect (OIDC). Any OIDC provider works. Step-by-step guides:

- [Authelia](./authelia.md)
- [Pocket ID](./pocket-id.md)
- [Authentik](./authentik.md)
- [Keycloak](./keycloak.md)
- [Zitadel](./zitadel.md)
- [Tinyauth](./tinyauth.md)

## What every provider needs

Create one client (also called an app) for DeckView at the provider:

- **Client type:** confidential, with a client secret.
- **Redirect URI:** `<APP_URL>/api/auth/callback/oidc`, for example
  `https://deck.example.com/api/auth/callback/oidc`. Most providers need the exact text.
- **Scopes:** `openid email profile`. DeckView needs the `email` claim: it matches the
  person to an invite by email.
- **Client authentication:** DeckView sends the client secret in the request body
  (`client_secret_post`). Some providers expect it in a header by default; change that.
- **PKCE:** DeckView always sends PKCE with `S256`. You can make the provider require it.

Then set these in DeckView (see [Environment variables](../reference/environment-variables.md)):

| Variable             | Value                                                                    |
| -------------------- | ------------------------------------------------------------------------ |
| `OIDC_ISSUER`        | The issuer URL of the provider. DeckView reads `<OIDC_ISSUER>/.well-known/openid-configuration`. |
| `OIDC_CLIENT_ID`     | The client ID from the provider                                          |
| `OIDC_CLIENT_SECRET` | The client secret from the provider                                      |
| `OIDC_PROVIDER_NAME` | Optional: the text on the sign-in button, such as `Authelia`. Default `SSO`. |
| `OIDC_LOGOUT_URL`    | Optional: where "Sign out" sends the browser. See below.                 |
| `OIDC_REQUIRE_VERIFIED_EMAIL` | Optional: `true` to let in only emails that the provider marks as verified. Default `false`. See below. |

To check the issuer, open `<OIDC_ISSUER>/.well-known/openid-configuration` in a browser. It
must show JSON.

## Users must not change their own email

DeckView links a sign-in to the invited user with the same email. It trusts the email that
the provider sends. If a person can change their own email at the provider, they can set
it to the email of another user and sign in as that user. So only admins may set emails at
the provider. Each guide shows the setting.

Some providers have no such setting, but they mark a changed email as not verified until the
user proves they own it. For those, set `OIDC_REQUIRE_VERIFIED_EMAIL=true`. DeckView then
refuses every sign-in where the provider sends `email_verified: false`. A missing
`email_verified` counts as `false`. The claim must come with the email: when the ID token has
the email, DeckView reads only the ID token. Do not set it for a provider that sends `false`
for good emails too, such as Authentik by default: then no one can sign in.

Invites are the gate: a person who can sign in at the provider still needs an invite in
DeckView. You do not have to limit the client to a group at the provider, but you can.

## Sign out

"Sign out" ends the DeckView session. It does not end the session at the provider, so the
next "Sign in" can go through without a password. To end both, set `OIDC_LOGOUT_URL` to the
provider's logout page. Each guide gives the URL.

## When sign-in fails

- `invalid_client` at the provider: the client secret is wrong, or the provider expects the
  secret in a header. Set the client authentication to `client_secret_post`.
- The provider says the redirect URI is wrong: compare it letter by letter with
  `<APP_URL>/api/auth/callback/oidc`. `APP_URL` must be the public `https` address.
- DeckView shows "You are not invited": the person has no invite, or the provider sends
  another email than the one in the invite. Check the email on the Users page.
- DeckView shows "Your email is not verified": `OIDC_REQUIRE_VERIFIED_EMAIL` is `true`, and
  the provider sends `email_verified: false`. Verify the email at the provider.
- DeckView shows "Sign-in failed": read the DeckView log (`docker compose logs deckview`).
  [Logs and troubleshooting](../self-hosting/logs-and-troubleshooting.md#sign-in) explains
  the `Sign-in failed` line.
