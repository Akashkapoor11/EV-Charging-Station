# 15-minute presentation structure

| Time | Segment | What to communicate |
|---|---|---|
| 0:00–1:00 | Problem / vision | Fragmented charger visibility, booking conflicts, opaque billing and maintenance downtime |
| 1:00–2:30 | Architecture | React/NestJS/PostgreSQL/Redis/BullMQ/Socket.io and data boundaries |
| 2:30–8:30 | Live workflow | Vehicle → station discovery → booking → session → invoice → unplug/payment |
| 8:30–10:30 | Engineering deep dive | PostgreSQL overlap exclusion, charger row lock, 2-booking cap, no-show worker and reconciliation |
| 10:30–12:00 | Operations | Fault ticket, technician assignment, safe reactivation, dashboards/reports |
| 12:00–13:00 | Quality / security | Test plan, JWT/refresh cookie, RBAC and audit log; mention the isolated QA Workbench only as an additional Section 12 interpretation |
| 13:00–14:15 | Assumptions and limits | Simulated meter/payment, tariff assumptions, synthetic data, Section 12 mismatch |
| 14:15–15:00 | Close | Outcomes, next steps for real charger/payment integration |

## Presentation discipline

- Start with the running system, not a long slide deck.
- Explain only features that are implemented and tested on the presentation machine.
- State clearly that demo stations, accounts, bookings and tariffs are synthetic.
- Explain the uniform kWh proration limitation; do not claim exact interval metering.
- Be explicit that mock payment and charging telemetry are simulations.
- Do not call the app production-ready or claim guaranteed three-second latency without measuring it.
- Keep the EV Charging product as the main story. The QA Workbench exists because Section 12 conflicts with the EV BRD; show it only if TCS confirms that deliverable or asks about it.
