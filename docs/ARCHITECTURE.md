# Architecture and design

## System context

```mermaid
flowchart TB
  EV[EV Owner / Staff Browser] --> WEB[React + TypeScript SPA]
  WEB -->|HTTPS REST + JWT| API[NestJS API]
  WEB <-->|Authenticated Socket.io| RT[Socket.io Gateway]
  API --> DB[(PostgreSQL)]
  API --> REDIS[(Redis)]
  REDIS --> WORKER[BullMQ Worker]
  WORKER --> DB
  API --> AUDIT[AuditLog]
  API --> NOTIFY[Notification]
  RT --> WEB
```

## Application boundaries

- **Web app**: role-aware routes, responsive MUI components, Redux Toolkit for session state, TanStack Query for server state and invalidation, Leaflet for station map, Recharts for business reports.
- **NestJS API**: controllers expose resource-oriented REST endpoints; services own business rules; DTOs validate incoming payloads; JWT and role guards protect resources.
- **PostgreSQL/Prisma**: canonical persisted data, normalized entity relationships, uniqueness and foreign-key constraints, indexed reporting/filter columns.
- **Redis/BullMQ**: delayed no-show jobs and minute-level reconciliation. PostgreSQL remains the source of truth; the recurring reconciliation repairs missed delayed jobs.
- **Socket.io**: authenticated clients receive network charger/session invalidation events. Frontend then refetches authoritative data through TanStack Query.
- **Notifications**: post-commit lifecycle notifications are persisted per user; the API only returns the requesting user's feed and unread count. The header notification center polls as a fallback and refreshes when live network events arrive.
- **Audit explorer**: the existing audit log is queryable only by the administrator and operations-manager roles; the UI never grants access by hiding controls alone.

## Important transaction and consistency choices

1. Booking creation locks the selected charger row, checks owner/vehicle/station/charger eligibility, checks the two-future-booking cap and overlap, then inserts inside a serializable transaction.
2. PostgreSQL adds a `Booking_no_overlapping_confirmed_slots` GiST exclusion constraint on charger ID and half-open time range `[startAt, endAt)`. The database remains the final defense against concurrent API requests.
3. The schema contains a partial unique index allowing only one session with `disconnectedAt IS NULL` per charger. A completed session continues occupying the charger until explicit disconnect so idle fee can be measured.
4. No-show jobs are keyed by booking ID; rescheduling removes/replaces the prior delayed job. A recurring reconciliation scans overdue confirmed bookings if a delayed job was missed.
5. Charger status transitions are written through one helper and create `ChargerStatusHistory` entries. A live event is emitted after a committed state change.
6. Billing stores a tariff snapshot on each invoice so future tariff edits do not rewrite historical invoices.

## Booking interval semantics

Time windows are represented as half-open intervals `[startAt, endAt)`. A reservation ending at 11:00 does not conflict with another beginning exactly at 11:00. Overlap is detected when:

```ts
existing.startAt < requested.endAt && existing.endAt > requested.startAt
```

The code-level check provides a user-friendly error; the database exclusion constraint protects against simultaneous writes.

## Charging session lifecycle

```mermaid
stateDiagram-v2
  [*] --> IN_PROGRESS: start with valid booking / walk-in
  IN_PROGRESS --> COMPLETED: stop + meter reading + invoice
  COMPLETED --> disconnected: unplug + finalize idle fee
  disconnected --> [*]
```

The session remains connected after `COMPLETED` until the operator/customer records unplug. Payment is allowed only after unplug, so the idle-fee calculation is final before payment.

## Maintenance lifecycle

```mermaid
stateDiagram-v2
  [*] --> OPEN: fault reported
  OPEN --> IN_PROGRESS: technician assigned
  IN_PROGRESS --> RESOLVED: repair completed
  RESOLVED --> [*]
```

The charger remains unavailable while any unresolved ticket exists. Resolution reactivates it only when no connected session remains; an active reservation is preserved as `RESERVED`.

## Auth and trust boundaries

- Registration can only create `EV_OWNER` accounts. Administrative roles are managed by seeded/admin data, not public self-registration.
- Access JWTs are held in browser memory and attached to API requests.
- Refresh tokens are rotated and stored as an HttpOnly cookie; only a SHA-256 hash is persisted.
- Passwords are hashed with bcryptjs.
- Role guards and service ownership checks both apply; hiding a menu item is not treated as authorization.
- Secrets are read from environment variables, never embedded in frontend source.

## Design trade-offs

- The application uses REST for authoritative reads/writes and Socket.io as a notification channel; clients refetch data rather than treating event payloads as the source of truth.
- Redis is used for BullMQ. Booking correctness does not rely only on a Redis lock; it is also guarded by PostgreSQL transaction and constraints.
- Demo payment and charger meter inputs are intentionally mocked. Real payment/hardware integration requires provider credentials, signed webhook verification, device identity, OCPP/telemetry mapping and operational validation.


## Repository boundaries

- `frontend/` is the React/Vite workspace and must not contain server implementation.
- `backend/` is the NestJS/Prisma workspace and must not contain browser UI implementation.
- `docs/` stores requirements traceability and engineering documentation.
- `infra/` stores the production-style Compose example.
- `scripts/` stores source validation and reproducible source-export tooling.

The workspaces are independent npm packages orchestrated by the root npm workspace manifest.
