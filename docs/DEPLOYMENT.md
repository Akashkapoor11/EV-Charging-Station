# Local and container deployment

This case-study repository supports a local development mode and a production-style Docker Compose example. The Compose example is a deployment baseline, not a hosted service or an independent security certification.

## Local development

The default local workflow is documented in the root `README.md`:

1. Copy `.env.example` to `backend/.env` and replace both JWT secrets with distinct random values of at least 32 characters.
2. Start local PostgreSQL 16 and Redis 7 using `docker compose up -d` from the repository root.
3. Install workspace dependencies with `npm install`.
4. Run `npm run db:validate`, `npm run db:generate`, `npm run db:deploy` and `npm run db:seed`.
5. Start both workspaces with `npm run dev`.

The Vite server exposes the UI at `http://localhost:5173`; it proxies `/api` and `/socket.io` to the NestJS API at `http://localhost:4000`.

## Production-style Compose example

The production stack is in `infra/docker-compose.production.yml`. It uses independent frontend and backend Dockerfiles, PostgreSQL, Redis, an Nginx frontend and a NestJS API container. The API container runs as the non-root `node` user and applies checked-in Prisma migrations before starting the API.

PowerShell from the repository root:

```powershell
Copy-Item infra/.env.production.example .env.production
# Edit .env.production: use unique long secrets and replace CLIENT_URL with the public HTTPS origin.
docker compose --env-file .env.production -f infra/docker-compose.production.yml up --build -d
```

Linux/macOS:

```bash
cp infra/.env.production.example .env.production
# Edit .env.production before starting services.
docker compose --env-file .env.production -f infra/docker-compose.production.yml up --build -d
```

Important deployment requirements:

- Set a unique, randomly generated `POSTGRES_PASSWORD`.
- Set different, randomly generated `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values; never reuse the example strings.
- Set `CLIENT_URL` to the real HTTPS origin used by browsers.
- Keep `COOKIE_SECURE=true` when the application is accessed over HTTPS.
- The bundled Nginx configuration terminates plain HTTP only. Put a TLS-enabled reverse proxy/load balancer in front of it and restrict direct access to the HTTP port. For a private localhost-only smoke test over plain HTTP, set `COOKIE_SECURE=false` temporarily and do not expose that configuration publicly.
- Review firewall rules, database backups, log retention, monitoring, patching and secret rotation before any real deployment.
- The Compose stack does not configure a real charger protocol, a payment provider, email/SMS, external object storage, high availability or production backups.

## Health and API discovery

- UI: the host port configured by `APP_PORT` (default `8080`).
- API health: `https://your-host/api/v1/health` through the external TLS proxy.
- Swagger: `https://your-host/docs` through the external TLS proxy. Restrict public Swagger access in a real deployment if the API surface should not be exposed.

The backend container's health check uses `/api/v1/health`. PostgreSQL and Redis have container health checks; the API waits for both dependencies to become healthy.

## Database backup and restore example

Use the actual Compose project/container names and a secure backup destination. Do not place production backups inside the source repository.

```bash
docker compose -f infra/docker-compose.production.yml exec -T postgres \
  pg_dump -U greenhub -d greenhub -Fc > greenhub-backup.dump

# Restore into a prepared, empty target database only after reviewing the target:
cat greenhub-backup.dump | docker compose -f infra/docker-compose.production.yml exec -T postgres \
  pg_restore -U greenhub -d greenhub --clean --if-exists
```

For a case-study demo, use the local disposable database and synthetic seed data. Do not restore or seed over a shared or production database.
