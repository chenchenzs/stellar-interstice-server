# ==============================
# Build stage
# ==============================
FROM node:22-alpine AS build

WORKDIR /app

RUN corepack enable \
    && corepack prepare pnpm@12.21.0 --activate

COPY package.json pnpm-lock.yaml ./

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm run build \
    && test -f dist/main.js


# ==============================
# Production stage
# ==============================
FROM node:22-alpine AS runtime

ENV NODE_ENV=production

WORKDIR /app

RUN corepack enable \
    && corepack prepare pnpm@12.21.0 --activate

COPY package.json pnpm-lock.yaml ./

RUN pnpm install --prod --frozen-lockfile \
    && pnpm store prune

COPY --from=build --chown=node:node /app/dist ./dist

USER node

EXPOSE 3033

CMD ["node", "dist/main.js"]