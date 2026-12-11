# Build the API independently from the browser workspace.
FROM node:25-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app

COPY backend/package.json ./package.json
RUN npm install --no-audit --no-fund

COPY backend/ ./
RUN npx prisma generate --schema prisma/schema.prisma
RUN npm run build
# Keep only runtime dependencies in the final image. Prisma CLI stays in dependencies
# because the container applies versioned migrations before starting NestJS.
RUN npm prune --omit=dev --no-audit --no-fund

FROM node:25-alpine AS runtime
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma

USER node
EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy --schema prisma/schema.prisma && node dist/main.js"]
