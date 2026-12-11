# Build and validation status

**Audit revision:** 30 November 2026 · Repository audit pass 1.3.0  
**Repository:** Green Mobility Charge Hub 1.3.0  
**Assigned specification:** `docs/reference/EV_Charging_Network_React_BRD5.pdf`  
**Assigned BRD SHA-256:** `7f841d7d425a290466c6ce1fbfb9614e4b320702b30fe7ba10555268bacab387`

This report separates checks actually executed in the packaging environment from checks that still require dependency installation and live infrastructure. A source parse is not a production build, and a static invariant is not an end-to-end test.

## Executed checks

| Check | Result | What it demonstrates |
|---|---:|---|
| BRD/repository invariant verifier | 193/193 checks passed | Required files, repository boundaries, Prisma models/migrations, security boundaries, booking/session/maintenance/reporting logic, auth hardening, notifications, audit explorer, QA workbench and container conventions. |
| TypeScript/TSX syntax transpilation | 117 files; 0 syntax errors | TypeScript and TSX source can be parsed/transpiled. This is not a semantic type-check. |
| Relative project imports | 284 imports across 126 files; 0 missing | Scanned relative imports resolve to existing local files. |
| Workspace dependency declaration | 277 package imports; 0 undeclared | Scanned third-party imports are declared by the workspace/root manifests. |
| JavaScript/config syntax | 8 files; 0 errors | Node accepted the scanned JavaScript/MJS tooling and configuration files. |
| Pure business-logic checks | 17/17 passed | Peak/normal allocation, overnight windows, idle grace/rounding, invalid-energy and tariff checks, station-local dayparts, station opening hours, slot-booking eligibility versus walk-in availability, upcoming-booking count semantics and 24-hour operation. |
| Security source scan | No flagged matches | Scanned source contains no `dangerouslySetInnerHTML`, dynamic `eval`/`Function`, browser `localStorage`/`sessionStorage` token storage or hard-coded JWT/API secret patterns. |
| Source inventory | 125 source files; 6,224 lines | Backend/frontend/scripts counts and each source file's line count are listed in `REPOSITORY_FILE_MAP.md`. |
| Assigned BRD reference | Bundled, 9 pages | Exact assigned EV Charging PDF is present and SHA-256 is recorded above. |

The invariant verifier prints its own exact total. Rerun `npm run verify:source` after any edits. These checks do not substitute for `npm run lint`, `npm test`, `npm run build`, Prisma migration execution, Playwright or live integration testing.

## Not executed in the packaging environment

The npm registry was unreachable during this work (`EAI_AGAIN`), and Docker/PostgreSQL/Redis services were not available. Consequently, no lockfile could be generated from registry metadata; do not hand-create one. After `npm install` succeeds on your PC, commit the generated root `package-lock.json` so workspace dependencies are reproducible. The following checks are **not claimed as passing here**:

- Dependency installation and lockfile generation.
- Full backend TypeScript semantic check and NestJS production build.
- Full frontend TypeScript semantic check and Vite production build.
- Jest and Vitest suites, including auth rotation, maintenance fault-report and Decimal idle-fee tests.
- Prisma schema validation, Prisma Client generation or migration deployment against PostgreSQL.
- Playwright browser tests.
- Full API/UI/database integration and live concurrent booking race tests.
- Redis/BullMQ worker recovery behavior against a live Redis service.
- Socket.io live latency measurement against the BRD's three-second target.
- Docker image builds or production Compose startup.

## Run on the development PC

Use Node.js 22 LTS, npm 10+, Docker Desktop and a stable internet connection. From PowerShell at the repository root:

```powershell
Copy-Item .env.example backend/.env
# Replace both JWT secrets with different random values of at least 32 characters.
docker compose up -d
npm install
npm run db:validate
npm run db:generate
npm run db:deploy
npm run db:seed
npm run verify:source
npm run lint
npm test
npm run build
npm run dev
```

After the API and UI are running and the local demo database is seeded, run browser smoke tests in a second terminal:

```powershell
npm run test:e2e
```

The seed command deletes and recreates GreenHub demo records. Use only the disposable local database. See `README.md`, `docs/TEST_PLAN.md` and `docs/DEMO_SCRIPT.md`.

## Demo boundaries

- Seeded users, stations, vehicles, bookings, tariffs, sessions and tickets are fictional; the uploaded TCS materials did not provide an operational station/customer dataset.
- Charging-meter readings are simulated; there is no OCPP/hardware integration.
- Payments are mock state transitions; no real payment gateway is configured.
- Peak/off-peak kWh is prorated uniformly across session duration because timestamped meter intervals were not supplied.
- The Section 12 QA Workbench uses deterministic, explainable heuristics; it is not a claim of external LLM integration.
- QA execution evidence accepts HTTP/HTTPS screenshot and Playwright trace/report links; the application does not automatically upload or capture external artifacts.
- A local demonstration does not certify a 24×7 SLA, production readiness, regulatory compliance, disaster recovery or high-load capacity.

## UI refresh checks (release 1.3.0)

The visual refresh adds a shared forest-green/neutral design system, grouped responsive navigation, role-specific dashboard hero panels, refreshed KPI cards, a more structured station directory and accessible demo-role shortcuts. The updated source verifier includes checks for these design-system and layout assets. A desktop layout reference is included in `docs/ui-previews/dashboard-desktop.png`; its figures are illustrative placeholders. This is not evidence of an interactive React browser run.

The Chromium/Playwright browser could not open a local page in this environment (`ERR_BLOCKED_BY_ADMINISTRATOR`), and npm dependencies could not be installed because npm registry DNS returned `EAI_AGAIN`. The React app itself therefore remains unverified in a live browser here. Run the updated `npm run test:e2e` suite on the development PC after dependency installation and local services startup.
