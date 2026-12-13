---
title: Authentik
sidebar:
  order: 4
---

This guide connects DeckView to [Authentik](https://goauthentik.io/). It uses
`https://authentik.example.com` for Authentik and `https://deck.example.com` for DeckView.
Read [Connect an OIDC provider](../getting-started/oidc.md) first for what every provider needs.

1. In the Authentik admin interface, open **Applications → Applications** and click
   **New Application** (with a new provider).
2. **Application:** name it `DeckView`. Note the **Slug**, for example `deckview`.
3. **Choose a Provider:** **OAuth2/OpenID Connect**.
4. **Configure the Provider:**
   - Pick an authorization flow.
   - **Client type:** Confidential.
   - Copy the **Client ID** and the **Client Secret**.
   - **Redirect URIs:** add one with matching mode **Strict**:
     `https://deck.example.com/api/auth/callback/oidc`.
   - **Signing key:** pick any key.
5. **Configure Bindings:** leave it empty to let every Authentik user reach DeckView, or bind
   a group. Invites in DeckView still decide who gets in.
6. Click **Create Application** on the last step.
7. Set DeckView:

   ```bash
   OIDC_ISSUER=https://authentik.example.com/application/o/deckview/
   OIDC_CLIENT_ID=<the Client ID from step 4>
   OIDC_CLIENT_SECRET='<the Client Secret from step 4>'
   OIDC_PROVIDER_NAME=Authentik
   OIDC_LOGOUT_URL=https://authentik.example.com/application/o/deckview/end-session/
   ```

   Each Authentik application has its own issuer: `/application/o/<slug>/`. Put
   `OIDC_CLIENT_SECRET` in the `.env` file, not in `compose.yml`.

Authentik sends `email_verified: false` by default. That is fine: DeckView does not read it.

## Email

Check that **Allow users to change email** is off in the Authentik system settings. It is
off by default. With it on, a user can take over the DeckView account of another user.

## Sign out

`OIDC_LOGOUT_URL=https://authentik.example.com/application/o/deckview/end-session/` ends the
DeckView session at Authentik. By default the Authentik session itself stays open; the
person signs out of Authentik there if they want to.
