---
title: Tinyauth
sidebar:
  order: 7
---

This guide connects DeckView to [Tinyauth](https://tinyauth.app/), version 5.1 or later. It
uses `https://auth.example.com` for Tinyauth and `https://deck.example.com` for DeckView.
Read [Connect an OIDC provider](../getting-started/oidc.md) first for what every provider needs.

Tinyauth's OIDC server needs Tinyauth on `https` (`TINYAUTH_APPURL`) and its `/data` folder on
a volume: it keeps its keys and sessions there.

1. Make a client:

   ```bash
   docker run --rm ghcr.io/tinyauthapp/tinyauth:v5 oidc create deckview
   ```

   It prints a **Client ID** and a **Client Secret**. Copy both now: Tinyauth cannot show the
   secret again.

2. Add the client to the Tinyauth environment and restart Tinyauth:

   ```bash
   TINYAUTH_OIDC_CLIENTS_DECKVIEW_CLIENTID=<the Client ID from step 1>
   TINYAUTH_OIDC_CLIENTS_DECKVIEW_CLIENTSECRET=<the Client Secret from step 1>
   TINYAUTH_OIDC_CLIENTS_DECKVIEW_TRUSTEDREDIRECTURIS=https://deck.example.com/api/auth/callback/oidc
   TINYAUTH_OIDC_CLIENTS_DECKVIEW_NAME=DeckView
   ```

3. Set DeckView:

   ```bash
   OIDC_ISSUER=https://auth.example.com
   OIDC_CLIENT_ID=<the Client ID from step 1>
   OIDC_CLIENT_SECRET='<the Client Secret from step 1>'
   OIDC_PROVIDER_NAME=Tinyauth
   OIDC_LOGOUT_URL=https://auth.example.com/logout
   ```

   The issuer is the Tinyauth address, with no path. Put `OIDC_CLIENT_SECRET` in the `.env`
   file, not in `compose.yml`.

At the first sign-in, Tinyauth asks "Continue to DeckView?". The person clicks **Authorize**.

## Email

For a local user, Tinyauth sends the email from the user's attributes. Set one for each user,
for example for the user `alice`:

```bash
TINYAUTH_AUTH_USERATTRIBUTES_ALICE_EMAIL=alice@example.com
```

Without it, the email is `<username>@<the Tinyauth address without its first part>`, for
example `alice@example.com` for `https://auth.example.com`. Invite that email in DeckView.

Only the admin sets these emails, in the Tinyauth configuration, so users cannot change their
own email. With LDAP, make sure users cannot change their `mail` attribute. With sign-in
through Google, GitHub or another OAuth provider, Tinyauth passes on that provider's email and
marks it as verified. Add only providers that you trust to send the correct email.

## Sign out

`OIDC_LOGOUT_URL=https://auth.example.com/logout` sends the browser to the Tinyauth logout
page. The person clicks **Logout** there to end the Tinyauth session too.
