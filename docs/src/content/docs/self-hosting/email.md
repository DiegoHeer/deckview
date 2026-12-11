---
title: Send email (SMTP)
---

Email is optional. Without `SMTP_HOST`, DeckView sends nothing and works as before. With it,
the app writes each email to the `email_outbox` table, and a mail worker sends it: a second
process in the same container, started next to the server. A failed send is tried again after
1, 5 and 30 minutes, then marked failed and logged. A missing or wrong SMTP var never stops
the app: it logs `Email is off …` at start and sends nothing. The SMTP vars are listed in
[Environment variables](../reference/environment-variables.md).

## Choose which emails go out

Admins open **Settings → Email** from the account menu. "Send email" turns all notification
email on or off. Under it, each kind has its own switch: Invites, Shared decks, Comments and
Link opened. The switches are for the whole team and start on. A share that also invites
someone counts as an invite. Link codes (the sign-in code for guests on links with "verify
email") always go out, even with "Send email" off. Emails already queued still go out after a
switch is turned off. Without SMTP the page shows why the switches do nothing.

## What each email does

Invites (Settings → Users and onboarding) send the new person a sign-in link. Sharing a deck emails
the person: a link to the deck, or a sign-in link when the share also invites them. Changing
the access of an existing share sends nothing. "Copy sign-in link" stays, as a fallback when
an email bounces.

Link analytics can alert a deck owner when one of their public links is opened on a new
device (`notifyLinkOpened` in `src/lib/mail/`; at most one email per link every 15 minutes).

A new comment or reply emails the deck owner and the other people in that thread, never the writer (`notifyComment` in `src/lib/mail/`; at most one comment email per person and deck every 15 minutes). The link opens that thread.
