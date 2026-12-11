# Assumptions, limitations and operational notes

## Assumptions required because the BRD does not specify them

| Topic | Demo assumption | Why it is an assumption |
|---|---|---|
| Slot duration | User selects start and end timestamps; UI uses a 45-minute default in demo flows | BRD asks for date/time slots but gives no fixed duration |
| Time zone | Seeded stations use `Asia/Kolkata`; schema stores station IANA timezone | BRD does not define station time-zone handling |
| Peak tariff | Seed default INR 12/kWh from 18:00–22:00; normal INR 8/kWh | BRD specifies tariff types but not amounts or peak window |
| Idle fee | Seed default INR 2 per billable minute after 10-minute grace | BRD specifies grace but not amount/rounding convention |
| Idle rounding | Billable idle minutes rounded up after the grace period | Needed to turn elapsed seconds into a per-minute fee |
| Cancellation | Future confirmed booking can be cancelled; no refund fee is modeled | BRD refers to cancellation policy but does not define it |
| Walk-in | Allowed only when charger is currently free and has no upcoming reservation | Prevents an unbounded walk-in session from blocking a later booking |
| Billing energy split | Uniform energy proration across normal/peak duration | No timestamped meter samples are supplied |
| Payment | Mock payment reference and paid state only | BRD recommends a mock payment service; no gateway supplied |
| Charger telemetry | Operator/customer enters a simulated kWh reading at stop | No charger hardware, OCPP endpoint or meter API supplied |
| Fault policy | One unresolved maintenance ticket per charger; ticket creation marks charger Faulty and cancels/notifies confirmed reservations that have not started a session; an already-started session remains auditable | Provides a safe operational default for fault handling and affected customer communication |
| Station discovery | City/connector/availability filters and demo map coordinates | No geocoded station data or radius-search requirement supplied |
| Booking hours | A booking must fit completely inside the station's local opening window; overnight windows are supported and equal opening/closing times mean 24-hour operation | BRD requires station opening hours but does not explicitly state the booking-hours enforcement rule; this is an operational assumption |
| Tariff availability | A booking is accepted only if an active effective-dated tariff exists at the slot start; charging cannot start without an effective tariff | Prevents confirming or starting a session that could not be billed; tariff availability at booking time is not explicitly stated in the BRD |
| Upcoming booking count | The maximum-two rule counts confirmed bookings whose slot has not started; an already-started slot is not counted as upcoming | The BRD says upcoming bookings but does not define whether an in-progress slot counts |
| Vehicle deactivation | A vehicle cannot be deactivated while it has an unexpired confirmed booking or remains connected to a charger | Protects active reservations and charging sessions |
| Invoice payment authority | Only the EV owner associated with the session can complete the mock payment action | Keeps customer settlement authority separate from station operations |
| Financial precision | Tariff rates use four decimal places and invoice currency values use two decimal places | Avoids binary floating-point persistence for currency values |
| Idle-fee finalization precision | The idle fee and invoice total are combined with Prisma Decimal arithmetic and rounded half-up to two decimal places | Avoids adding persisted currency through JavaScript binary floating point |

## Seeded demonstration data

The included seed creates five illustrative station records in Lucknow, Kanpur, New Delhi and Bengaluru; eight chargers; five roles plus two EV-owner accounts; four vehicle profiles; tariffs; one paid historical session; upcoming bookings; and one open maintenance ticket. The records use `.demo` email addresses. These records are fabricated for local demonstration and are not an operational network dataset from TCS or any charge-point operator.

The seed function deletes records from GreenHub's own tables before inserting. Use only a clean disposable local PostgreSQL database. Never point the seed script at production/shared data.

## Functional limitations

1. **No real charger integration:** charging start/stop is simulated in the application. The operator provides energy kWh manually. A production build needs charger identifiers, device authentication, OCPP/telemetry ingestion, command acknowledgements, meter intervals, fault codes and device heartbeat monitoring.
2. **No real payment gateway:** payment is a mock state transition. A production integration needs a provider, tokenization/hosted checkout, webhook signature checks, idempotency, refunds and reconciliation.
3. **Uniform energy proration:** peak vs normal kWh is estimated by session-time overlap. This is explainable demo logic, but exact energy tariffs require timestamped meter readings (or interval consumption from a smart meter).
4. **No production SLA certification:** local demonstration does not validate 24×7 availability, high availability, disaster recovery, load capacity, security audit or uptime guarantees.
5. **No independent external LLM:** the QA Workbench uses transparent deterministic heuristics; it is not an LLM-generated assessment.
6. **Execution evidence:** execution reports accept separate HTTP/HTTPS screenshot and Playwright trace/report links (up to 20 links per report); the app does not upload or capture these artifacts automatically. Store artifacts in an approved evidence repository and link them from the report.
7. **Concurrency validation:** the application includes row locks, serializable transactions and database constraints, but the supplied environment did not have a running PostgreSQL/Redis service for an end-to-end race test during archive generation. Run a concurrent booking test before the jury demo.
8. **Dependency validation:** this workspace could not retrieve packages during generation because npm registry DNS was unavailable. Static TypeScript syntax checks can be run without installing dependencies; full Nest/Vite compilation and automated test suites must be run on a machine with npm registry access.

## Security notes

- Change the development JWT secrets in `.env` before starting.
- Demo password is public within this project; use it only on the local demo database.
- Do not expose the mock API publicly without HTTPS, strong secrets, secure cookies, reverse-proxy configuration, monitoring and a security review.
- Do not put personal/production data or credentials in the QA Workbench, screenshots or exported JSON.


## Additional cross-cutting features

- Notifications are in-app and persisted in PostgreSQL. Delivery is post-commit and best-effort so a notification database issue does not turn an already-committed booking/session/maintenance operation into a reported business failure. A failed notification write is logged. This is not an email/SMS/push provider integration.
- Audit search is limited to the latest 250 records and is restricted to Administrator and Operations Manager. It is a case-study operational view, not a tamper-proof compliance archive.
- The notification bell refreshes on a polling interval and after network realtime events; it is not a guarantee of push delivery within the three-second charger-status objective. The status channel remains the Socket.io event flow.
