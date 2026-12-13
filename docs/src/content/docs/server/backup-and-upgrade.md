---
title: Back up and upgrade
sidebar:
  order: 2
---

DeckView has no backup button. All its data is in one place: the Docker volume
`deckview-data`, mounted at `/data`. This page shows how to back it up, restore it and
upgrade the app.

The commands use the [`compose.yml`](https://github.com/DiegoHeer/deckview/blob/main/deploy/basic/compose.yml)
setup from `deploy/`: a service named `deckview` with the volume `deckview-data` at `/data`.
Run them in the folder that holds `compose.yml`. An older install with a host folder
(`./data`) has its own commands: see [Using a host folder](#using-a-host-folder-data).

The backup steps start a throwaway `alpine` container that sees the volume, so you do not
need to know where Docker keeps it.

## What to back up

- The volume `deckview-data`:
  - `app.db`, `app.db-wal` and `app.db-shm`: the SQLite database. It holds users, decks,
    versions, links, comments and settings. Keep these three files together.
  - `decks/`: the uploaded files, one folder per deck and version.
  - `auth-secret`: the sign-in secret DeckView made at its first start. With it in the
    backup, everyone stays signed in after a restore.
  - `tmp/` holds half-done uploads. You can skip it: DeckView empties it at every start.
- The `compose.yml` and `.env` files, or wherever you keep your settings. If you set
  `AUTH_SECRET` yourself, keep it with the backup. With a new secret, no data is lost, but
  everyone must sign in again.

Do not copy `app.db` alone while DeckView runs. The database writes new data to
`app.db-wal` first, so `app.db` alone can be old or broken. Use one of the two ways below.

## Back up: stop, copy, start

This is the simplest way. DeckView is down for a few seconds.

```bash
docker compose stop deckview
docker run --rm -v deckview-data:/data:ro -v "$PWD":/backup alpine:3.22 \
  tar -czf /backup/deckview-$(date +%F).tar.gz -C /data .
docker compose start deckview
```

## Back up while it runs

First, make a copy of the database inside the volume. SQLite makes it safely while
DeckView runs:

```bash
docker compose exec deckview node -e "require('better-sqlite3')('/data/app.db',{readonly:true}).backup('/data/backup.db').then(()=>console.log('done'))"
```

Then pack that copy and the deck files, without the live database files, and remove the
copy from the volume:

```bash
docker run --rm -v deckview-data:/data:ro -v "$PWD":/backup alpine:3.22 \
  tar -czf /backup/deckview-$(date +%F).tar.gz -C /data \
  --exclude=./app.db --exclude='./app.db-*' --exclude=./tmp .
docker compose exec deckview rm /data/backup.db
```

Do the database copy first. A deck uploaded between the two steps is then only an extra
folder in the backup. A deck deleted between the two steps is different: the database copy
still lists it, but its files are gone. For a backup that always matches, use
[stop, copy, start](#back-up-stop-copy-start).

## Restore

A restore replaces everything in the volume. If you may need the current data, back it up
first.

1. Stop DeckView: `docker compose stop deckview`.
2. Empty the volume, unpack the backup, use the database copy if there is one, and give the
   files to uid 1000 (the user the app runs as):

   ```bash
   docker run --rm -v deckview-data:/data -v "$PWD":/backup alpine:3.22 sh -c '
     rm -rf /data/* &&
     tar -xzf /backup/deckview-2026-12-01.tar.gz -C /data &&
     if [ -f /data/backup.db ]; then
       mv /data/backup.db /data/app.db && rm -f /data/app.db-wal /data/app.db-shm
     fi &&
     chown -R 1000:1000 /data'
   ```

3. Start DeckView (with the same `AUTH_SECRET`, if you set one):
   `docker compose start deckview`.

## Using a host folder (`./data`)

An older install from the root
[`docker-compose.yml`](https://github.com/DiegoHeer/deckview/blob/main/docker-compose.yml)
keeps its data in `./data`, a host folder owned by uid 1000. It keeps working as it is. Run
these commands in the folder that holds `docker-compose.yml`.

Stop, copy, start:

```bash
docker compose stop deckview
sudo tar -czf deckview-$(date +%F).tar.gz data
docker compose start deckview
```

While it runs: make the database copy as above, then:

```bash
sudo tar -czf deckview-$(date +%F).tar.gz \
  --exclude=data/app.db --exclude='data/app.db-*' --exclude=data/tmp data
sudo rm data/backup.db
```

Restore:

1. Stop DeckView: `docker compose stop deckview`.
2. Move the old data folder away: `sudo mv data data.old`.
3. Unpack the backup: `sudo tar -xzf deckview-2026-12-01.tar.gz`. This makes a new `data`
   folder.
4. If you backed up while it ran, rename the copy: `sudo mv data/backup.db data/app.db`.
5. Give the folder to uid 1000: `sudo chown -R 1000:1000 data`.
6. Start DeckView (with the same `AUTH_SECRET`, if you set one): `docker compose start deckview`.

When everything works, delete `data.old`.

## Upgrade

DeckView updates its database by itself. At every start it runs the database migrations
(the steps that change the database to fit the new version) before it serves pages.

1. Read the [release notes](https://github.com/DiegoHeer/deckview/releases) for every
   version between yours and the new one. A new major version (for example `2.0.0`) can
   need a change from you.
2. Make a backup (see above).
3. Get the new image and start it:

   ```bash
   docker compose pull
   docker compose up -d
   ```

4. Check that it runs: `docker compose ps` shows `healthy` after about 30 seconds. If not,
   read the logs: `docker compose logs deckview`.

The image tag in your compose file sets which versions you get. The example uses `:1`:
new features and fixes, but no breaking changes. See the tags in the
[Quickstart](../getting-started/quickstart.md).

### Go back to an older version

Do not start an older image on data that a newer version already used. The newer version
may have changed the database, and the older one does not know those changes. To go back,
put the older tag in your compose file and restore the backup you made before the
upgrade.
