FROM node:22-trixie-slim AS frontend
WORKDIR /build
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:22-trixie-slim
WORKDIR /app/server
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates ffmpeg python3-venv \
    && rm -rf /var/lib/apt/lists/*
COPY server/requirements.txt ./
RUN python3 -m venv .venv && .venv/bin/pip install --no-cache-dir -r requirements.txt
COPY server/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server/ ./
COPY --from=frontend /build/dist /app/client/dist
ENV NODE_ENV=production SPOTIFREE_CONTAINER=1 SPOTIFREE_DATA_DIR=/data MEDIA_DIR=/data/media
RUN mkdir -p /data/media && chown -R node:node /data
USER node
EXPOSE 5020 3000
CMD ["sh","-c","touch /data/.env && node db/seed.js && exec node --env-file=/data/.env server.js"]
