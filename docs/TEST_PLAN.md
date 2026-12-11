# Verification and test plan

## Automated tests included

- `backend/src/sessions/billing.spec.ts`: station-timezone tariff overlap (including an overnight peak window), ten-minute idle grace and invalid energy.
- `backend/src/qa/qa.service.spec.ts`: deterministic QA analysis/scenario behavior, creator attribution, screenshot/trace evidence storage and rejection of unsafe screenshot/trace evidence URLss.
- `backend/src/common/utils/station-hours.spec.ts`: daytime, before-opening, after-closing, overnight and 24-hour station operating windows.
- `frontend/src/components/StatusChip.test.tsx`: frontend status rendering.

Run all suites from the repository root with `npm test` after installing dependencies and generating Prisma Client.

## Business-rule test matrix

| ID | Scenario | Expected outcome |
|---|---|---|
| BR-01 | Create duplicate station code | Rejected by unique database constraint / conflict handling |
| BR-02 | Create duplicate charger code | Rejected by unique database constraint / conflict handling |
| BR-03 | Two overlapping confirmed bookings on one charger | One succeeds; the other is rejected, including under concurrent submissions |
| BR-04 | Two adjacent intervals `[10:00,11:00)` and `[11:00,12:00)` | Both may succeed because intervals do not overlap |
| BR-05 | Vehicle connector differs from charger connector | Booking/session start rejected |
| BR-06 | Charger is Faulty or has unresolved maintenance | New booking rejected |
| BR-07 | Booking not started 15 minutes after slot start | Status becomes `NO_SHOW`; slot released if no other occupancy exists |
| BR-08 | EV owner already has two upcoming confirmed bookings | Third upcoming booking rejected |
| BR-09 | Start session with valid booking reference | One session starts and charger moves to Charging |
| BR-10 | Start walk-in on a free charger without future reservation | Session starts |
| BR-11 | Start walk-in with active/future reservation or connected session | Rejected |
| BR-12 | Stop session with positive kWh | Session completes and one invoice is created atomically |
| BR-13 | Stop session with zero/negative/non-finite kWh | Rejected |
| BR-14 | Session spans normal and peak tariff windows | Energy split and charges match configured time overlap under documented proration |
| BR-15 | Unplug within 10 minutes after completion | Idle fee = 0 |
| BR-16 | Unplug more than 10 minutes after completion | Fee applied only to billable minutes beyond grace |
| BR-17 | Pay before unplug | Rejected so final idle fee cannot be bypassed |
| BR-18 | Fault reported on charger | Open ticket created; charger becomes Faulty |
| BR-19 | Technician tries to update another technician's ticket | Forbidden |
| BR-20 | Resolve ticket while vehicle still connected | Ticket resolves but charger is not reactivated until safe |
| BR-21 | Resolve final ticket after disconnect and no active booking | Charger returns to Available |
| BR-22 | Non-admin attempts station/user/tariff administration | Forbidden |
| BR-23 | Unauthenticated REST / Socket.io connection | Request/connection rejected |
| BR-24 | Status transition | ChargerStatusHistory records previous/next/status reason/time |

## Manual smoke-test sequence

1. Log in as `admin@greenhub.demo`; verify five roles, five seeded stations and charger-status cards.
2. Log in as `owner@greenhub.demo`; review vehicles and the two upcoming bookings. Attempt a third booking and verify rejection.
3. Use the station explorer and create a new booking on a compatible available charger.
4. Attempt the same time window from `owner2@greenhub.demo` on the same charger; verify rejection.
5. Start a session using its booking reference, stop with a test kWh reading, unplug, and review the invoice calculation. Repeat with a delayed booking-activation worker to verify the valid reservation is reconciled safely.
6. Report a fault as operator; assign the ticket as admin; resolve it as the assigned technician; verify charger reactivation only when safe.
7. Sign in as operations manager; inspect utilization, revenue and fault reports.
8. Open QA Workbench; analyze a story, generate scenarios and data, save an execution report with screenshot/trace evidence URLs, and export JSON.

## Additional billing and operating-hour checks

- Verify booking and rescheduling are rejected when no tariff is effective at the selected slot start.
- Verify charging cannot start without an active tariff effective at the actual session start.
- Verify a booking can start within the 15-minute grace window even if the delayed activation job has not yet changed Available to Reserved.
- Verify station opening windows in the configured IANA timezone, including overnight windows and a booking ending exactly at closing time.
- Verify invoice monetary values persist as fixed-precision Decimal values, not binary floating-point amounts.

## Concurrency test recommendation

For a meaningful race test, start two independent HTTP clients with separate EV-owner tokens and submit the same charger/time interval at nearly the same time. Exactly one confirmed booking must persist. Query the `Booking` table afterward and verify there is no overlap. The PostgreSQL exclusion constraint is the final guard. Do not infer race safety from a single sequential API test.


## Notifications and audit trail

- Verify booking create/cancel/reschedule emits a notification for the booking owner.
- Verify the no-show worker notifies the owner after it commits the `NO_SHOW` transition.
- Verify session completion and mock payment create the corresponding owner notifications.
- Verify maintenance report, assignment and resolution update the reporter/assigned technician notifications.
- Verify user A cannot list, count, mark or infer user B's notification IDs.
- Verify only Admin and Operations Manager can query the audit endpoint; all other roles receive 403.
- Verify audit filters are bounded to a maximum of 250 rows and return actor identity without password or token data.
- Verify the notification migration applies cleanly on a database at the previous migration version.


## Additional concurrency and payment authorization scenarios (release 1.2.0 audit)

- Submit vehicle deactivation and booking creation concurrently for the same vehicle; confirm the shared vehicle row lock ensures either the booking commits first and deactivation is rejected, or deactivation commits first and the booking is rejected.
- Submit vehicle deactivation while a walk-in session is starting; confirm a connected vehicle cannot be deactivated and an inactive vehicle cannot start a new session.
- Attempt to settle an invoice as a Station Operator, Administrator or another EV Owner; expect `403 Forbidden`. Only the EV Owner associated with the session can settle the mock invoice after disconnect.
- Verify the two-upcoming-bookings limit counts confirmed bookings with `startAt` later than the current time; a slot that has already started is not considered upcoming.

- Verify charging duration is displayed correctly for minute-only, hour-only and hour-plus-minute sessions, and handles invalid/reversed timestamps safely.

- Fault reporting cancels confirmed bookings that have not started a session, removes their delayed jobs and notifies each affected EV owner; an already-started session remains auditable and can be stopped/disconnected safely.
- Direct status updates cannot bypass the maintenance-ticket workflow for `FAULTY` and `UNDER_MAINTENANCE`; reactivation is blocked until connected sessions and unresolved tickets are cleared.


### Maintenance fault-report regression tests

- `backend/src/maintenance/maintenance.service.spec.ts` verifies that opening a fault ticket moves the charger to Faulty, cancels confirmed bookings with no linked session, removes both delayed-job keys, notifies affected owners and creates audit/status events.
- The same spec verifies that a duplicate unresolved ticket is rejected before bookings are modified and that a maintenance technician cannot open a fault report through the customer/station workflow.
- `backend/src/sessions/sessions.service.spec.ts` includes an unplug calculation test that verifies invoice idle-fee aggregation uses Prisma Decimal rather than JavaScript floating-point addition.
- These test files are included but were not executed in the packaging environment because dependencies could not be installed. Run `npm test` on the development PC.


## Effective charger availability regression tests (release 1.2.0 audit)

`frontend/src/utils/bookingDisplay.test.ts` covers the following UI/business consistency cases:

- A charger reserved for another slot can be considered for a different future interval; the API overlap check and PostgreSQL exclusion constraint remain authoritative.
- Charging, faulty, under-maintenance and physically connected chargers are excluded from new booking selection.
- Walk-in session selection requires immediate effective `AVAILABLE` status and no connected session.
- Upcoming-booking display counts only confirmed bookings whose start time is in the future, matching `BookingsService.create`; an already-started but not-yet-ended reservation is not miscounted as upcoming.
- The booking dialog additionally filters by the selected vehicle connector.

These tests are included but have not been executed in this packaging environment because npm dependencies could not be installed. The matching dependency-free checks are run by `scripts/run-pure-logic-checks.mjs`.
