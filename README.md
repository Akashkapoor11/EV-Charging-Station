# Green Mobility Charge Hub

**TCS Xplore League Semifinals · React + Node case study**  
**Assigned BRD:** `EV_Charging_Network_React_BRD5.pdf`  
**Product:** EV Charging Network & Slot Booking Management Platform  
**Repository release:** `1.3.0`

Green Mobility Charge Hub is a modular full-stack implementation of the assigned EV charging-network BRD. It supports EV-owner journeys, charging-station operations, conflict-safe booking, charging sessions and billing, maintenance, real-time network updates, reports, audit review and the Section 12 QA deliverables.

> [!IMPORTANT]
> The supplied TCS materials provide the BRD and candidate allocations, not a production station/customer dataset, charger telemetry feed or payment credentials. Seeded stations, users, vehicles, bookings, tariffs and tickets are fictional demo records. Charging meter readings are simulated, payment is mock-only, and map coordinates are illustrative. Do not present these records as real TCS operational data.

## Product capabilities

### EV charging platform

- Five roles: Network Administrator, EV Owner, Station Operator, Maintenance Technician and Operations Manager.
- EV-owner registration, secure sign-in, refresh-token rotation, logout and vehicle profiles.
- Station discovery by city, connector type and availability, with an interactive map.
- Station/charger administration, charger status history and availability filtering.
- Booking, cancellation and rescheduling with connector, station-hours, effective-tariff and two-upcoming-bookings checks.
- Double-booking prevention in the service layer and PostgreSQL GiST exclusion constraint, backed by charger-row locking and serializable transactions.
- 15-minute no-show handling with BullMQ delayed jobs plus database reconciliation.
- Booking-reference and constrained walk-in session start, including a safe reservation-state reconciliation when delayed activation is late.
- Charging-session completion, station-local peak/off-peak tariff snapshot, 10-minute idle grace period, invoice generation and mock payment.
- Fault reporting, technician assignment, controlled ticket transitions and safe charger reactivation.
- Socket.io charger/session events and client-side TanStack Query invalidation.
- Network status, utilization by time of day, revenue, fault/downtime and booking reports.
- Persistent in-app notifications for booking, no-show, charging/payment and maintenance lifecycle events.
- Role-restricted activity-audit explorer for administrators and operations managers.

### Section 12 QA Workbench

The assigned BRD's Section 12 Expected Deliverables describes a test-generation application rather than EV charging functionality. The main product remains the EV platform; a separate QA Workbench is included to address that literal section without replacing the assigned product. It provides:

- User-story, acceptance-criteria, business-rule and constraint input.
- Deterministic heuristic analysis for missing, vague, non-testable and potentially contradictory requirements.
- Positive, negative, boundary, validation, authorization, data-integrity, exception and alternate-flow scenarios.
- Synthetic valid, invalid, boundary, null/blank and special-character test data.
- Execution reports with pass/fail/blocked counts, error notes, and optional screenshot plus Playwright trace/report evidence URLs.
- JSON artifact export and source-code ZIP download.

The gap analysis is rule-based, not an LLM judgement. Findings require human review and do not make authorization or business decisions.

## Frontend experience and design system

The UI uses a high-contrast forest-green operations shell, an airy neutral workspace canvas, electric-lime action emphasis, role-aware dashboards, spacious KPI cards, compact data-dense operation tables, and a map-led station directory. The responsive shell collapses navigation on smaller screens; each role sees only its permitted work areas. The design system, component conventions, responsive behavior, accessibility notes and external inspiration references are documented in [`docs/UI_DESIGN_SYSTEM.md`](docs/UI_DESIGN_SYSTEM.md). A visual layout reference is available at [`docs/ui-previews/dashboard-desktop.png`](docs/ui-previews/dashboard-desktop.png); its numbers are illustrative and are not live demo data.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router |
| UI / visualization | Material UI, MUI Data Grid, Recharts, Leaflet / React Leaflet |
| Client state / data | Redux Toolkit, TanStack Query |
| Forms / validation | React Hook Form, Zod |
| Backend | Node.js 22 LTS, NestJS 11, TypeScript, REST, Swagger/OpenAPI |
| Auth / security | JWT access token, rotating HttpOnly refresh cookie, bcryptjs, RBAC, Helmet, DTO validation, API throttling |
| Persistence | PostgreSQL 16+, Prisma 6 |
| Background jobs | Redis 7+, BullMQ and PostgreSQL reconciliation |
| Real time | Socket.io gateway and client |
| Tests | Jest, ts-jest, Vitest, React Testing Library, Playwright |
| Local development | Docker Compose, npm workspaces |
| CI | GitHub Actions; Dependabot configuration |

## Professional repository structure

```text
Green_Mobility_Charge_Hub/
├── frontend/                         # React + TypeScript application
│   ├── e2e/                          # Playwright browser smoke tests
│   ├── public/                       # Static assets and source export download
│   ├── src/
│   │   ├── app/                      # API client, Redux store, shared hooks
│   │   ├── components/               # Reusable UI components
│   │   ├── features/                 # Feature-specific state and UI
│   │   ├── layout/                   # Application shell and navigation
│   │   ├── pages/                    # Route-level screens
│   │   ├── theme/                    # Design-system theme
│   │   └── types/                    # Frontend domain types
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── backend/                          # NestJS API and database layer
│   ├── prisma/
│   │   ├── migrations/               # Versioned PostgreSQL migrations
│   │   ├── schema.prisma             # Relational schema and constraints
│   │   └── seed.ts                   # Synthetic local demo data
│   ├── src/
│   │   ├── auth/                     # Login, registration and refresh tokens
│   │   ├── bookings/                 # Reservation business rules
│   │   ├── common/                   # Guards, decorators and shared utilities
│   │   ├── events/                   # Authenticated Socket.io gateway
│   │   ├── jobs/                     # BullMQ jobs and reconciliation
│   │   ├── maintenance/              # Fault and repair workflow
│   │   ├── notifications/            # User-scoped notification center
│   │   ├── prisma/                   # Prisma service/module
│   │   ├── qa/                       # Section 12 quality workbench
│   │   ├── reports/                  # Network and operations metrics
│   │   ├── sessions/                 # Charging sessions, billing and invoices
│   │   ├── stations/                 # Station and charger management
│   │   ├── tariffs/                  # Effective-dated tariff configuration
│   │   ├── users/                    # User administration
│   │   └── vehicles/                 # EV profiles
│   ├── Dockerfile
│   └── package.json
├── docs/                             # Architecture, BRD traceability and test guides
├── infra/                            # Production Compose and deployment examples
├── scripts/                          # Source checks and export tooling
├── .github/workflows/ci.yml           # CI pipeline
├── docker-compose.yml                 # Local PostgreSQL + Redis
├── package.json                       # npm workspace root and task runner
├── CONTRIBUTING.md
├── SECURITY.md
└── README.md
```

The frontend and backend are intentionally separate top-level workspaces. Keep browser code in `frontend/` and server/database code in `backend/`.

## Prerequisites

- Node.js 22 LTS and npm 10+.
- Docker Desktop with Docker Compose, or local PostgreSQL 16+ and Redis 7+.
- Git and a modern Chrome, Edge or Firefox browser.
- VS Code, Postman and pgAdmin are recommended development tools; Postman/pgAdmin are optional.

## Run locally (Windows PowerShell)

1. Extract the project and open the repository root in VS Code.
2. Create the backend environment file:

   ```powershell
   Copy-Item .env.example backend/.env
   ```

3. Replace `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` with different random values of at least 32 characters. Generate values with Node:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   Run it twice. Never commit `.env` or share real secrets.

4. Start local PostgreSQL and Redis:

   ```powershell
   docker compose up -d
   ```

5. Install root/workspace dependencies:

   ```powershell
   npm install
   ```

6. Generate Prisma Client and apply the checked-in migrations:

   ```powershell
   npm run db:generate
   npm run db:deploy
   ```

7. Seed fictional demo records:

   ```powershell
   npm run db:seed
   ```

   The seed command is destructive to GreenHub tables in the configured database. Use only a disposable local/demo database.

8. Run backend and frontend together:

   ```powershell
   npm run dev
   ```

9. Open the application and supporting endpoints:

   - Frontend: <http://localhost:5173>
   - API health: <http://localhost:4000/api/v1/health>
   - Swagger UI: <http://localhost:4000/docs>

The Vite development server proxies `/api` and `/socket.io` to the NestJS API. This keeps frontend API calls same-origin in development and supports the same-origin Nginx setup used in the production Compose example. The production Compose example assumes TLS is terminated by an external HTTPS reverse proxy; keep `COOKIE_SECURE=true` behind HTTPS. For an isolated local-only Compose smoke test over plain HTTP, set `COOKIE_SECURE=false` and never expose that configuration publicly.

### Linux / macOS

Use `cp .env.example backend/.env` instead of the PowerShell copy command. Other commands are the same.

## Demo accounts

All seeded demo accounts use the local-only password **`Demo@12345`**.

| Role | Email |
|---|---|
| Network Administrator | `admin@greenhub.demo` |
| EV Owner (two upcoming bookings) | `owner@greenhub.demo` |
| EV Owner (quick session-start demo booking) | `owner2@greenhub.demo` |
| Station Operator | `operator@greenhub.demo` |
| Maintenance Technician | `technician@greenhub.demo` |
| Operations Manager | `manager@greenhub.demo` |

The seed script prints booking references. The quick demo booking begins approximately one minute after seeding; use the printed reference promptly or create a fresh future booking from an EV-owner account.

## Useful commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run API and frontend together |
| `npm run dev:backend` | Run NestJS only |
| `npm run dev:frontend` | Run Vite only |
| `npm run build` | Production build for both workspaces |
| `npm run lint` | TypeScript checks (`tsc --noEmit`) in both workspaces |
| `npm test` | Backend Jest and frontend Vitest suites |
| `npm run test:e2e` | Playwright smoke tests; app/API/seeded DB must be running |
| `npm run db:validate` | Validate the Prisma schema |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:deploy` | Apply committed migrations |
| `npm run db:seed` | Recreate synthetic demo records |
| `npm run db:studio` | Open Prisma Studio |
| `npm run verify:source` | Check BRD/source invariants, syntax, local imports, dependencies and business-logic cases |
| `npm run export:source` | Rebuild the Section 12 downloadable source ZIP |
| `npm run format` | Apply the shared Prettier style to source and documentation |
| `npm run format:check` | Verify shared formatting after dependencies are installed |
| `npm run check` | Run source verification, type checks, tests and builds |

## Production-style container deployment

This is an optional deployment path, not a requirement stated in the semifinal email. Copy the production template, replace every secret, then build all services:

```powershell
Copy-Item infra/.env.production.example .env
docker compose --env-file .env -f infra/docker-compose.production.yml up --build -d
```

The application will be available at `http://localhost:8080`; Swagger is proxied at `/docs`. Use TLS, a managed secret store, database backups and a hardened host before exposing a real deployment to the internet. The sample compose file is a demonstration baseline, not an audited production infrastructure standard.

## Assumptions and limitations

Read [`docs/ASSUMPTIONS_AND_LIMITATIONS.md`](docs/ASSUMPTIONS_AND_LIMITATIONS.md) before demonstrating the system.

- The BRD does not supply exact tariff rates, peak-hour windows, slot length, refund policy or operational datasets. Demo values are configurable assumptions.
- Peak/off-peak energy is prorated uniformly over session duration because interval meter samples were not supplied.
- The payment workflow is mock-only; no card/bank details or payment gateway are used.
- Charger start/stop and kWh readings are software-simulated; no OCPP hardware/telemetry service is connected.
- Map coordinates and demo station records are synthetic/illustrative.
- QA gap analysis uses deterministic heuristics and requires human review.
- A local demonstration is not a production security/compliance certification.

## Deployment

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the local Docker workflow, production-style Compose example, HTTPS/cookie requirements, health checks and database backup notes. The provided Compose stack is a deployment baseline and does not include real charger hardware or payment provider integrations.

## Code comprehension and presentation integrity

Read `docs/DEVELOPER_CODE_MAP.md`, `docs/REPOSITORY_FILE_MAP.md`, `docs/BRD_TRACEABILITY.md`, `docs/TEST_PLAN.md` and `docs/DEMO_SCRIPT.md`. The repository file map lists each source/test/tooling file with its current line count and responsibility. Before presenting, run the final code on your own PC, execute the tests, inspect the critical booking/billing/maintenance services and rehearse the flows. Be explicit about simulated integrations and unverified checks. Do not claim to have run a capability that you have not personally tested.
