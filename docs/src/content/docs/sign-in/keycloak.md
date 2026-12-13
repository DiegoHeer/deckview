---
title: Keycloak
sidebar:
  order: 5
---

This guide connects DeckView to [Keycloak](https://www.keycloak.org/). It uses
`https://keycloak.example.com` for Keycloak, a realm named `team` and
`https://deck.example.com` for DeckView. Read [Connect an OIDC provider](../getting-started/oidc.md) first
for what every provider needs.

1. In the Keycloak admin console, pick the realm of your users in the realm list. To make
   one, open **Manage realms**, click **Create realm** and enter a **Realm name**.
2. Open **Clients** and click **Create client**.
3. **General settings:** keep **Client type** OpenID Connect. Set **Client ID** to
   `deckview` and **Name** to `DeckView`. Click **Next**.
4. **Capability config:**
   - Turn on **Client authentication**. This makes the client confidential.
   - **Authentication flow:** keep only **Standard flow**.
   - Turn on **Require PKCE**. Keep **PKCE Method** `S256`.

   Click **Next**.
5. **Login settings:** set **Valid redirect URIs** to
   `https://deck.example.com/api/auth/callback/oidc`. Click **Save**.
6. Open the **Credentials** tab of the client. Keep **Client Authenticator** "Client Id and
   Secret" and copy the **Client Secret**.
7. Set DeckView:

   ```bash
   OIDC_ISSUER=https://keycloak.example.com/realms/team
   OIDC_CLIENT_ID=deckview
   OIDC_CLIENT_SECRET='<the Client Secret from step 6>'
   OIDC_PROVIDER_NAME=Keycloak
   OIDC_LOGOUT_URL=https://keycloak.example.com/realms/team/protocol/openid-connect/logout
   ```

   Each realm has its own issuer: `/realms/<realm>`. Put `OIDC_CLIENT_SECRET` in the `.env`
   file, not in `compose.yml`.

Every user who signs in needs an email in Keycloak. Without one, DeckView cannot match the
person to an invite.

## Email

By default, Keycloak users can change their own email in the account console. Turn that off:

1. Open **Realm settings → User profile** and click the `email` attribute.
2. Under **Who can edit?**, clear **User** and keep **Admin**. Click **Save**.

Also check **Realm settings → Login**:

- Keep **User registration** off. With it on, a stranger can make an account with the email
  of an invited person who has no Keycloak account yet. If you need it on, also turn on
  **Verify email**: then the stranger cannot sign in with that email. But the invited person
  cannot make their account until an admin deletes the stranger's account.
- Keep **Duplicate emails** off.

If the realm has identity providers (sign in with Google, GitHub or another OIDC provider),
Keycloak takes a new user's email from that provider. Add only providers that you trust to
send the correct email.

## Sign out

`OIDC_LOGOUT_URL=https://keycloak.example.com/realms/team/protocol/openid-connect/logout`
sends the browser to the Keycloak page "Do you want to log out?". The person clicks
**Logout** there to end the Keycloak session too.
