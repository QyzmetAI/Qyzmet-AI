# syntax=docker/dockerfile:1.6
FROM node:20-alpine AS base

ENV NODE_ENV=production
ENV PNPM_HOME=/usr/local/pnpm
ENV PATH=${PNPM_HOME}:${PATH}

RUN apk add --no-cache libc6-compat python3 make g++ git openssl \
    && corepack enable pnpm

WORKDIR /opt/app

COPY api/ ./

RUN if [ -f pnpm-lock.yaml ]; then pnpm install --prod --frozen-lockfile; \
    elif [ -f package-lock.json ]; then npm ci --omit=dev; \
    else npm install --omit=dev || true; fi

RUN if node -e "process.exit(require('./package.json').scripts?.build ? 0 : 1)"; then npm run build; else echo 'build СЃРєСЂРёРїС‚ РѕС‚СЃСѓС‚СЃС‚РІСѓРµС‚'; fi \
    && mkdir -p dist

FROM node:20-alpine AS runtime

ENV NODE_ENV=production
ENV PNPM_HOME=/usr/local/pnpm
ENV PATH=${PNPM_HOME}:${PATH}

RUN addgroup -S nodejs && adduser -S node -G nodejs

WORKDIR /opt/app

COPY --from=base /opt/app/package.json ./package.json
COPY --from=base /opt/app/node_modules ./node_modules
COPY --from=base /opt/app/dist ./dist

USER node

EXPOSE 3000

CMD ["node","dist/main.js"]
