# Developer code map

Use this guide to learn the implementation before the jury presentation. The BRD is the source of requirements; this file is an orientation to the supplied implementation.

## Repository boundaries

`frontend/` contains browser/UI code. `backend/` contains NestJS, Prisma schema, migrations and server business logic. `infra/` contains deployment examples. Keep these boundaries intact when extending the product.

## Start here

1. `README.md` — prerequisites, setup, commands, demo credentials and limitations.
2. `docs/REPOSITORY_FILE_MAP.md` — every source/test/tooling file, line count and responsibility.
3. `docs/BRD_TRACEABILITY.md` — requirement-to-code mapping.
4. `docs/ARCHITECTURE.md` — request flow and module boundaries.
5. `backend/prisma/schema.prisma` — database entities, relationships and enums.
6. `backend/prisma/migrations/202611290001_init/migration.sql` — physical PostgreSQL constraints and indexes.
7. `backend/prisma/seed.ts` — fictional local demonstration records.

## Backend request flow

A typical HTTP request follows this path:

`Controller → DTO validation / JWT & role guards → Service → Prisma transaction/query → PostgreSQL → response`

- `backend/src/main.ts`: API bootstrap, global prefix, validation, security headers, throttling and Swagger.
- `backend/src/app.module.ts`: application module composition and scheduler/queue wiring.
- `backend/src/auth/`: registration, login, refresh-token rotation, logout and JWT strategy.
- `backend/src/common/guards/`: authentication and role authorization guards.
- `backend/src/users/` and `vehicles/`: account administration and EV profiles.
- `backend/src/stations/`: station and charger CRUD, discovery and status history.
- `backend/src/bookings/bookings.service.ts`: connector checks, booking count, overlap checks, row locking, cancellation and rescheduling.
- `backend/src/jobs/booking-jobs.service.ts`: delayed no-show processing and recurring reconciliation.
- `backend/src/sessions/sessions.service.ts`: booking/walk-in session start, stop, unplug and mock payment.
- `backend/src/sessions/billing.ts`: time-zone-aware tariff allocation and idle-fee calculations; `sessions.service.spec.ts` also checks fixed-precision idle-fee invoice aggregation.
- `backend/src/maintenance/`: fault tickets, cancellation/notification of affected unstarted reservations, technician assignment and controlled resolution. `maintenance.service.spec.ts` covers fault-report side effects and duplicate/role rejection.
- `backend/src/reports/`: summary, utilization, revenue, downtime and booking metrics.
- `backend/src/events/`: authenticated Socket.io gateway and operational events.
- `backend/src/qa/`: Section 12 requirement analysis, scenario/test-data generation, execution records and JSON export.
- `backend/src/audit.service.ts` and `audit.controller.ts`: append-only event writes and role-restricted audit search.
- `backend/src/notifications/`: user-scoped notification list, unread counts, mark-read endpoints and post-commit event notifications.

## Frontend request flow

- `frontend/src/main.tsx`: React entry point and providers.
- `frontend/src/App.tsx`: route definitions and role-aware pages; stations, bookings and sessions routes align with the backend role matrix.
- `frontend/src/app/apiClient.ts`: HTTP client, access-token handling and refresh behavior.
- `frontend/src/app/store.ts` and `features/auth/authSlice.ts`: Redux Toolkit store and authentication state.
- `frontend/src/app/hooks.ts`: typed Redux hooks.
- `frontend/src/app/useRealtime.ts`: Socket.io connection and query invalidation.
- `frontend/src/layout/AppShell.tsx`: navigation, role-aware layout and realtime connection status.
- `frontend/src/features/notifications/NotificationsBell.tsx`: persistent user-scoped notification center.
- `frontend/src/pages/AuditPage.tsx`: audit timeline/filtering for administrators and operations managers.
- `frontend/src/pages/`: login, role-specific dashboards (including technician assignments), stations, vehicles, bookings, sessions (including elapsed/completed duration), maintenance, reports, administration, audit explorer and QA Workbench.
- `frontend/src/components/`: shared presentation, status, confirmation and feedback components.

## Critical business logic to be able to explain

### Booking conflict prevention

The API checks interval overlap and locks the charger row inside a database transaction. PostgreSQL also has a GiST exclusion constraint for overlapping confirmed reservations on the same charger. The service check gives a clear business error; the database constraint is the final integrity backstop if competing requests race.

### No-show handling

A delayed BullMQ job is scheduled for the slot-start plus 15 minutes. A recurring reconciliation job catches delayed/missed queue work after restarts. The worker re-reads and locks the charger/booking before changing state.

### Billing

The tariff effective at session start is snapshotted for the invoice. Peak overlap is calculated using the station's IANA time zone. Because the source does not give meter intervals, kWh is prorated uniformly over normal/peak portions of the session; explain this as a simulation assumption.

### Idle fee and payment

The vehicle must be disconnected before payment. The ten-minute grace period is excluded; billable idle minutes are rounded up after the grace. Payment only changes the mock invoice state and does not contact a real payment network.

### Maintenance status safety

An unresolved ticket keeps a charger faulty. Resolving a ticket does not blindly mark a charger available if a vehicle is still connected or another active booking/ticket prevents it.

## Suggested learning order

Read the schema, then the matching backend service, then its controller/DTO, then the matching frontend page. Finally read the associated tests and `docs/TEST_PLAN.md`. Do not present code you have not personally read and run.

- `frontend/src/utils/bookingDisplay.ts` — shared charger availability and upcoming-booking display semantics; covered by `bookingDisplay.test.ts`.
