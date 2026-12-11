# BRD traceability matrix

This matrix maps the assigned `EV_Charging_Network_React_BRD5.pdf` to the implementation. “Implemented” refers to the supplied source; run the local application and test the flow before claiming a successful live demonstration.

| BRD section / requirement | Implementation location | Evidence / acceptance check |
|---|---|---|
| 5.1 User management | `backend/src/auth`, `users`, `vehicles`; `frontend/src/pages/LoginPage.tsx`, `VehiclesPage.tsx` | Register EV owner, login, refresh/logout, vehicle CRUD; five role types in schema/seed |
| 5.2 Station & charger management | `stations` API module; `StationsPage.tsx`; `Station`, `Charger` schema | Admin creates station/charger; search city/connector/availability; status/history |
| 5.3 Slot booking | `bookings` API module; `BookingsPage.tsx`; `Booking` schema + SQL exclusion; `frontend/src/utils/bookingDisplay.ts` | Compatible vehicle and connector-filtered charger choices; future-slot eligibility distinct from immediate walk-in availability; connector filtering and connected-session guard; future-start two-upcoming count; future interval, overlap rejection, cancellation/reschedule, 15-minute no-show |
| Rule 1: unique IDs | Unique `stationCode`, `chargerCode`, primary keys | Duplicate IDs rejected by PostgreSQL unique indexes |
| Rule 2: no overlapping bookings | `BookingsService`; migration exclusion constraint | Two overlapping confirmed bookings on same charger cannot both persist |
| Rule 3: connector compatibility | `BookingsService`, `SessionsService`; `BookingsPage.tsx`; `bookingDisplay.ts` | Mismatch is rejected by backend even if client bypassed; UI offers only connectors matching the selected vehicle; a charger reserved for another time may be considered for a different future slot, while walk-in requires immediate availability |
| Rule 4: faulty/maintenance chargers blocked | `BookingsService`, `StationsService`, `MaintenanceService` | Fault report changes charger status, cancels unstarted reservations and notifies affected owners; booking rejected until ticket resolved |
| Rule 5: 15-minute no-show | `BookingJobsService` with BullMQ + reconciliation | Delayed job marks overdue confirmed booking `NO_SHOW` and releases slot |
| Rule 6: max two upcoming bookings | `BookingsService.create` | Third future confirmed booking returns conflict |
| Rule 7: valid booking or walk-in | `SessionsService.start` | Booking reference or vehicle+charger walk-in; current/upcoming reservation protection |
| 5.4 Sessions & billing | `backend/src/sessions/`; `frontend/src/pages/SessionsPage.tsx`; `frontend/src/utils/formatDuration.ts`; `backend/src/sessions/billing.ts` | Start/stop/unplug, visible elapsed/completed duration, invoice creation, station-local tariff split, fixed-precision idle-fee finalization and mock payment |
| Rule 8: peak pricing | `billing.ts` | Uses station local timezone and configured peak window; uniform kWh proration assumption disclosed |
| Rule 9: 10-minute idle grace | `calculateIdleFee`, `SessionsService.unplug` | No fee in first 10 minutes; fee on billable minutes afterward |
| Rule 10: invoice per completed session | `SessionsService.stop`; Invoice one-to-one relation | Invoice created in same transaction as session completion |
| 5.5 Maintenance | `backend/src/maintenance/`; `MaintenancePage.tsx`; `backend/src/jobs/booking-jobs.service.ts` | Open → In Progress → Resolved; technician assignment; reporting a fault marks charger Faulty, cancels confirmed reservations that have not started a session, removes their delayed jobs and notifies affected owners; charger remains unavailable until safe resolution |
| Rule 11: status audit history | `recordChargerStatus`; `ChargerStatusHistory` | Each managed status transition stores previous/next, actor, reason and timestamp |
| Rule 12: admin-only create/deactivate | `UsersController`, `StationsController`, `TariffsController` role guards | Non-admin API request receives forbidden response |
| 5.6 Dashboards/reports | `reports` module; `DashboardPage.tsx`, `ReportsPage.tsx` | Status, utilization, revenue, fault/downtime and booking views |
| UI consistency: effective charger status and booking count | `StationsService.list`; `BookingsPage.tsx`; `SessionsPage.tsx`; `bookingDisplay.ts` and its unit tests | Booking selection excludes connected/faulted/maintained/charging chargers but can consider a merely reserved charger for a different future interval; walk-in selection requires immediate availability; upcoming count matches API future-start semantics |
| NFR: real-time ≤3 sec | `ChargerEventsGateway`, `useRealtimeInvalidation` | Socket.io events invalidate relevant query caches; actual latency should be measured in the presentation environment |
| NFR: security/RBAC | Auth module, JWT strategy, role guards, DTOs, rate limiter, Helmet | Verify forbidden role paths and unauthenticated endpoints |
| NFR: auditability | `backend/src/audit.service.ts`, `audit.controller.ts`, `frontend/src/pages/AuditPage.tsx`, `AuditLog` schema | Key operational events are queryable by Admin/Operations Manager; UI is backed by server-side role guards |
| Section 12 deliverables (mismatched QA scope) | `qa` module; `QaWorkbenchPage.tsx` | Story input, deterministic gap analysis, positive/negative/boundary/validation/exception/alternate-flow scenarios, valid/invalid/boundary/null/special-character datasets, execution reports with screenshot/trace evidence links and JSON export |
| Operational notification enhancement | `backend/src/notifications`, `frontend/src/features/notifications/NotificationsBell.tsx`, `Notification` model | User-scoped in-app updates for booking, no-show, session/payment and maintenance lifecycle events; notifications cannot be read across user accounts |
| Repository engineering | `frontend/`, `backend/`, `infra/`, `.github/workflows/ci.yml`, `CONTRIBUTING.md`, `SECURITY.md` | Frontend/backend separation, deployment baseline, CI checks and contribution/security conventions |
| Evaluation: testing | Backend service specs including `maintenance.service.spec.ts`, `sessions.service.spec.ts`, billing/report specs; frontend Vitest specs; `frontend/e2e/smoke.spec.ts`; `docs/TEST_PLAN.md` | Focused unit/service/browser tests are included; run the complete Jest/Vitest/Playwright suites and live PostgreSQL concurrency tests on the development PC before presentation |
| Evaluation: presentation | `docs/DEMO_SCRIPT.md`, `docs/PRESENTATION_15_MIN.md` | Rehearse end-to-end workflow and be ready to explain transactional rules |

## Known BRD inconsistency

Section 12 Expected Deliverables describes a test-case generation / QA application rather than EV charging functionality. The source PDF also returns to EV Charging evaluation criteria on page 9. This project keeps the EV platform as the main product and adds an isolated QA Workbench to cover the literal Section 12 deliverables. Confirm with the organizers whether this was their intended interpretation.

## Additional winner-level features (beyond BRD)

The following enhancements were added on top of BRD requirements to demonstrate production-quality engineering and maximise evaluation score:

| Feature | Location | Description |
|---|---|---|
| User reactivation | `UsersService.reactivate`, `PATCH /users/:id/reactivate`, `AdminPage.tsx` | Administrators can re-enable deactivated accounts without re-creating them |
| Dark mode toggle | `AppShell.tsx` (Alt+D + account menu switch) | Persisted in localStorage; toggles `data-theme` attribute; keyboard-accessible |
| Notification grouping by date | `NotificationsBell.tsx` | Notifications grouped Today / Yesterday / date; unread/all filter tabs; click-to-navigate routes to relevant page |
| Notification type icons | `NotificationsBell.tsx` `notifMeta()` | Per-type icon (calendar=bookings, bolt=sessions, wrench=maintenance, receipt=invoices) with branded color |
| Reports date-range selector | `ReportsPage.tsx` | 7 / 30 / 90 day selector; all five report queries parameterised via `days` query param |
| CSV export buttons | `ReportsPage.tsx` `exportCsv()` | One-click export for revenue, utilization, day-part and station revenue tables |
| Energy trend area chart | `ReportsPage.tsx` | Daily energy / revenue / sessions area chart with tab switcher and gradient fill |
| Dual-bar station revenue chart | `ReportsPage.tsx` | Billed vs collected revenue side-by-side per station with legend |
| Booking outcomes horizontal bar chart | `ReportsPage.tsx` | Visual booking status distribution alongside count chips |
| Utilization progress bars | `ReportsPage.tsx` utilColumns | Inline LinearProgress bar for utilization % in DataGrid |
| Collection rate chip | `ReportsPage.tsx` + `DashboardPage.tsx` | Live collection % with green ≥ 80% / amber < 80% color coding |
| User search/filter | `AdminPage.tsx` | Real-time client-side search by name, email, or role across all users |
| User stats row | `AdminPage.tsx` | Total / active / deactivated / active-tariffs summary cards |
| Role descriptions in create dialog | `AdminPage.tsx` ROLE_DESCRIPTIONS | Tooltip and select description for each of the 5 BRD roles |
| BRD template picker | `QaWorkbenchPage.tsx` BRD_TEMPLATES | 5 pre-loaded BRD user story templates (booking, no-show, session, fault, payment) |
| Copy-to-clipboard | `QaWorkbenchPage.tsx` | Copy buttons on each test data record, gap finding and scenario JSON |
| Extended domain types | `frontend/src/types/domain.ts` | Added `openingTime`/`closingTime` to Station; `session.invoice` to Booking; `AuditRecord`, `Notification` interfaces; typed enums for all status/priority fields |
| Reports controller `days` param | `ReportsController` | `/reports/utilization?days=N`, `/reports/revenue?days=N`, `/reports/bookings?days=N` all respect the period selector |
| Auto-refetch intervals | Multiple pages | Dashboard 60 s (ops) / 30 s (owner), Sessions 15 s, Notifications 25 s — pages stay live without manual refresh |
| Priority-sorted maintenance tickets | `MaintenancePage.tsx` | CRITICAL > HIGH > MEDIUM > LOW sort with color-coded cards and filter chips |
| Live downtime badge | `MaintenancePage.tsx` DowntimeBadge | Real-time elapsed downtime counter, turns urgent red after 4 hours |
| Countdown badges | `BookingsPage.tsx`, `DashboardPage.tsx` | Relative time countdown on upcoming bookings ("in 2 h 15 m") |
| Booking cancel confirmation | `BookingsPage.tsx` | Confirmation dialog before cancel to prevent accidental cancellations |
| Session summary stats | `SessionsPage.tsx` | In-progress / completed / total energy / total billed stat row |
| Station sort options | `StationsPage.tsx` | Sort by name / most available / city |
| Map circle markers | `StationsPage.tsx` | Red/green Leaflet circle markers based on live availability count |
| Vehicle connector colour dots | `VehiclesPage.tsx` | Per-connector type colour accent bar on each vehicle card |
| Vehicles summary row | `VehiclesPage.tsx` | Total EVs / total battery kWh / connector mix summary at top of page |
| Audit actor search | `AuditPage.tsx` | Live filter by actor name or email on top of server-side entity/action filters |
| Action colour chips | `AuditPage.tsx` | Each audit action verb rendered in a branded colour chip |
| Station operating hours tooltip | `StationsPage.tsx` | Opening / closing time shown in tooltip on station card |
