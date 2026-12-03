# Multi-stage build for poente-web.
# Build context = web/ directory:
#   docker build --build-arg VITE_APP_URL=https://poente.example.com --build-arg VITE_API_BASE_URL=https://api.example.com --build-arg VITE_GOOGLE_CLIENT_ID=... -f docker/Dockerfile -t poente-web .

FROM node:24-alpine AS builder

WORKDIR /app
RUN corepack enable

ENV HUSKY=0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

ARG VITE_APP_URL
ARG VITE_API_BASE_URL
ARG VITE_GOOGLE_CLIENT_ID
RUN pnpm build

FROM nginx:alpine AS production

RUN rm /etc/nginx/conf.d/default.conf
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

# 127.0.0.1 instead of localhost: busybox wget resolves localhost to ::1 where nginx does not listen.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
