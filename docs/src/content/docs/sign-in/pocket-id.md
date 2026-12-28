---
title: Pocket ID
sidebar:
  order: 3
---

This guide connects DeckView to [Pocket ID](https://pocket-id.org/), a small provider that
signs people in with passkeys. It uses `https://id.example.com` for Pocket ID and
`https://deck.example.com` for DeckView. Read [Connect an OIDC provider](../getting-started/oidc.md) first
for what every provider needs.

1. In Pocket ID, open **Administration → Clients** and click **Add client**.
2. Fill in:
   - **Name:** `DeckView`
   - **Client type:** Confidential (the default)
   - **Callback URL:** `https://deck.example.com/api/auth/callback/oidc`
   - **Logout Callback URL:** `https://deck.example.com/sign-in`
3. Click **Create client**. Copy the **Client secret** now: Pocket ID shows it only once.
   Also copy the **Client ID**.
4. Turn on **PKCE** on the client's **Security** card. DeckView always sends it.
5. Open the **Access** tab. A new client lets no one sign in. Under **Who can sign in**,
   choose **All users** or the groups that may use DeckView, and click **Save**. Invites in
   DeckView still decide who gets in.
6. Set DeckView:

   ```bash
   OIDC_ISSUER=https://id.example.com
   OIDC_CLIENT_ID=<the Client ID from step 3>
   OIDC_CLIENT_SECRET='<the Client secret from step 3>'
   OIDC_PROVIDER_NAME='Pocket ID'
   ```

   The issuer is the Pocket ID address, with no path. Put `OIDC_CLIENT_SECRET` in the `.env`
   file, not in `compose.yml`.

## Email

By default, Pocket ID users can edit their own account, email included. Turn that off, so
only admins can change a user's email. Use one of these:

- In Pocket ID, open **Administration → Configuration** and turn off **Self-service account
  editing**. This works in every version.
- Set `ALLOW_OWN_ACCOUNT_EDIT=false` in the Pocket ID environment and restart Pocket ID. In
  Pocket ID 3 and later this works on its own. In Pocket ID 2 it works only together with
  `UI_CONFIG_DISABLED=true`, which makes the whole admin configuration read-only.

## Sign out

"Sign out" ends the Pocket ID session too, with no page to confirm, and comes back to the
DeckView sign-in page. This needs the **Logout Callback URL** from step 2.
