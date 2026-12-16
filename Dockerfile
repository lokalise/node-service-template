# syntax=docker/dockerfile:1

# ---- Base Node ----
FROM node:26.13.0-trixie-slim AS base

RUN set -ex && \
    apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates dumb-init && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# /pnpm hosts the pnpm store via a BuildKit cache mount in the deps stages
# below; create it as node-owned so non-root installs can write to it.
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN mkdir -p /pnpm/store /home/node/app && \
    chown -R node:node /pnpm /home/node && \
    chmod -R 770 /home/node

WORKDIR /home/node/app

# ---- Manifests ----
FROM base AS manifests

# Workspace manifests must all be present so pnpm can resolve `workspace:*` deps.
COPY --chown=node:node ./package.json ./pnpm-lock.yaml ./pnpm-workspace.yaml ./
COPY --chown=node:node ./packages/api-contracts/package.json ./packages/api-contracts/package.json

# pnpm is installed directly from npm rather than via corepack (which is no
# longer bundled with Node 26), pinned to package.json#devEngines.packageManager.
# Installed from / because npm refuses to run next to a package.json whose
# devEngines.packageManager names pnpm.
RUN cd / && \
    npm install -g --no-fund --no-audit pnpm@$(node -p "require('/home/node/app/package.json').devEngines.packageManager.version") && \
    npm cache clean --force

USER node

# ---- Production dependencies ----
FROM manifests AS production-deps

RUN --mount=type=cache,id=pnpm,target=/pnpm/store,uid=1000,gid=1000 \
    pnpm install --frozen-lockfile --ignore-scripts --prod

# ---- Build ----
FROM manifests AS build

# Full install including devDependencies needed to build the service.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store,uid=1000,gid=1000 \
    pnpm install --frozen-lockfile --ignore-scripts

COPY --chown=node:node . .
RUN pnpm run build

# ---- Release ----
FROM base AS release

# Stable runtime config first.
ENV NODE_ENV=production
ENV APP_PORT=3000

# Production node_modules (with pnpm symlinks into workspace packages)
COPY --chown=node:node --from=production-deps /home/node/app/node_modules ./node_modules
# Workspace packages referenced via symlinks from node_modules
COPY --chown=node:node --from=build /home/node/app/packages ./packages
COPY --chown=node:node --from=build /home/node/app/src/db/migrations ./src/db/migrations
COPY --chown=node:node --from=build /home/node/app/dist ./

USER node

# EXPOSE is resolved at build time, so it documents the default APP_PORT (3000).
# Override APP_PORT at runtime with `-e APP_PORT=...` and publish with `-p <host>:<app_port>`.
EXPOSE 3000

# Uses /live (shallow liveness) instead of /health (readiness) so the container
# is not killed when external dependencies (Postgres, Redis) are temporarily down.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD node -e "fetch(\`http://localhost:${process.env.APP_PORT || 3000}/live\`).then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))"

# Volatile build metadata last: a new commit only invalidates this thin
# trailing layer, leaving the heavy COPY layers above cache-eligible.
ARG GIT_COMMIT_SHA=""
ARG APP_VERSION=""
ENV GIT_COMMIT_SHA=${GIT_COMMIT_SHA}
ENV APP_VERSION=${APP_VERSION}
LABEL org.opencontainers.image.revision=${GIT_COMMIT_SHA} \
      org.opencontainers.image.version=${APP_VERSION} \
      org.opencontainers.image.source="https://github.com/lokalise/node-service-template"

CMD ["dumb-init", "node", "--import=@opentelemetry/instrumentation/hook.mjs", "server.js"]
