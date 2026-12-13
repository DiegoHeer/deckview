---
title: Viewer
sidebar:
  order: 2
---

![The deck goes full screen and shows a QR code; a phone opens it, gets Back and Next buttons, and each tap on Next moves the big screen one slide](/deckview/clips/present.webp)

- Click a card to open its deck. Keys: `→`, `PageDown` or `Space` for next; `←` or
  `PageUp` for back; `F` for full screen; `Esc` to leave it. On a phone, swipe, or tap the
  left or right side. In full screen the controls hide after 1.5 s without movement.
- The version chip lists older versions. An old version shows a short note under the bar (not in full screen); the owner can
  make it current again (a new version that reuses its files). Download gives the file as
  uploaded.
- Decks run sandboxed: their files come from `/d/<token>/…`, a link that is valid for
  12 hours for one version, with a `sandbox` CSP and no access to cookies or the app API.
  DeckView adds one small script to each page for navigation.
- PowerPoint and PDF decks show as slides, with the same keys, taps and full screen. Animations
  and transitions are not shown. Slides keep their own shape: a 4:3 slide or a portrait
  page gets a box of that shape. A version uploaded before slides were supported shows
  a download button; upload it again to see the slides.
- Phone as remote: press the phone button (or `R`) in the viewer bar, on a public link page
  too, and scan the QR code with a phone. The phone needs no sign-in: the first phone that
  opens the code gets the remote, and the code works once. The phone gets big Back and Next buttons. "Remote on" in the bar pairs another phone or
  ends the remote. Rooms live in memory: a restart or a reload of the screen ends the remote.
  The remote uses server-sent events under `/api/remote/`; a reverse proxy must not buffer
  them (see [Reverse proxy](../getting-started/reverse-proxy.md)).
