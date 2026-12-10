FROM node:24-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM node:24-slim AS office2pdf
ARG TARGETARCH
ARG OFFICE2PDF_VERSION=v0.11.1
ARG OFFICE2PDF_SHA256_AMD64=a99b9531af337dd6c8ca4f543056c4aab9076cd4ce2356cbc2478438e6519dd8
ARG OFFICE2PDF_SHA256_ARM64=3651f775fa76da9bd50b3fb9a32928c7a25983ca9345466b9daf068c81c55061
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN case "$TARGETARCH" in \
      amd64) target=x86_64-unknown-linux-musl sha=$OFFICE2PDF_SHA256_AMD64 ;; \
      arm64) target=aarch64-unknown-linux-gnu sha=$OFFICE2PDF_SHA256_ARM64 ;; \
      *) echo "office2pdf: no build for ${TARGETARCH:-an unknown arch}" >&2; exit 1 ;; \
    esac \
 && name=office2pdf-${OFFICE2PDF_VERSION}-${target} \
 && curl -fsSL --connect-timeout 20 --max-time 300 --retry 3 -o /tmp/o2p.tar.gz https://github.com/developer0hye/office2pdf/releases/download/${OFFICE2PDF_VERSION}/${name}.tar.gz \
 && echo "${sha}  /tmp/o2p.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/o2p.tar.gz -C /tmp \
 && install -m 0755 /tmp/${name}/office2pdf /office2pdf

FROM node:24-slim AS runtime
LABEL org.opencontainers.image.source="https://github.com/DiegoHeer/deckview"
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
RUN apt-get update \
 && apt-get install -y --no-install-recommends fonts-crosextra-carlito fonts-crosextra-caladea \
 && rm -rf /var/lib/apt/lists/*
COPY --from=office2pdf /office2pdf /usr/local/bin/office2pdf
COPY --from=build --chown=node:node /app/.next/standalone ./
# The deck route reads SnapDOM by path (capture.js); the standalone trace leaves it out.
COPY --from=build --chown=node:node /app/node_modules/@zumer/snapdom/dist/snapdom.js ./node_modules/@zumer/snapdom/dist/snapdom.js
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/drizzle ./drizzle
# The launcher starts server.js, and the mail worker when SMTP is set (src/mailer/).
COPY --from=build --chown=node:node /app/dist/mailer.js /app/dist/launcher.js ./
# The standalone trace hides better-sqlite3 in .pnpm/; mailer.js needs it by name.
RUN ln -s /app/node_modules/.pnpm/better-sqlite3@*/node_modules/better-sqlite3 /app/node_modules/better-sqlite3 \
 && test -f /app/node_modules/better-sqlite3/package.json
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000
CMD ["node", "launcher.js"]
