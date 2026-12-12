---
title: Limits
---

What DeckView does not do yet, or does not do on purpose. Check this list before you
choose DeckView.

## Sign-in and people

- You sign in only through one OIDC provider. There are no passwords, no LDAP, no SAML
  and no second provider.
- People get in only by invite. There is no open sign-up, and there are no groups or
  teams.
- There are no API keys. Uploads and every other action need a signed-in browser.
- The app is in English only.

## Decks

- A file can be at most 25 MB. This limit is fixed in the code; there is no setting for
  it. A `.zip` can hold at most 2,000 files and 100 MB unpacked.
- DeckView shows decks. It cannot edit them, and it cannot convert them to another format
  for download.
- Only `.html`, `.zip`, `.pptx`, `.pdf` and pictures are accepted. Save `.ppt`, Keynote
  and Google Slides decks as `.pptx` or `.pdf` first.
- A `.pptx` becomes a PDF at upload. Animations, transitions, video and sound are lost.
- The image has only two fonts for PowerPoint: Carlito and Caladea (the same size as
  Calibri and Cambria). Other fonts in a `.pptx` are replaced, so text can look different
  or move. Upload a `.pdf` to keep the fonts exactly.

## Running it

- DeckView is one container with SQLite and the files on local disk. There is no
  Postgres and no S3.
- Run one copy only. Phone remotes and the guards that count tries live in the memory of that
  copy. A restart ends every phone remote.
- DeckView needs its own domain or subdomain. It cannot run under a sub-path such as
  `https://example.com/deckview`. See [Reverse proxy](../self-hosting/reverse-proxy.md).
- Behind more than one proxy (for example Cloudflare, then Caddy), DeckView sees the
  outer proxy's address, not the visitor's. Many visitors then share one address for the
  guards on wrong link names, wrong link passwords and email codes. See
  [Reverse proxy](../self-hosting/reverse-proxy.md#more-than-one-proxy).
- There is no backup button. Back up the data folder yourself: see
  [Back up and upgrade](../self-hosting/backup-and-upgrade.md).

## Not planned

- Presenting together in real time. A phone remote moves one screen; nobody else follows
  along.
- One DeckView for many separate companies (multi-tenant hosting).
- A native phone or desktop app. The web app fits a phone screen.
