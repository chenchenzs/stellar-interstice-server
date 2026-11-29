
# syntax=docker/dockerfile:1.7

# 公共基础阶段：只安装一次 pnpm
FROM node:22-alpine AS base

WORKDIR /app

RUN corepack enable \
    && corepack prepare pnpm@12.21.0 --activate \
    && pnpm config set registry https://registry.npmmirror.com

# NestJS 构建阶段
FROM base AS build

COPY package.json pnpm-lock.yaml ./

# BuildKit 持久化 pnpm 依赖缓存
RUN --mount=type=cache,id=stellar-server-pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .

RUN pnpm run build \
    && test -f dist/main.js

# 生产运行阶段
FROM base AS runtime

ENV NODE_ENV=production

COPY package.json pnpm-lock.yaml ./

# 与构建阶段共享 pnpm 缓存
RUN --mount=type=cache,id=stellar-server-pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --prod --frozen-lockfile

COPY --from=build --chown=node:node /app/dist ./dist

USER node

EXPOSE 3033

CMD ["node", "dist/main.js"]
