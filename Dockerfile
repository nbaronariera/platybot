FROM node:22-slim AS build
WORKDIR /app
# Herramientas para compilar better-sqlite3 si no hay prebuild disponible.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# La BD se persiste en un volumen montado en /app/data (ver docker-compose).
CMD ["node", "dist/index.js"]
