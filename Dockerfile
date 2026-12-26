FROM node:22.24.0-slim AS base
WORKDIR /app
ENV NODE_ENV=production NODE_NO_WARNINGS=1

FROM base AS gates
COPY . .
CMD ["node", "scripts/gates.mjs"]

FROM base AS app
RUN mkdir -p /dados && chown node:node /dados
COPY package.json ./
COPY src ./src
USER node
EXPOSE 4100
CMD ["node", "src/servidor.mjs"]
