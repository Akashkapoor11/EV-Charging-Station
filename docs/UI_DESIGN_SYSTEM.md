# Green Mobility Charge Hub — UI Design System

**Release:** 1.3.0  
**Scope:** Frontend presentation and interaction design for the React + TypeScript application.

## 1. Product design direction

Green Mobility Charge Hub is both a driver-facing charging product and an operations workspace. The interface therefore uses two complementary principles:

- **Operational clarity:** network staff need to scan charger state, booking status, faults, sessions and financial measures quickly.
- **Low-friction driver journeys:** EV owners need a straightforward path from vehicle compatibility to station discovery, slot selection, session monitoring and invoice review.

The primary visual direction is a premium, restrained energy-network console: deep forest-green navigation, neutral workspace surfaces, crisp white cards, and a controlled electric-lime accent for primary actions. Green communicates the product category, but status meaning is not conveyed by color alone; labels and counts remain visible.

## 2. External design research reviewed

The implementation uses general design patterns observed in these public references. It does not copy their proprietary assets or screen layouts:

- [EV Charging Admin Dashboard — Dribbble](https://dribbble.com/shots/27081721-EV-Charging-Admin-Dashboard-UI-Design): modular KPI hierarchy, clear operational summaries, restrained neutral surfaces and green/blue accent use.
- [EV Charging Station Booking Dashboard — Dribbble](https://dribbble.com/shots/25367727-EV-Charging-Station-Booking-Web-Application-Dashboard): a direct booking journey and low-distraction status presentation.
- [Voltway EV Charging Finder — itcroc](https://itcroc.com/work/voltway-ev-charging-app-design/): map-led discovery, comparable station cards and a focused active-session view.
- [EV Charging Management Dashboard — Extrawest](https://dribbble.com/shots/23257852-Design-for-EV-Charging-Management-Dashboard): station/charger state visibility and an operator-oriented back-office pattern.
- [EVTrip Map Redesign — Purrweb](https://www.purrweb.com/portfolio/evtrip/): reducing unnecessary steps in the station-finding journey.

These references inform broad UX principles only. All product copy, application behavior and data bindings remain specific to the Green Mobility Charge Hub BRD and implementation.

## 3. Design tokens

| Token | Value | Use |
|---|---|---|
| Forest | `#116B4F` | Primary actions and key active states |
| Deep forest | `#0B241B` | Navigation shell |
| Ink | `#142A22` | Primary text |
| Workspace canvas | `#F3F6F3` | Main page background |
| Surface | `#FFFFFF` | Cards and dialogs |
| Border | `#E5ECE7` | Subtle separation |
| Electric lime | `#B7EF79` | High-attention action accent |
| Success | `#16845B` | Available/resolved/positive state |
| Warning | `#B7791F` | Reserved/pending/attention state |
| Error | `#C4544E` | Fault/failed state |
| Info | `#3977A8` | Charging/informational state |

Typography uses Inter with system fallbacks, plus a compact display hierarchy for page titles, numbers and navigation. Body text favors readable 11–14 px supporting text and 15–16 px primary content, with larger page headings.

## 4. Layout and hierarchy

### Application shell

- 264 px desktop navigation rail with grouped sections: Workspace, Network operations, My mobility, and Insights & control.
- Persistent connection state for the authenticated Socket.io channel.
- Sticky, translucent top bar containing page context, date, synchronization state, notification access and account menu.
- Mobile navigation uses a temporary drawer; content uses a single-column flow.

### Dashboard

- Role-specific hero copy and actions for network staff, EV owners and technicians.
- Four high-signal KPI cards with a consistent icon, value and explanation hierarchy.
- Network dashboards pair revenue performance with charger-state distribution, then show booking lifecycle totals.
- EV-owner dashboards prioritize upcoming reservations and completed energy footprint.
- Technician dashboards prioritize assigned repair work and the controlled repair lifecycle.

### Station directory

- Summary cards report stations in the current result set, available chargers and other charger states.
- Search and connector filters remain above the map.
- The map uses the configured station coordinates and OpenStreetMap tiles.
- Station cards show address, status, connector type, power rating and authorized staff actions.

### Other route-level pages

The shared MUI theme, `PageHeader`, card surfaces, data-grid styles and status components keep bookings, sessions, maintenance, reports, audit, administration and QA Workbench visually consistent without changing the underlying API contracts.

## 5. Interaction and accessibility

- Navigation controls retain descriptive text labels; icons are supplementary.
- The active route uses a persistent background and indicator, not color alone.
- Status chips preserve readable text labels (Available, Reserved, Charging, Faulty, Under Maintenance, and workflow states).
- Buttons have a minimum 40 px height and clear contained/outlined hierarchy.
- Forms retain labels, helper text and validation messages.
- Cards use subtle elevation; hover movement is limited and non-essential.
- Reduced-motion preferences disable nonessential transitions.
- Map attribution remains visible as required by OpenStreetMap tile usage.

## 6. Data integrity in presentation

The dashboard and station pages render values returned from the API. The UI does not fabricate production metrics or infer station uptime from unprovided telemetry. The screenshot in `ui-previews/dashboard-desktop.png` is a visual layout reference only; its sample figures are illustrative placeholders and are not live API data or a screenshot of the running React application.

## 7. Browser validation status

The React source has passed the repository's TypeScript/TSX transpile-syntax, local-import and dependency-declaration checks after this UI refresh. A live Vite/React browser session, responsive interaction test and Playwright execution remain pending because workspace dependencies are not installed in this environment and the npm registry was unavailable during this run. Run `npm install`, `npm run build`, `npm test` and `npm run test:e2e` on the development PC before presenting.
