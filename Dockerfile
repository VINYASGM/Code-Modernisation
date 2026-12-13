# syntax=docker/dockerfile:1

# ---- Stage 1: build the Vite frontend ----
FROM node:22-bookworm-slim AS web-build
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# ---- Stage 2: build the Node API server bundle ----
FROM node:22-bookworm-slim AS server-build
WORKDIR /build/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

# ---- Stage 3: minimal runtime serving API + static SPA ----
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=server-build /build/server/dist ./dist
# server/app.ts resolves the SPA bundle at <cwd>/web/dist
COPY --from=web-build /build/web/dist ./web/dist

ENV PORT=3001
ENV SERVE_STATIC_DIST=true
ENV VERIFLOW_DATA_DIR=/data
RUN mkdir -p /data

EXPOSE 3001
CMD ["node", "dist/server.js"]
