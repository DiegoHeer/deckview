---
title: Authelia
sidebar:
  order: 2
---

This guide connects DeckView to [Authelia](https://www.authelia.com/). It uses
`https://auth.example.com` for Authelia and `https://deck.example.com` for DeckView.
Read [Connect an OIDC provider](../getting-started/oidc.md) first for what every provider needs.

1. Make a client secret and its hash (digest). Authelia stores only the hash:

   ```bash
   docker run --rm authelia/authelia:latest authelia crypto hash generate pbkdf2 \
     --variant sha512 --random --random.length 72 --random.charset rfc3986
   ```

   It prints a random password (for DeckView) and its digest (for Authelia).

2. Add a client to the Authelia configuration, under `identity_providers.oidc.clients`:

   ```yaml
   - client_id: 'deckview'
     client_name: 'DeckView'
     client_secret: '<the digest from step 1>'
     public: false
     authorization_policy: 'two_factor'
     require_pkce: true
     pkce_challenge_method: 'S256'
     redirect_uris:
       - 'https://deck.example.com/api/auth/callback/oidc'
     scopes:
       - 'openid'
       - 'profile'
       - 'email'
     token_endpoint_auth_method: 'client_secret_post'
   ```

   Keep `token_endpoint_auth_method: 'client_secret_post'`. Without it, Authelia expects the
   secret in a header, and sign-in fails with `invalid_client`.
   `authorization_policy` can also be `one_factor` or one of your own policies.

3. Restart Authelia.
4. Set DeckView:

   ```bash
   OIDC_ISSUER=https://auth.example.com
   OIDC_CLIENT_ID=deckview
   OIDC_CLIENT_SECRET='<the random password from step 1>'
   OIDC_PROVIDER_NAME=Authelia
   OIDC_LOGOUT_URL=https://auth.example.com/logout
   ```

   Put `OIDC_CLIENT_SECRET` in the `.env` file, not in `compose.yml`.

## Email

With the file backend (`users_database.yml`), only the admin edits that file, so users
cannot change their own email. With LDAP, make sure users cannot change their `mail`
attribute.

## Sign out

Authelia has no OIDC logout for apps. `OIDC_LOGOUT_URL=https://auth.example.com/logout`
sends the browser to the Authelia logout page, which ends the Authelia session too.
