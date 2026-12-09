# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
# pnpm version comes from "packageManager" in package.json
RUN corepack enable

# --- Install dependencies (cached unless manifests change) ---
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/ui/package.json packages/ui/
COPY backend/package.json backend/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# --- Development: source is bind-mounted by docker-compose ---
FROM deps AS dev
COPY . .
EXPOSE 3000
CMD ["pnpm", "dev"]

# --- Production build ---
FROM deps AS build
COPY . .
RUN pnpm build

# --- Production runtime (standalone output) ---
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
# Clip storage: a named volume is mounted here (docker-compose.yml). Creating the
# folder in the image makes the new volume owned by nextjs, so the app can write to it.
RUN mkdir -p /app/storage/clips && chown -R nextjs:nodejs /app/storage
USER nextjs
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
