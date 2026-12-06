FROM node:22-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json bun.lock* package-lock.json* ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/var/lib/viroklipz/data
ENV UPLOADS_DIR=/var/lib/viroklipz/uploads

RUN mkdir -p /var/lib/viroklipz/data /var/lib/viroklipz/uploads

VOLUME ["/var/lib/viroklipz/data", "/var/lib/viroklipz/uploads"]

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1

CMD ["npm", "start"]
