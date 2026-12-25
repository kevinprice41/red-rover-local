FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
COPY server.mjs ./
COPY --from=build /app/dist ./dist
EXPOSE 4180
CMD ["node", "server.mjs"]
