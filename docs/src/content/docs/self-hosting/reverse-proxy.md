---
title: Reverse proxy
---

Put DeckView behind a reverse proxy for HTTPS. The proxy must:

- serve DeckView at the root of its own domain or subdomain, such as
  `https://deck.example.com`. A sub-path such as `https://example.com/deckview` does not
  work.
- accept request bodies of a little more than 25 MB; 30 MB is safe. The file limit is
  25 MB, fixed in the app, and the upload form adds a little on top.
- pass the `Host` header and add the visitor's IP to `X-Forwarded-For`.
- not buffer the phone remote. It is a long-open stream (server-sent events) under
  `/api/remote/`. DeckView sends `X-Accel-Buffering: no` on it, and the examples below
  need nothing more.

Set `APP_URL` to the public address, with `https://`. Sign-in fails when it does not match.

In each example, DeckView listens on port `3000` of the same host. In Docker, use the
container name instead of `localhost`.

## Caddy

Caddy gets the HTTPS certificate by itself, has no body size limit and sends the remote
stream at once.

```text
deck.example.com {
	reverse_proxy localhost:3000
}
```

## Traefik

Labels on the DeckView service in `docker-compose.yml`. Remove its `ports:` lines: Traefik
reaches it on the Docker network.

```yaml
services:
  deckview:
    labels:
      - traefik.enable=true
      - traefik.http.routers.deckview.rule=Host(`deck.example.com`)
      - traefik.http.routers.deckview.entrypoints=websecure
      - traefik.http.routers.deckview.tls.certresolver=letsencrypt
      - traefik.http.services.deckview.loadbalancer.server.port=3000
```

Traefik v3 stops reading a request after 60 s. A 25 MB upload on a slow line can take
longer, so raise it in the static configuration:

```yaml
entryPoints:
  websecure:
    address: ":443"
    transport:
      respondingTimeouts:
        readTimeout: 300s
```

Traefik has no body size limit, unless you add the `buffering` middleware. Do not add it.

## nginx

nginx accepts only 1 MB by default. `client_max_body_size` raises that to a little more
than 25 MB.

```nginx
server {
    listen 443 ssl;
    server_name deck.example.com;
    ssl_certificate     /etc/ssl/deck.example.com/fullchain.pem;
    ssl_certificate_key /etc/ssl/deck.example.com/privkey.pem;

    client_max_body_size 30m;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_request_buffering off;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## More than one proxy

DeckView reads the last address in `X-Forwarded-For`. That is the visitor only when one
proxy sits in front. With a CDN or a second proxy in front (for example Cloudflare, then
Caddy), DeckView sees the CDN's address. Then many visitors share one address for the
guards that count tries per address, each over one hour:

- more than 20 wrong link names: every public link answers `429` ("Too many tries");
- 10 wrong passwords on one link: that link takes no more passwords;
- 20 email codes sent: no more codes are sent.

See [Limits](../reference/limits.md).
