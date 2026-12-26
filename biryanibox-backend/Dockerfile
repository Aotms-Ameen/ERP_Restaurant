# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim

WORKDIR /app

# OpenSSL + CA certificates are required by Prisma's query engine and outbound HTTPS.
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=5000
# Number of Node.js backend workers started by cluster.js
ENV WEB_CONCURRENCY=4

# Install dependencies in their own layer so source edits do not bust the cache.
# The schema is copied first because the postinstall hook runs `prisma generate`.
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev --no-audit --no-fund

# Copy application source (secrets are excluded via .dockerignore).
COPY . .

# Ensure the generated Prisma client matches the copied schema.
RUN npx prisma generate

# `uploads/` is used by multer in routes/ingredients.js; keep it writable by the
# non-root runtime user. Mount a Coolify persistent volume here if uploads must
# survive redeploys.
RUN mkdir -p uploads && chown -R node:node /app

USER node

EXPOSE 5000

# Lightweight liveness check against the root route (no DB dependency).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 5000) + '/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Migrations are not run automatically (same as the current Render setup).
# Set `npx prisma migrate deploy` as Coolify's pre-deployment command when needed.
# cluster.js starts 4 backend workers (WEB_CONCURRENCY) behind port 5000.
CMD ["node", "cluster.js"]
