---
title: Connect an OIDC provider
---

- Redirect URI: `<APP_URL>/api/auth/callback/oidc`
- Scopes: `openid email profile` (the `email` claim is how DeckView matches invites)
- DeckView links a login to the user with the same email and trusts the provider's email
  claim. Users must not be able to set or change their own email at the provider; otherwise
  they can sign in as another user. Authelia with admin-managed users is fine.
- Authelia has no end-session endpoint. Set `OIDC_LOGOUT_URL=https://auth.<domain>/logout`
  so "Sign out" also ends the Authelia session.
