---
title: Logs and troubleshooting
sidebar:
  order: 3
---

When something goes wrong, the DeckView log tells you why. This page shows how to read the
log, how to find the line behind an error, and what the common lines mean.

The commands use the [`compose.yml`](https://github.com/DiegoHeer/deckview/blob/main/deploy/basic/compose.yml)
setup: a service named `deckview`. Run them in the folder that holds `compose.yml` (or `docker-compose.yml` for an older install).

## Read the log

DeckView writes its log to standard output, so Docker keeps it:

```bash
docker compose logs deckview            # everything so far
docker compose logs -f deckview         # keep following new lines
docker compose logs --since 1h deckview # the last hour
```

The mail worker runs in the same container, so its lines are in the same log.

Each line starts with the time, the level and the part of the app that wrote it, in square
brackets. The details follow on their own lines:

```
[2026-12-12 13:15:03.207] INFO: [audit] Role changed
    adminId: "u_8f2c"
    userId: "u_19ab"
    role: "admin"
```

Two settings change the log. Both are in
[Environment variables](../reference/environment-variables.md).

- `LOG_LEVEL` sets which lines are written: `fatal`, `error`, `warn`, `info` (default),
  `debug`, `trace` or `silent`. Each level also writes the levels before it. Use `debug`
  for more detail while you look for a problem. Above `info`, the
  [audit lines](#audit-log-of-admin-actions) are not written.
- `LOG_FORMAT` sets the format. `pretty` (default) is the format above. `json` writes one
  JSON object per line, for log tools such as Loki or Elasticsearch:

  ```json
  {"level":"info","time":"2026-12-12T16:15:03.309Z","module":"audit","adminId":"u_8f2c","userId":"u_19ab","role":"admin","msg":"Role changed"}
  ```

## Find the line behind an error page

When the server fails on a page, DeckView shows an error page with an **Error code**. Ask
the user for that code, then search the log for it:

```bash
docker compose logs deckview | grep -B 40 '<error code>'
```

The entry is `[request] Request failed`. Its `digest` field is the error code. The entry also
has the error with its stack, the method and the route. In the `pretty` format the stack
comes before the code, so the command shows the 40 lines before it. With `LOG_FORMAT=json`
the whole entry is on one line.

An error page without a code is a browser error. See
[Browser errors](#browser-errors).

## What the common lines mean

### Start-up

- `[startup] DeckView is starting`: the first line at each start. It shows the version, the
  Node version, the data folder, `APP_URL`, the OIDC issuer and whether email is on. Check
  these values first when something is set up wrong.
- `[startup] DeckView is not configured. Missing or invalid: …`: a required setting is
  missing or wrong. The app answers every page with 503 until you fix it.
- `[startup] Email is off. SMTP is not configured right. Missing or invalid: …`: an SMTP
  setting is wrong. The app works, but sends no email. See [Send email](email.md).

### Sign-in

`[auth] Sign-in failed` (warn) is written when a sign-in comes back with an error. The
`error` field says why:

| `error`              | What it means                                                                 |
| -------------------- | ----------------------------------------------------------------------------- |
| `not_invited`        | The email is not on the Users page. Invite it, or check that the provider sends the same email |
| `account_not_linked` | The provider account could not be linked to the invite. The provider sent another email than the invited one, or did not mark the email as verified (`email_verified`). Check the email on the Users page and in the provider |
| `email_not_verified` | `OIDC_REQUIRE_VERIFIED_EMAIL` is `true` and the provider did not send `email_verified: true` with the email. Verify the email at the provider, and check that it sends the claim |
| `access_denied`      | The user, or the provider, said no at the provider's page                    |

Other codes and other `[auth]` lines come from the sign-in library itself. For provider problems, such as
a wrong client secret, see [When sign-in fails](../getting-started/oidc.md#when-sign-in-fails).

### Uploads

- `[upload] Upload rejected` (info): DeckView refused a file and told the user why. The
  `code` field names the reason, for example `too_large`, `zip_broken` or `pdf_broken`.
  `reason` gives more detail when there is some. The user already saw a message, so this
  needs no action, with one exception: `code: "server_error"` means the server could not
  do the work. Look for the error line just before it.
- `[upload] Upload failed` (error): the server failed, for example because the disk is
  full. The user saw "Upload failed. Try again." Read the error in the line.
- `[upload] office2pdf failed` (error): a PowerPoint file could not be turned into a PDF.
  If every PowerPoint upload fails this way, followed by `Upload rejected` with
  `code: "server_error"`, the converter is missing or cannot start. Check
  `OFFICE2PDF_BIN` in [Environment variables](../reference/environment-variables.md).

### Email

- `[mailer] Mail failed` (error): one send failed. The `reason` field has the answer of the
  mail server. DeckView tries again after 1, 5 and 30 minutes.
- `[mailer] Mail given up` (error): the last try failed too. This mail is not sent.
- `[mailer] Mail expired` (warn): an access-code mail waited too long, so DeckView dropped
  it. A visitor asks for this code to open a share link that checks the email. The code in
  it would not work anymore. This shows that mail was slow or down for a while.

### Browser errors

`[browser] Browser error` (warn): a page failed in the browser of a signed-in user. The
`source` field says where, for example `error-page` or `pdf-slide`. The `message` and
`stack` fields have the error.

### Audit log of admin actions

Each admin action writes one `[audit]` line at `info`:

| Line                   | Admin action                               |
| ---------------------- | ------------------------------------------ |
| `User invited`         | Invited a user on the Users page           |
| `Users invited`        | Invited users during the first set-up      |
| `Role changed`         | Made a user admin or member                |
| `User removed`         | Removed a user                             |
| `Deck given away`      | Gave a deck without an owner to a user     |
| `Orphan deck deleted`  | Deleted a deck without an owner            |
| `Mail setting changed` | Turned an email switch on or off           |

The lines name users and decks by id, never by email. `adminId` is the admin who did it.
To keep only the audit lines:

```bash
docker compose logs deckview | grep -A 4 '\[audit\]'
```

DeckView keeps no audit history of its own. Docker keeps the log only as long as the
container and its log settings allow. To keep audit lines longer, send the log to a log tool.

## Secrets in the log

DeckView keeps secrets out of the log: fields named like passwords, tokens and cookies are
replaced by `[redacted]`. A failed request logs the route pattern, not the real address, so
link names and deck tokens stay out. Browser errors replace them with `[hidden]`. Still, the log names users by id and shows your setup. Read a log before you
paste it into a public issue.
