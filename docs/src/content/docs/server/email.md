---
title: Send email (SMTP)
sidebar:
  order: 1
---

Email is optional. Without `SMTP_HOST`, DeckView sends nothing and works as before. With it,
the app writes each email to the `email_outbox` table, and a mail worker sends it: a second
process in the same container, started next to the server. A failed send is tried again after
1, 5 and 30 minutes, then marked failed and logged. A missing or wrong SMTP var never stops
the app: it logs `Email is off …` at start and sends nothing. The SMTP vars are listed in
[Environment variables](../reference/environment-variables.md).

## Use an email account you already have

You do not need a mail server. DeckView can send through a normal email account, such as
a Gmail address. Most providers do not accept your normal password from an app. They give
you an app password instead: a separate password for one app, which you can delete at any
time.

These steps use Gmail and the [`compose.yml`](https://github.com/DiegoHeer/deckview/blob/main/deploy/basic/compose.yml)
setup. For other providers, see the table below.

1. Turn on 2-Step Verification for the Google account. Google gives app passwords only to
   accounts with it.
2. Open [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords),
   type a name such as `DeckView`, and create the password. Google shows 16 letters once.
   Copy them without spaces.
3. Add the password to the `.env` file, in single quotes:

   ```bash
   SMTP_PASSWORD='abcdefghijklmnop'
   ```

4. In `compose.yml`, remove the `#` in front of the SMTP lines and fill them in:

   ```yaml
   SMTP_HOST: smtp.gmail.com
   SMTP_PORT: 587
   SMTP_USER: you@gmail.com
   SMTP_PASSWORD: ${SMTP_PASSWORD:?set SMTP_PASSWORD in .env}
   SMTP_FROM: DeckView <you@gmail.com>
   ```

   Use the same address in `SMTP_USER` and `SMTP_FROM`. Gmail sends from your own address
   or from an address you added under "Send mail as" in Gmail. A personal Gmail account
   sends at most 500 emails a day.

5. Restart DeckView: `docker compose up -d`.
6. Check it:
   - **Settings → Email** shows `via smtp.gmail.com`. If not, read the banner at the top
     of that page. "SMTP is not set" means `SMTP_HOST` is empty. "SMTP is not set up
     right" names the setting to fix, such as `SMTP_FROM`.
   - The log shows `Mail worker: sending through smtp.gmail.com:587`. If it shows
     `Email is off …` instead, the line names the var that is missing or wrong:
     `docker compose logs deckview | grep -i mail`.
   - Invite a second address of your own on the Users page. With Gmail you can use
     `you+test@gmail.com`: it lands in your own inbox. A failed send shows in the log as
     `Mail … failed, attempt 1: …`, with the reason from the mail server.

### Other providers

| Provider            | `SMTP_HOST`          | `SMTP_PORT` | Password                                        |
| ------------------- | -------------------- | ----------- | ----------------------------------------------- |
| Gmail               | `smtp.gmail.com`     | `587`       | App password (needs 2-Step Verification)        |
| iCloud Mail         | `smtp.mail.me.com`   | `587`       | App-specific password                           |
| Fastmail            | `smtp.fastmail.com`  | `465`       | App password (not on the Basic plan)            |
| Proton Mail         | `smtp.protonmail.ch` | `587`       | SMTP token (paid plan with your own domain)     |

For all of them, `SMTP_USER` is the full email address. Send from that same address in
`SMTP_FROM`, or from an alias the provider has checked.

Some providers do not work:

- **Outlook.com and Hotmail** accept only OAuth2 for sending, since September 2024.
  DeckView logs in with a user name and a password, so it cannot use them.
- **Microsoft 365** accepts a password until the end of December 2026. After that, an
  admin of the Microsoft 365 account must turn on "SMTP AUTH" again.
- **Google Workspace** accounts may not allow app passwords. Ask the admin.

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
