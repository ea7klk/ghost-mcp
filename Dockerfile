FROM node:22-alpine

ENV NODE_ENV=production

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && npm cache clean --force

COPY --chown=node:node entry.mjs ./

USER node

EXPOSE 8000

ENTRYPOINT ["node", "/app/node_modules/supergateway/dist/index.js"]
