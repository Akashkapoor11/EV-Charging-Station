# Build the React application as an independent workspace.
FROM node:22-alpine AS build
WORKDIR /app

COPY frontend/package.json ./package.json
RUN npm install --no-audit --no-fund

COPY frontend/ ./
RUN npm run build

FROM nginx:1.29-alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
