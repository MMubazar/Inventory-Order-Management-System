# syntax=docker/dockerfile:1

##############################
# 1. Install dependencies
##############################
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

##############################
# 2. Build (standalone output)
##############################
FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

##############################
# 3. Runtime
##############################
FROM node:20-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache dumb-init curl

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1

# `output: standalone` would trim this further; the full build keeps the
# Dockerfile working whether or not that option is enabled.
COPY --from=build /app/public ./public
COPY --from=build /app/.next ./.next
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.mjs ./next.config.mjs

RUN chown -R node:node /app
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/login" || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["npm", "run", "start"]
