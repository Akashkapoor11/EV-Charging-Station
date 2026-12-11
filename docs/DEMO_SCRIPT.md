# Local demo script

## Before the presentation

- Run `docker compose up -d`, `npm run db:generate`, `npm run db:deploy`, `npm run db:seed`, `npm run dev`.
- Check the web page, API health URL and Swagger UI.
- Keep one browser profile per role or sign out fully between roles.
- Copy the owner2 booking reference printed by the seed command. It is designed to start about one minute after seeding; for a calmer live demo, create a new future booking instead.
- Have a fallback booking already prepared. Never rely on a one-minute countdown if the presentation starts late.
- Keep the source repository and `docs/` open in VS Code for technical questions.

## Recommended end-to-end story

1. **Open as EV owner:** show a vehicle and its CCS2 connector profile.
2. **Find a charger:** filter stations by city/connector and explain that the UI's availability is only a discovery hint; the API revalidates everything.
3. **Book a slot:** choose a compatible charger and time range. Show the generated booking reference.
4. **Explain the hard part:** point to `BookingsService.create`, charger-row locking, the two-upcoming cap, overlap query, serializable transaction and PostgreSQL exclusion constraint.
5. **Start charging:** use the booking reference. Charger changes to Charging and the realtime event refreshes connected screens.
6. **Stop:** enter a simulated kWh reading. Show session completion and invoice calculation, including station-local peak window.
7. **Unplug:** explain the 10-minute grace period, show idle fee calculation, then pay using the mock payment service.
8. **Report a fault:** log in as operator, report a charger fault and show it becomes unavailable.
9. **Resolve maintenance:** assign a technician and progress Open → In Progress → Resolved. Show safe charger reactivation.
10. **Show reports:** revenue, utilization by time of day, fault/downtime and booking views.
11. **Optional Section 12 demonstration:** show the isolated QA Workbench only if the organizers confirm that the unrelated test-generation deliverables are intentional, or if the jury asks about Section 12.

## Technical questions to prepare for

- Why use a database exclusion constraint in addition to an API overlap query?
- Why use serializable transaction isolation and lock a charger row?
- How does the 15-minute no-show job survive a Redis job being missed? (Explain reconciliation.)
- Why do you keep the charger occupied after the session is stopped? (To measure the post-charge idle interval until unplug.)
- Why is mock payment only allowed after unplug?
- How is a peak-hour tariff calculated? What accuracy limitation exists without interval meter data?
- What prevents a technician from changing an unassigned ticket?
- Why do Socket.io events invalidate TanStack Query rather than carry all authoritative data?
- What does the QA Workbench do, and why is it deterministic rather than an LLM?
- Which records are synthetic and which values are assumptions?


## Additional product capabilities

After the primary EV charging flow, briefly show the notification bell: a booking/session/maintenance lifecycle event appears in the signed-in user's feed, can be marked read, and is scoped to that account. Then sign in as Admin or Operations Manager and show the Activity Audit screen with entity/action filtering. Sign in as an EV Owner and verify that the audit navigation/API is not available to that role.
