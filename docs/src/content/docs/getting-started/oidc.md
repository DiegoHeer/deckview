---
title: Connect an OIDC provider
sidebar:
  order: 3
---

DeckView has no passwords of its own. People sign in through your identity provider with
OpenID Connect (OIDC). Any OIDC provider works. Step-by-step guides:

- [Authelia](../sign-in/authelia.md)
- [Pocket ID](../sign-in/pocket-id.md)
- [Authentik](../sign-in/authentik.md)
- [Keycloak](../sign-in/keycloak.md)
- [Zitadel](../sign-in/zitadel.md)
- [Tinyauth](../sign-in/tinyauth.md)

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
| `OIDC_LOGOUT_URL`    | Optional: where "Sign out" sends the browser when the provider has no logout endpoint. See below. |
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

"Sign out" ends the DeckView session. When the provider's discovery has an
`end_session_endpoint`, DeckView also ends the session there: it sends the browser to that
endpoint with the ID token of the sign-in (`id_token_hint`), and the provider sends it back to
`<APP_URL>/sign-in`. Add that address to the client as a post-logout redirect URI, or the
provider shows an error. Each guide names the field.

Some providers, such as Authelia, have no such endpoint. Then "Sign out" ends only the DeckView
session, and the next "Sign in" can go through without a password. To end both, set
`OIDC_LOGOUT_URL` to the provider's logout page. DeckView uses it only when the provider has
no end-session endpoint.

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
  [Logs and troubleshooting](../server/logs-and-troubleshooting.md#sign-in) explains
  the `Sign-in failed` line.

## DeckView cannot reach your provider

The onboarding and sign-in pages say "DeckView cannot reach `<OIDC_ISSUER>` from inside its
container", and the log has the same line. Your browser may reach the provider, but the
DeckView container must reach it too: it fetches the provider's settings and tokens itself.

Test it from inside the container:

```bash
docker compose exec deckview node -e "fetch('<OIDC_ISSUER>/.well-known/openid-configuration').then(r=>console.log(r.status),e=>console.log(e.cause?.code??e.message))"
```

`200` means it works. The common causes of an error:

- `ENOTFOUND`: the container cannot look up the name. A name in the host's `/etc/hosts` is
  not seen inside Docker, and a container may not use the same DNS server as your laptop.
  Use a name the host's DNS server knows, or add the name to the service with
  [`extra_hosts`](https://docs.docker.com/reference/compose-file/services/#extra_hosts).
- `ECONNREFUSED` or no answer within 5 seconds: the name points to an address the container
  cannot reach. With the provider on the same host, the public address often loops back
  through your router, and many routers do not allow that (hairpin NAT). Point the name to
  the host's local address with `extra_hosts`, or put both on one Docker network.
- "`<OIDC_ISSUER>` answered, but not with an OpenID configuration": DeckView reached the
  address, so the network is fine, but `OIDC_ISSUER` is not the issuer (for example
  `HTTP 404`). Check it as shown under
  [What every provider needs](#what-every-provider-needs).

When the provider calls itself by another address than `OIDC_ISSUER` (for example an inside
and an outside address), the log says so at start. Sign-in still works: DeckView uses the
address the provider gives.
