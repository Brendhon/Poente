# Multi-stage build for poente-web.
# Build context = web/ directory:
#   docker build -f docker/Dockerfile -t poente-web .

FROM node:24-alpine AS builder

WORKDIR /app
RUN corepack enable

ENV HUSKY=0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

FROM nginx:alpine AS production

RUN rm /etc/nginx/conf.d/default.conf
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
# Remove development runtime config templates so deployments must mount their own /environment.json.
RUN rm -f /usr/share/nginx/html/environment.json /usr/share/nginx/html/environment.json.example

EXPOSE 80

# 127.0.0.1 instead of localhost: busybox wget resolves localhost to ::1 where nginx does not listen.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
