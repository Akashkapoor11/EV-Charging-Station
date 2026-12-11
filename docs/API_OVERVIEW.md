# API overview

Base path: `http://localhost:4000/api/v1`  
Interactive documentation: `http://localhost:4000/docs`  
All resource endpoints except health and authentication entry points require a valid access JWT.

| Method | Endpoint | Purpose / access |
|---|---|---|
| GET | `/health` | Health/status check |
| POST | `/auth/register` | Register EV owner |
| POST | `/auth/login` | Login and issue access token + HttpOnly refresh cookie |
| POST | `/auth/refresh` | Rotate refresh cookie and issue new access token |
| POST | `/auth/logout` | Revoke refresh session |
| GET | `/auth/me` | Current account |
| GET/POST | `/vehicles` | List/create own vehicles |
| DELETE | `/vehicles/:id` | Deactivate own vehicle |
| GET | `/stations` | Search by `city`, `connectorType`, `availableOnly` |
| GET | `/stations/:id` | Station details, chargers and current tariff |
| POST | `/stations` | Admin creates station |
| PATCH | `/stations/:id/deactivate` | Admin deactivates station when no outstanding occupancy/bookings |
| POST | `/stations/:id/chargers` | Admin adds charger |
| PATCH | `/chargers/:id/status` | Admin/operator changes safe manual status |
| GET/POST | `/bookings` | List visible bookings / create booking |
| PATCH | `/bookings/:id/cancel` | Cancel eligible future booking |
| PATCH | `/bookings/:id/reschedule` | Reschedule own future booking |
| GET | `/sessions` | List sessions visible to role |
| GET | `/sessions/:id` | Session detail and invoice |
| POST | `/sessions/start` | Start by booking reference or approved walk-in payload |
| POST | `/sessions/:id/stop` | Stop session and create invoice from meter reading |
| POST | `/sessions/:id/unplug` | Finalize idle fee and release physical charger occupancy |
| POST | `/sessions/:id/pay` | Mark mock payment complete after unplug |
| GET | `/maintenance` | List tickets visible to role |
| GET | `/maintenance/technicians` | Admin/operator technician list |
| POST | `/maintenance` | Report fault |
| PATCH | `/maintenance/:id/assign` | Admin/operator assigns technician |
| PATCH | `/maintenance/:id/status` | Authorized ticket transition |
| GET/POST | `/tariffs/:stationId` | List/create tariffs (admin writes) |
| PATCH | `/tariffs/:id/deactivate` | Admin deactivates tariff |
| GET | `/reports/dashboard` | KPI totals and daily activity |
| GET | `/reports/utilization` | Station utilization |
| GET | `/reports/revenue` | Revenue/energy by station |
| GET | `/reports/faults` | Open fault and downtime view |
| GET | `/reports/bookings` | Booking status counts and recent items |
| POST | `/qa/analyze` | Deterministic requirement gap analysis |
| POST | `/qa/scenarios` | Test scenario generation |
| GET | `/qa/test-data` | Synthetic test-data vectors |
| POST | `/qa/executions` | Save execution report |
| GET | `/qa/executions` | Current user's report history (admin sees all) |

## Real-time events

Authenticated Socket.io clients connect to namespace `/realtime` using `auth: { token }`.

- `network:status-changed` — charger/network status changed; web client invalidates station/dashboard/report queries.
- `network:session-changed` — session/booking changed; web client invalidates session/booking/dashboard queries.
- `charger:status` — station-room charger event.
- `session:updated` — station-room session event.

The browser treats these events as invalidation signals and re-reads the REST API; event payloads are not the authoritative record.
