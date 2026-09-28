# Beast Arena — servidor do jogo (Node 22 + SQLite embutido)
#   docker build -t beast-arena .
#   docker run -p 8080:8080 -v beast-dados:/app/data beast-arena
# Em produção, coloque um proxy com HTTPS na frente (Caddy, nginx, Fly.io, Render...)
# e rode com TRUST_PROXY=1. O banco fica no volume /app/data (faça backup dele).
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
ENV PORT=8080 HOST=0.0.0.0 DB_PATH=/app/data/beast-arena.db
EXPOSE 8080
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s CMD wget -qO- http://127.0.0.1:8080/api/health > /dev/null || exit 1
CMD ["node", "server/index.js"]
