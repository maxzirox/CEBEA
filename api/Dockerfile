FROM node:22-alpine

WORKDIR /app/api

COPY api/package.json api/package-lock.json ./
RUN npm ci --omit=dev

COPY --chown=node:node api/ ./
COPY --chown=node:node index.html /app/index.html
COPY --chown=node:node assets/ /app/assets/
COPY --chown=node:node robots.txt sitemap.xml /app/

ENV NODE_ENV=production
USER node

EXPOSE 3000
CMD ["node", "server.js"]
