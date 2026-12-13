---
title: Zitadel
sidebar:
  order: 6
---

This guide connects DeckView to [Zitadel](https://zitadel.com/). It uses
`https://auth.example.com` for Zitadel and `https://deck.example.com` for DeckView. Read
[Connect an OIDC provider](../getting-started/oidc.md) first for what every provider needs.

1. In the Zitadel console, open **Projects** and click **Create New Project**. Name it
   `DeckView` and click **Continue**.
2. Under **Applications**, click **New**.
3. **Name and Type:** name it `DeckView`, pick **Web** and click **Continue**.
4. **Authentication Method:** pick **Code** and click **Continue**.
5. **Redirect URIs:** add `https://deck.example.com/api/auth/callback/oidc` and click
   **Continue**.
6. Click **Create**. Copy the **ClientId** and the **ClientSecret** now: Zitadel shows the
   secret only once.
7. Set DeckView:

   ```bash
   OIDC_ISSUER=https://auth.example.com
   OIDC_CLIENT_ID=<the ClientId from step 6>
   OIDC_CLIENT_SECRET='<the ClientSecret from step 6>'
   OIDC_PROVIDER_NAME=Zitadel
   OIDC_REQUIRE_VERIFIED_EMAIL=true
   OIDC_LOGOUT_URL=https://auth.example.com/oidc/v1/end_session
   ```

   The issuer is the Zitadel address, with no path. Put `OIDC_CLIENT_SECRET` in the `.env`
   file, not in `compose.yml`.

## Email

Zitadel users can change their own email, and Zitadel has no setting to stop that. A changed
email stays "not verified" until the user enters the code that Zitadel mails to it. Keep
`OIDC_REQUIRE_VERIFIED_EMAIL=true`: then DeckView lets in only verified emails, and no one can
take over an invite with an email they do not own.

So every DeckView user needs a verified email in Zitadel. When you create a user, tick
**Email Verified**, or let Zitadel send the invitation email, which verifies it.

If you add identity providers (sign in with Google, GitHub or another OIDC provider), Zitadel
takes a new user's email from that provider and can mark it as verified. Add only providers
that you trust to send the correct email.

Also turn off sign-up by strangers. In the organization's **Settings**, open **Login Behavior
and Security**, clear **User Registration allowed** and click **Save**. The login page can
show the old setting until you restart the Zitadel login container.

## Sign out

`OIDC_LOGOUT_URL=https://auth.example.com/oidc/v1/end_session` sends the browser to the
Zitadel page "Click an account to end the session". The person clicks their account there to
end the Zitadel session too.
