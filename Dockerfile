FROM node:24-bookworm-slim AS ui
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client/index.html client/vite.config.js ./
COPY client/src ./src
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/src ./src
COPY --from=ui /client/dist ./public
USER node
EXPOSE 3001
CMD ["node", "src/start.js"]
