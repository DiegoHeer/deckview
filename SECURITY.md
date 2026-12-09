# Security

## Report a vulnerability

Do not open a public issue for a security bug.

Use the [Report a vulnerability](https://github.com/DiegoHeer/deckview/security/advisories/new)
button on the Security tab instead. Only the maintainer sees your report. You get a first reply
within a few days.

Say what you found, how to reproduce it, and which version you run.

## Supported versions

Only the latest release gets security fixes. Until the first release is out, that is the
`ghcr.io/diegoheer/deckview:latest` image, built from `main`.

## Scope

Uploaded decks are served from `/d/` with a sandbox content security policy, also when opened
outside the viewer. A deck runs in an opaque origin, with no access to the app's cookies or API.
A deck that runs its own script is expected. A report about deck script should show that it
escapes that sandbox, for example by reading the session or calling the app as the viewer.
