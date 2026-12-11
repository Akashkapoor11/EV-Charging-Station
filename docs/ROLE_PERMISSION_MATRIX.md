# Role and permission matrix

The server is authoritative for permissions. Frontend navigation rules improve usability but do not replace JWT guards, role guards or ownership checks in services.

| Capability | Admin | EV Owner | Station Operator | Maintenance Technician | Operations Manager |
|---|:---:|:---:|:---:|:---:|:---:|
| Register own account | No (seed/admin-created) | Yes | No | No | No |
| View own profile/vehicles | Yes (own profile) | Yes (own profile and vehicles) | No | No | No |
| Create/deactivate users | Yes | No | No | No | No |
| Create/deactivate stations | Yes | No | No | No | No |
| Add chargers / edit safe manual status | Yes | No | Safe status updates | No | No |
| Search stations | Yes | Yes | Yes | Not in navigation | Yes |
| Create booking | No | Yes | No | No | No |
| View all bookings | Yes | Own bookings | Yes | No | Yes |
| Cancel another user's booking | Yes | No | Yes | No | No |
| Start/stop/unplug/pay sessions | Yes (authorized support) | Yes (own session) | Yes (on behalf of owner) | No | No |
| Report charger fault | Yes | Yes | Yes | No | No |
| Assign maintenance technician | Yes | No | Yes | No | No |
| Update maintenance ticket | Yes | No | Yes | Assigned tickets only | No |
| Create/deactivate tariffs | Yes | No | No | No | No |
| View network reports | Yes | No | Yes | No | Yes |
| View personal / assigned dashboard | Network | Personal charging | Network | Assigned maintenance queue | Network |
| Use QA Workbench | Yes | Yes | Yes | Yes | Yes |

## Notes

- Public registration creates only the `EV_OWNER` role. Privileged roles cannot be self-selected on registration.
- Session actions are permitted to the session owner and to Admin/Station Operator roles; a technician does not control billing or charger sessions.
- Report visibility is role-filtered; admin/operator/operations manager can see network-level reporting, EV owners see their own bookings and sessions, and technicians see only their assigned maintenance queue on the dashboard.
- The role matrix documents the intended current implementation; always verify role routes and API behavior in the running environment before presenting.


## Added cross-cutting access controls

- Notifications are always scoped to the authenticated user ID by the backend query. Users cannot submit a target user ID to list or mark notifications.
- The Activity Audit screen and `GET /api/v1/audit` endpoint are restricted to `ADMIN` and `OPERATIONS_MANAGER` using server-side guards.
