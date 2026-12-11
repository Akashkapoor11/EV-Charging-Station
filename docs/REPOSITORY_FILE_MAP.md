# Repository file map and line inventory

**Repository:** Green Mobility Charge Hub 1.3.0  
**Audit date:** 30 November 2026  
**Purpose:** Inventory every TypeScript/TSX/JavaScript source and test file in the UI-refresh release. Counts are computed from the files in this repository revision. Responsibility descriptions identify the primary role, not a claim that a file has only one responsibility.

## Inventory totals

| Area | Files | Lines |
|---|---:|---:|
| Backend TypeScript/JavaScript, Prisma seed and service tests | 82 | 3,643 |
| Frontend TypeScript/TSX, component tests and E2E | 36 | 1,943 |
| Repository validation/export scripts | 7 | 638 |
| **Total** | **125** | **6,224** |

The repository also contains SQL migrations, Prisma schema, JSON/YAML configuration, Dockerfiles, operational documentation, the UI design system and the nine-page assigned BRD PDF. Those non-TypeScript/JavaScript assets are intentionally not counted as source lines.

## Per-file source inventory

| File | Lines | Primary responsibility |
|---|---:|---|
| `backend/jest.config.js` | 8 | Project source and configuration. |
| `backend/prisma/seed.ts` | 158 | Creates clearly labelled fictional local demonstration data. |
| `backend/src/app.module.ts` | 43 | NestJS application composition, health and bootstrap. |
| `backend/src/audit.controller.ts` | 30 | Administrative activity-audit API and service. |
| `backend/src/audit.module.ts` | 7 | Administrative activity-audit API and service. |
| `backend/src/audit.service.spec.ts` | 25 | Administrative activity-audit API and service. |
| `backend/src/audit.service.ts` | 45 | Administrative activity-audit API and service. |
| `backend/src/auth/auth.controller.ts` | 78 | Registration, login, refresh-token rotation, JWT strategy and DTO tests. |
| `backend/src/auth/auth.module.ts` | 15 | Registration, login, refresh-token rotation, JWT strategy and DTO tests. |
| `backend/src/auth/auth.service.spec.ts` | 49 | Registration, login, refresh-token rotation, JWT strategy and DTO tests. |
| `backend/src/auth/auth.service.ts` | 117 | Registration, login, refresh-token rotation, JWT strategy and DTO tests. |
| `backend/src/auth/dto/login.dto.ts` | 6 | Registration, login, refresh-token rotation, JWT strategy and DTO tests. |
| `backend/src/auth/dto/register.dto.ts` | 8 | Registration, login, refresh-token rotation, JWT strategy and DTO tests. |
| `backend/src/auth/jwt.strategy.ts` | 26 | Registration, login, refresh-token rotation, JWT strategy and DTO tests. |
| `backend/src/bookings/bookings.controller.ts` | 25 | Booking API, transactional business rules, DTOs and booking service tests. |
| `backend/src/bookings/bookings.module.ts` | 7 | Booking API, transactional business rules, DTOs and booking service tests. |
| `backend/src/bookings/bookings.service.ts` | 222 | Booking API, transactional business rules, DTOs and booking service tests. |
| `backend/src/bookings/dto/create-booking.dto.ts` | 7 | Booking API, transactional business rules, DTOs and booking service tests. |
| `backend/src/bookings/dto/reschedule-booking.dto.ts` | 5 | Booking API, transactional business rules, DTOs and booking service tests. |
| `backend/src/common/decorators/current-user.decorator.ts` | 13 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/common/decorators/roles.decorator.ts` | 5 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/common/guards/jwt-auth.guard.ts` | 5 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/common/guards/roles.guard.ts` | 18 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/common/utils/charger-status.ts` | 17 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/common/utils/ids.ts` | 7 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/common/utils/station-hours.spec.ts` | 50 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/common/utils/station-hours.ts` | 78 | Shared auth/role decorators, guards, IDs, status and station-hours utilities. |
| `backend/src/events/charger-events.gateway.ts` | 74 | Authenticated Socket.io gateway and real-time charger events. |
| `backend/src/events/events.module.ts` | 7 | Authenticated Socket.io gateway and real-time charger events. |
| `backend/src/health.controller.ts` | 15 | NestJS application composition, health and bootstrap. |
| `backend/src/jobs/booking-jobs.service.ts` | 215 | BullMQ delayed tasks and PostgreSQL reconciliation for booking lifecycle. |
| `backend/src/main.ts` | 43 | NestJS application composition, health and bootstrap. |
| `backend/src/maintenance/dto/assign-ticket.dto.ts` | 2 | Fault reporting, assignment, repair lifecycle and maintenance tests. |
| `backend/src/maintenance/dto/create-ticket.dto.ts` | 6 | Fault reporting, assignment, repair lifecycle and maintenance tests. |
| `backend/src/maintenance/dto/update-ticket-status.dto.ts` | 3 | Fault reporting, assignment, repair lifecycle and maintenance tests. |
| `backend/src/maintenance/maintenance.controller.ts` | 26 | Fault reporting, assignment, repair lifecycle and maintenance tests. |
| `backend/src/maintenance/maintenance.module.ts` | 12 | Fault reporting, assignment, repair lifecycle and maintenance tests. |
| `backend/src/maintenance/maintenance.service.spec.ts` | 106 | Fault reporting, assignment, repair lifecycle and maintenance tests. |
| `backend/src/maintenance/maintenance.service.ts` | 168 | Fault reporting, assignment, repair lifecycle and maintenance tests. |
| `backend/src/notifications/notifications.controller.ts` | 33 | Authenticated user-scoped notification API and service tests. |
| `backend/src/notifications/notifications.module.ts` | 6 | Authenticated user-scoped notification API and service tests. |
| `backend/src/notifications/notifications.service.spec.ts` | 44 | Authenticated user-scoped notification API and service tests. |
| `backend/src/notifications/notifications.service.ts` | 65 | Authenticated user-scoped notification API and service tests. |
| `backend/src/prisma/prisma.module.ts` | 6 | Prisma service lifecycle and database module. |
| `backend/src/prisma/prisma.service.ts` | 13 | Prisma service lifecycle and database module. |
| `backend/src/qa/qa.controller.ts` | 18 | BRD Section 12 QA Workbench API, DTO validation, heuristics and tests. |
| `backend/src/qa/qa.dto.ts` | 28 | BRD Section 12 QA Workbench API, DTO validation, heuristics and tests. |
| `backend/src/qa/qa.module.ts` | 5 | BRD Section 12 QA Workbench API, DTO validation, heuristics and tests. |
| `backend/src/qa/qa.service.spec.ts` | 75 | BRD Section 12 QA Workbench API, DTO validation, heuristics and tests. |
| `backend/src/qa/qa.service.ts` | 170 | BRD Section 12 QA Workbench API, DTO validation, heuristics and tests. |
| `backend/src/reports/reports.controller.ts` | 20 | Network dashboard, utilization, revenue, downtime and booking reports. |
| `backend/src/reports/reports.module.ts` | 5 | Network dashboard, utilization, revenue, downtime and booking reports. |
| `backend/src/reports/reports.service.spec.ts` | 21 | Network dashboard, utilization, revenue, downtime and booking reports. |
| `backend/src/reports/reports.service.ts` | 225 | Network dashboard, utilization, revenue, downtime and booking reports. |
| `backend/src/sessions/billing.spec.ts` | 51 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/sessions/billing.ts` | 104 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/sessions/dto/start-session.dto.ts` | 7 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/sessions/dto/stop-session.dto.ts` | 4 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/sessions/sessions.controller.ts` | 29 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/sessions/sessions.module.ts` | 6 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/sessions/sessions.service.spec.ts` | 99 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/sessions/sessions.service.ts` | 280 | Charging-session lifecycle, billing, invoices, payment and tests. |
| `backend/src/stations/dto/create-charger.dto.ts` | 6 | Station/charger administration, live availability projection and discovery tests. |
| `backend/src/stations/dto/create-station.dto.ts` | 14 | Station/charger administration, live availability projection and discovery tests. |
| `backend/src/stations/dto/update-charger-status.dto.ts` | 6 | Station/charger administration, live availability projection and discovery tests. |
| `backend/src/stations/stations.controller.ts` | 43 | Station/charger administration, live availability projection and discovery tests. |
| `backend/src/stations/stations.module.ts` | 5 | Station/charger administration, live availability projection and discovery tests. |
| `backend/src/stations/stations.service.spec.ts` | 51 | Station/charger administration, live availability projection and discovery tests. |
| `backend/src/stations/stations.service.ts` | 136 | Station/charger administration, live availability projection and discovery tests. |
| `backend/src/tariffs/dto/create-tariff.dto.ts` | 11 | Effective-dated tariff management and validation. |
| `backend/src/tariffs/tariffs.controller.ts` | 21 | Effective-dated tariff management and validation. |
| `backend/src/tariffs/tariffs.module.ts` | 5 | Effective-dated tariff management and validation. |
| `backend/src/tariffs/tariffs.service.ts` | 96 | Effective-dated tariff management and validation. |
| `backend/src/users/dto/create-user.dto.ts` | 10 | Administrator-managed user provisioning and deactivation. |
| `backend/src/users/users.controller.ts` | 21 | Administrator-managed user provisioning and deactivation. |
| `backend/src/users/users.module.ts` | 5 | Administrator-managed user provisioning and deactivation. |
| `backend/src/users/users.service.ts` | 37 | Administrator-managed user provisioning and deactivation. |
| `backend/src/vehicles/dto/create-vehicle.dto.ts` | 8 | EV profile management and safe vehicle deactivation. |
| `backend/src/vehicles/vehicles.controller.ts` | 22 | EV profile management and safe vehicle deactivation. |
| `backend/src/vehicles/vehicles.module.ts` | 5 | EV profile management and safe vehicle deactivation. |
| `backend/src/vehicles/vehicles.service.spec.ts` | 41 | EV profile management and safe vehicle deactivation. |
| `backend/src/vehicles/vehicles.service.ts` | 35 | EV profile management and safe vehicle deactivation. |
| `frontend/e2e/smoke.spec.ts` | 58 | Playwright browser smoke and role-access scenarios. |
| `frontend/playwright.config.ts` | 16 | Frontend tooling and test configuration. |
| `frontend/src/App.tsx` | 75 | Frontend entrypoint and test setup. |
| `frontend/src/app/apiClient.ts` | 58 | API client, Redux store, typed hooks and real-time query invalidation. |
| `frontend/src/app/hooks.ts` | 4 | API client, Redux store, typed hooks and real-time query invalidation. |
| `frontend/src/app/store.ts` | 5 | API client, Redux store, typed hooks and real-time query invalidation. |
| `frontend/src/app/useRealtime.ts` | 62 | API client, Redux store, typed hooks and real-time query invalidation. |
| `frontend/src/components/ConfirmDialog.tsx` | 6 | Reusable presentation components and component tests. |
| `frontend/src/components/PageHeader.tsx` | 17 | Reusable presentation components and component tests. |
| `frontend/src/components/StatCard.tsx` | 26 | Reusable presentation components and component tests. |
| `frontend/src/components/StatusChip.test.tsx` | 17 | Reusable presentation components and component tests. |
| `frontend/src/components/StatusChip.tsx` | 11 | Reusable presentation components and component tests. |
| `frontend/src/components/feedback.tsx` | 12 | Reusable presentation components and component tests. |
| `frontend/src/features/auth/authSlice.ts` | 16 | Feature-specific auth state and persistent notification UI. |
| `frontend/src/features/notifications/NotificationsBell.tsx` | 92 | Feature-specific auth state and persistent notification UI. |
| `frontend/src/layout/AppShell.tsx` | 178 | Responsive application shell and role-aware navigation. |
| `frontend/src/main.tsx` | 25 | Frontend entrypoint and test setup. |
| `frontend/src/pages/AdminPage.tsx` | 65 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/AuditPage.tsx` | 60 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/BookingsPage.tsx` | 73 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/DashboardPage.tsx` | 244 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/LoginPage.tsx` | 116 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/MaintenancePage.tsx` | 50 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/QaWorkbenchPage.tsx` | 83 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/ReportsPage.tsx` | 72 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/SessionsPage.tsx` | 58 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/StationsPage.tsx` | 84 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/pages/VehiclesPage.tsx` | 47 | Route-level customer, operator, technician, admin and QA screens. |
| `frontend/src/test.setup.ts` | 1 | Frontend entrypoint and test setup. |
| `frontend/src/theme/theme.ts` | 73 | Application design tokens and Material UI theme. |
| `frontend/src/types/domain.ts` | 96 | Shared frontend domain and API data types. |
| `frontend/src/utils/bookingDisplay.test.ts` | 54 | Presentation/business helpers and focused utility tests. |
| `frontend/src/utils/bookingDisplay.ts` | 40 | Presentation/business helpers and focused utility tests. |
| `frontend/src/utils/formatDuration.test.ts` | 21 | Presentation/business helpers and focused utility tests. |
| `frontend/src/utils/formatDuration.ts` | 13 | Presentation/business helpers and focused utility tests. |
| `frontend/vite.config.ts` | 15 | Frontend tooling and test configuration. |
| `scripts/check-config-syntax.mjs` | 29 | Source verification, syntax/import/dependency checks and source export tooling. |
| `scripts/check-dependencies.mjs` | 61 | Source verification, syntax/import/dependency checks and source export tooling. |
| `scripts/check-local-imports.mjs` | 48 | Source verification, syntax/import/dependency checks and source export tooling. |
| `scripts/check-typescript-syntax.mjs` | 66 | Source verification, syntax/import/dependency checks and source export tooling. |
| `scripts/export-source.mjs` | 81 | Source verification, syntax/import/dependency checks and source export tooling. |
| `scripts/run-pure-logic-checks.mjs` | 141 | Source verification, syntax/import/dependency checks and source export tooling. |
| `scripts/verify-project.mjs` | 212 | Source verification, syntax/import/dependency checks and source export tooling. |

## Frontend UI refresh (release 1.3.0)

The refreshed experience is documented in `docs/UI_DESIGN_SYSTEM.md`. Primary touched frontend files include:

- `frontend/src/theme/theme.ts` — refined palette, typography, spacing and Material UI component defaults.
- `frontend/src/styles.css` — reusable hero, navigation, KPI, card, map and responsive styles, including reduced-motion handling.
- `frontend/src/layout/AppShell.tsx` — grouped role-aware navigation, persistent network state, responsive drawer and account menu.
- `frontend/src/pages/DashboardPage.tsx` — role-specific hero content, operational KPIs, revenue chart and charger-state distribution.
- `frontend/src/pages/StationsPage.tsx` — station/charger summary metrics, search hierarchy, map panel and refined station cards.
- `frontend/src/pages/LoginPage.tsx` — accessible demo-role shortcuts and clearer secure-access hierarchy.
- `frontend/src/components/PageHeader.tsx` and `StatCard.tsx` — shared page and KPI components.
- `frontend/e2e/smoke.spec.ts` — updated shell expectations and mobile navigation smoke flow.

The PNG at `docs/ui-previews/dashboard-desktop.png` is an illustrative layout review artifact, not a screenshot of the running React application. Its displayed values are placeholder examples.
