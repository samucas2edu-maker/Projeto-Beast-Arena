# Beast Arena — servidor do jogo (Node 22 + SQLite embutido)
#   docker build -t beast-arena .
#   docker run -p 8080:8080 -v beast-dados:/app/data beast-arena
# Em produção, coloque um proxy com HTTPS na frente (Railway, Caddy, nginx, Fly.io, Render...)
# e rode com TRUST_PROXY=1. O banco fica em /app/data: monte um volume ali (faça backup dele).
# Railway (v0.39.1, railway.json): sem a palavra VOLUME aqui (a Railway recusa; o volume é criado
# no painel, em /app/data). O volume chega com dono root: o contêiner começa como root, passa a
# pasta para o usuário node e roda o servidor como node (su-exec), nunca como root.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache su-exec
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .
RUN mkdir -p /app/data && chown -R node:node /app/data
ENV PORT=8080 HOST=0.0.0.0 DB_PATH=/app/data/beast-arena.db
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s CMD wget -qO- "http://127.0.0.1:${PORT:-8080}/api/health" > /dev/null || exit 1
CMD ["sh", "-c", "if [ \"$(id -u)\" = 0 ]; then mkdir -p \"$(dirname \"$DB_PATH\")\" && chown -R node:node \"$(dirname \"$DB_PATH\")\" && exec su-exec node node server/index.js; else exec node server/index.js; fi"]
