import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const checks = [];
const exists = (relative) => fs.existsSync(path.join(root, relative));
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const check = (name, pass, detail = '') => checks.push({ name, pass: Boolean(pass), detail });

const requiredFiles = [
  'README.md', '.env.example', 'docker-compose.yml',
  'backend/prisma/schema.prisma',
  'backend/prisma/migrations/202611290001_init/migration.sql',
  'backend/prisma/migrations/202611300001_notifications/migration.sql',
  'backend/prisma/migrations/202611300002_financial_precision_and_domain_constraints/migration.sql',
  'backend/src/common/utils/station-hours.ts',
  'backend/src/common/utils/station-hours.spec.ts',
  'backend/src/qa/qa.dto.ts',
  'backend/src/qa/qa.service.spec.ts',
  'backend/src/notifications/notifications.controller.ts',
  'backend/src/notifications/notifications.service.ts',
  'backend/src/notifications/notifications.service.spec.ts',
  'backend/src/audit.controller.ts',
  'backend/src/audit.service.spec.ts',
  'backend/prisma/seed.ts',
  'backend/src/bookings/bookings.service.ts',
  'backend/src/sessions/sessions.service.ts',
  'backend/src/sessions/billing.ts',
  'backend/src/auth/auth.service.spec.ts',
  'backend/src/maintenance/maintenance.service.ts',
  'backend/src/maintenance/maintenance.service.spec.ts',
  'backend/src/maintenance/maintenance.module.ts',
  'backend/src/jobs/booking-jobs.service.ts',
  'backend/src/events/charger-events.gateway.ts',
  'frontend/src/pages/QaWorkbenchPage.tsx',
  'frontend/src/pages/AuditPage.tsx',
  'frontend/src/utils/formatDuration.ts',
  'frontend/src/utils/formatDuration.test.ts',
  'frontend/src/utils/bookingDisplay.ts',
  'frontend/src/utils/bookingDisplay.test.ts',
  'frontend/src/features/notifications/NotificationsBell.tsx',
  'backend/Dockerfile', 'frontend/Dockerfile', 'frontend/nginx.conf',
  'infra/docker-compose.production.yml', '.github/workflows/ci.yml', 'CONTRIBUTING.md', 'SECURITY.md',
  'docs/reference/EV_Charging_Network_React_BRD5.pdf',
  'docs/BRD_TRACEABILITY.md', 'docs/ASSUMPTIONS_AND_LIMITATIONS.md',
  'docs/DEMO_SCRIPT.md', 'docs/PRESENTATION_15_MIN.md', 'docs/ROLE_PERMISSION_MATRIX.md', 'docs/TEST_PLAN.md',
  'docs/DEVELOPER_CODE_MAP.md', 'docs/REPOSITORY_FILE_MAP.md', 'docs/DEPLOYMENT.md', 'docs/BUILD_VALIDATION.md', 'docs/FULL_AUDIT_REPORT.md',
  'frontend/public/greenhub-source.zip',
];
for (const file of requiredFiles) check(`Required file: ${file}`, exists(file));

const schema = read('backend/prisma/schema.prisma');
for (const model of ['User', 'Role', 'Vehicle', 'Station', 'Charger', 'Tariff', 'Booking', 'ChargingSession', 'Invoice', 'MaintenanceTicket', 'ChargerStatusHistory', 'AuditLog', 'QAExecution', 'Notification']) {
  check(`Prisma model exists: ${model}`, new RegExp(`model\\s+${model}\\s*\\{`).test(schema));
}
for (const role of ['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'MAINTENANCE_TECHNICIAN', 'OPERATIONS_MANAGER']) {
  check(`Role exists: ${role}`, schema.includes(role));
}

const migration = read('backend/prisma/migrations/202611290001_init/migration.sql');
const notificationMigration = read('backend/prisma/migrations/202611300001_notifications/migration.sql');
const domainMigration = read('backend/prisma/migrations/202611300002_financial_precision_and_domain_constraints/migration.sql');
check('Notification migration creates user-scoped table and indexes', notificationMigration.includes('Notification_userId_fkey') && notificationMigration.includes('Notification_userId_readAt_createdAt_idx'));
check('PostgreSQL btree_gist extension is enabled before exclusion constraint', migration.indexOf('CREATE EXTENSION IF NOT EXISTS btree_gist;') >= 0 && migration.indexOf('CREATE EXTENSION IF NOT EXISTS btree_gist;') < migration.indexOf('Booking_no_overlapping_confirmed_slots'));
check('Exactly one booking exclusion constraint is declared', (migration.match(/Booking_no_overlapping_confirmed_slots/g) || []).length === 1);
check('Connected-session uniqueness guard exists', migration.includes('ChargingSession_one_connected_session_per_charger'));
check('Unresolved maintenance-ticket uniqueness guard exists', migration.includes('MaintenanceTicket_one_open_ticket_per_charger'));
check('Booking window check exists', migration.includes('Booking_valid_window_check'));

const bookingService = read('backend/src/bookings/bookings.service.ts');
check('Booking service uses serializable isolation', bookingService.includes('TransactionIsolationLevel.Serializable'));
check('Booking service serializes the per-owner upcoming-booking limit', bookingService.includes('FOR UPDATE') && bookingService.includes('upcoming >= 2'));
check('Booking service requires an effective tariff at the selected slot start', bookingService.includes('No tariff is configured for the selected booking start time'));
check('Booking service enforces station-local opening hours', bookingService.includes('isWithinStationHours(startAt, endAt'));
check('Booking service locks charger row', bookingService.includes('FOR UPDATE'));
check('Booking service enforces two upcoming bookings', bookingService.includes('upcoming >= 2'));
check('Booking service rejects incompatible connector types', bookingService.includes('Connector mismatch'));
check('Booking service checks overlapping confirmed reservations', bookingService.includes('startAt: { lt: endAt }') && bookingService.includes('endAt: { gt: startAt }'));
check('Rescheduling rechecks charger health, vehicle compatibility, station hours and tariff', bookingService.includes('Faulty or under-maintenance chargers cannot be rescheduled') && bookingService.includes('vehicle is no longer active') && bookingService.includes('No tariff is configured for the rescheduled start time'));

const billing = read('backend/src/sessions/billing.ts');
check('Billing uses station-local IANA timezone conversion', billing.includes('Intl.DateTimeFormat') && billing.includes('timeZone'));
check('Billing enforces 10-minute idle grace', billing.includes('connectedMinutes - 10'));
check('Billing handles peak intervals that cross midnight', billing.includes('endMinute <= startMinute ? DAY_MS : 0'));
check('Billing rejects negative/non-finite energy', billing.includes('Number.isFinite(energyKwh)') && billing.includes('energyKwh < 0'));
check('Billing validates finite non-negative tariff rates and unambiguous peak windows', billing.includes('Tariff rates must be finite, non-negative numbers') && billing.includes('Peak-hour start and end must differ'));
check('Idle-fee helper rejects invalid or reverse-ordered timestamps', billing.includes('Disconnect time must be on or after a valid session completion time'));

const jobs = read('backend/src/jobs/booking-jobs.service.ts');
check('No-show jobs include durable database reconciliation', jobs.includes('reconcileBookingState') && jobs.includes('findAndMarkOverdue') && jobs.includes('activateDueBookings'));
check('Booking activation job is scheduled at slot start', jobs.includes('activate-booking') && jobs.includes('scheduleBookingJobs'));
check('No-show grace period is exactly 15 minutes', jobs.includes('15 * 60 * 1000'));
check('Delayed job recreation is attempted after startup/recovery', jobs.includes('ensurePendingBookingJobs'));

const sessionService = read('backend/src/sessions/sessions.service.ts');
check('Session start accepts booking reference or walk-in details', sessionService.includes('bookingRef') && sessionService.includes('walk-in'));
check('Authentication refresh rotation uses compare-and-swap and has dedicated tests', read('backend/src/auth/auth.service.ts').includes('updateMany') && read('backend/src/auth/auth.service.ts').includes('already been rotated') && read('backend/src/auth/auth.service.spec.ts').includes('compare-and-swap'));
check('Session start validates the 15-minute booking start window and slot end', sessionService.includes('latestExclusive') && sessionService.includes('now >= booking.endAt'));
check('Session start requires an effective station tariff', sessionService.includes('no active tariff is configured for this station'));
check('Booked session start reconciles a late activation job under the charger lock', sessionService.includes('reservation state reconciled'));
check('Session start protects against an occupied charger', sessionService.includes('active session or a connected vehicle'));
check('Payment transition is guarded by conditional UNPAID update', sessionService.includes('updateMany') && sessionService.includes("paymentStatus: 'UNPAID'"));
check('Invoice requires disconnect before payment', sessionService.includes('Disconnect the vehicle first'));
check('Idle-fee invoice total uses fixed-precision Decimal arithmetic', sessionService.includes('new Prisma.Decimal(freshSession.invoice.energyCharges)') && sessionService.includes('exactIdleFee') && sessionService.includes('ROUND_HALF_UP'));
check('Charger fault state is preserved during stop/unplug', sessionService.includes('activeTicket') && sessionService.includes('UNDER_MAINTENANCE'));

const maintenanceService = read('backend/src/maintenance/maintenance.service.ts');
check('Technician assignment moves an unoccupied charger to Under Maintenance', maintenanceService.includes('Technician assigned; charger moved under maintenance') && maintenanceService.includes('TicketStatus.IN_PROGRESS'));
check('Maintenance preserves a Faulty status while a vehicle remains connected', maintenanceService.includes('connectedSession ? ChargerStatus.FAULTY : ChargerStatus.UNDER_MAINTENANCE'));
check('Fault reporting cancels unstarted bookings and notifies affected EV owners', maintenanceService.includes('session: { is: null }') && maintenanceService.includes('CANCELLED') && maintenanceService.includes('cancelled due to charger fault') && maintenanceService.includes('removeBookingJobs'));
check('Fault report workflow has dedicated service tests', read('backend/src/maintenance/maintenance.service.spec.ts').includes('marks the charger faulty') && read('backend/src/maintenance/maintenance.service.spec.ts').includes('rejects a duplicate unresolved ticket'));
check('Maintenance module reuses the single BookingJobs provider', read('backend/src/maintenance/maintenance.module.ts').includes('BookingsModule') && read('backend/src/bookings/bookings.module.ts').includes('exports: [BookingsService, BookingJobsService]'));
check('Faulty and Under Maintenance status cannot bypass the maintenance-ticket workflow', read('backend/src/stations/stations.service.ts').includes('Report or assign a maintenance ticket') && !read('frontend/src/pages/StationsPage.tsx').includes('MenuItem value="FAULTY"'));

const reports = read('backend/src/reports/reports.service.ts');
check('Utilization counts active and completed sessions', reports.includes("in: ['IN_PROGRESS', 'COMPLETED']"));
check('Utilization reports four station-local dayparts', reports.includes('byTimeOfDay') && reports.includes('NIGHT') && reports.includes('MORNING') && reports.includes('AFTERNOON') && reports.includes('EVENING'));
check('Fault reports calculate current and historical downtime', reports.includes('openDowntimeMinutes') && reports.includes('totalDowntimeMinutes'));

const gateway = read('backend/src/events/charger-events.gateway.ts');
check('Socket gateway authenticates JWT on connection', gateway.includes('verifyAsync') && gateway.includes('realtime:error'));
check('Socket room subscriptions are role restricted', gateway.includes('staffRoles.includes(user.roleCode)'));
check('Network-wide socket event contains limited invalidation data', gateway.includes('network:session-changed') && gateway.includes('type: data.type || data.status'));
const realtime = read('frontend/src/app/useRealtime.ts');
check('Frontend subscribes to authenticated real-time events', realtime.includes('socket.io-client') && realtime.includes('network:status-changed') && realtime.includes('network:session-changed'));

const tariffService = read('backend/src/tariffs/tariffs.service.ts');
check('Tariff periods are closed at next effective date', tariffService.includes('effectiveTo: effectiveFrom'));
check('Cancelling future tariff restores prior schedule', tariffService.includes('if (isFuture)') && tariffService.includes('effectiveTo: next?.effectiveFrom ?? null'));
const reportsPage = read('frontend/src/pages/ReportsPage.tsx');
check('Frontend renders utilization by time of day', reportsPage.includes('Utilization by time of day'));
check('Frontend displays fault downtime metrics', reportsPage.includes('totalDowntimeMinutes') && reportsPage.includes('openDowntimeMinutes'));

const notificationService = read('backend/src/notifications/notifications.service.ts');
check('Notification list is scoped to authenticated user', notificationService.includes('where: { userId, ...(unreadOnly ? { readAt: null } : {}) }'));
check('Notification mark-read is scoped to both notification and owner', notificationService.includes('where: { id: notificationId, userId, readAt: null }'));
check('Notification post-commit failures are logged without throwing', notificationService.includes('this.logger.error') && notificationService.includes('return null'));
const notificationFrontend = read('frontend/src/features/notifications/NotificationsBell.tsx');
check('Frontend notification center reads and marks messages', notificationFrontend.includes('/notifications') && notificationFrontend.includes('/read-all') && notificationFrontend.includes('refetchInterval'));
const auditController = read('backend/src/audit.controller.ts');
check('Audit endpoint is role-restricted to Admin and Operations Manager', auditController.includes('RoleCode.ADMIN') && auditController.includes('RoleCode.OPERATIONS_MANAGER'));
check('Audit UI is included in role-aware app navigation', read('frontend/src/App.tsx').includes('path="audit"') && read('frontend/src/layout/AppShell.tsx').includes('Activity audit'));
check('Repository is split into frontend and backend top-level folders', exists('frontend/src') && exists('backend/src') && !exists('apps'));
const rootManifest = JSON.parse(read('package.json'));
check('npm workspaces point to frontend and backend', rootManifest.workspaces?.includes('frontend') && rootManifest.workspaces?.includes('backend') && !rootManifest.workspaces?.includes('apps/api'));
check('Frontend and backend have independent workspace names', JSON.parse(read('frontend/package.json')).name === '@greenhub/frontend' && JSON.parse(read('backend/package.json')).name === '@greenhub/backend');
const qa = read('backend/src/qa/qa.service.ts');
for (const phrase of ['Positive', 'Negative', 'Boundary', 'Validation', 'Null / blank', 'Special characters']) check(`QA test-data/scenario capability: ${phrase}`, qa.includes(phrase));
check('QA workbench flags possible contradictions', qa.includes('Contradiction candidate'));
check('QA execution report stores authenticated creator', qa.includes('createdById: actorId'));
check('QA execution summaries enforce coherent status and non-empty non-negative result counts', qa.includes('PASS requires at least one passed test') && qa.includes('FAIL requires at least one failed test') && qa.includes('MIXED requires results in at least two outcome categories'));
check('QA evidence accepts only HTTP/HTTPS and stores screenshot/trace links', qa.includes('Evidence links must use HTTP or HTTPS') && read('backend/src/qa/qa.dto.ts').includes("'SCREENSHOT', 'TRACE'"));
check('QA UI captures screenshot and Playwright trace evidence URLs', read('frontend/src/pages/QaWorkbenchPage.tsx').includes('Screenshot evidence URL') && read('frontend/src/pages/QaWorkbenchPage.tsx').includes('Playwright trace / report URL'));
check('QA evidence DTO validates nested artifact type, URL and maximum count', read('backend/src/qa/qa.dto.ts').includes('ValidateNested') && read('backend/src/qa/qa.dto.ts').includes('ArrayMaxSize(20)'));
check('QA generated date vectors are relative to execution time', qa.includes('Date.now()') && !qa.includes('2026-12-03'));
check('Section 12 source export is wired in QA workbench', read('frontend/src/pages/QaWorkbenchPage.tsx').includes('greenhub-source.zip'));

const apiPackage = JSON.parse(read('backend/package.json'));
for (const dependency of ['@nestjs/websockets', '@nestjs/platform-socket.io', 'socket.io', 'express']) {
  check(`API direct dependency declared: ${dependency}`, Boolean(apiPackage.dependencies?.[dependency]));
}
const packageJson = JSON.parse(read('package.json'));
const expectedVerifier = 'node scripts/verify-project.mjs && node scripts/check-typescript-syntax.mjs && node scripts/check-local-imports.mjs && node scripts/check-dependencies.mjs && node scripts/check-config-syntax.mjs && node scripts/run-pure-logic-checks.mjs';
check('Node.js 22+ engine is declared', packageJson.engines?.node?.includes('22'));
check('Source verifier command is declared', packageJson.scripts?.['verify:source'] === expectedVerifier);
check('Repository release is consistent across root and workspaces', packageJson.version === '1.3.0' && JSON.parse(read('backend/package.json')).version === packageJson.version && JSON.parse(read('frontend/package.json')).version === packageJson.version);
check('Reproducible source export command is declared', packageJson.scripts?.['export:source'] === 'node scripts/export-source.mjs');
check('Role-based frontend routes match the operational route matrix', read('frontend/src/App.tsx').includes("roles={['ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'OPERATIONS_MANAGER']}"));
check('Authenticated user role is typed from Prisma RoleCode', read('backend/src/common/decorators/current-user.decorator.ts').includes("import type { RoleCode } from '@prisma/client'") && read('backend/src/common/decorators/current-user.decorator.ts').includes('roleCode: RoleCode'));
check('Deployment guide documents TLS and secure-cookie assumptions', read('docs/DEPLOYMENT.md').includes('COOKIE_SECURE=true') && read('docs/DEPLOYMENT.md').includes('TLS-enabled reverse proxy'));
check('Technician dashboard uses assigned maintenance data instead of restricted network reports', read('frontend/src/pages/DashboardPage.tsx').includes('enabled: technician') && read('frontend/src/pages/DashboardPage.tsx').includes('Assigned repair queue'));
check('Frontend production build runs TypeScript check before Vite', JSON.parse(read('frontend/package.json')).scripts?.build === 'tsc --noEmit && vite build');
check('Backend container runs as non-root and prunes development dependencies', read('backend/Dockerfile').includes('USER node') && read('backend/Dockerfile').includes('npm prune --omit=dev'));
check('Prisma CLI is available to apply migrations in the backend runtime image', Boolean(JSON.parse(read('backend/package.json')).dependencies?.prisma));
check('Tariff and invoice monetary fields use fixed-precision Decimal in Prisma', schema.includes('baseRatePerKwh    Decimal') && schema.includes('totalAmount       Decimal'));
check('Financial/domain migration converts monetary columns and adds non-negative checks', domainMigration.includes('TYPE DECIMAL(14,2)') && domainMigration.includes('Tariff_rates_nonnegative') && domainMigration.includes('Invoice_amounts_nonnegative'));
check('Frontend Docker build is isolated from backend workspace', read('frontend/Dockerfile').includes('COPY frontend/package.json') && !read('frontend/Dockerfile').includes('COPY backend'));
const sourceExporter = read('scripts/export-source.mjs');
check('Source export explicitly allowlists only environment example files', sourceExporter.includes("'.env.example'") && sourceExporter.includes("'infra/.env.production.example'") && sourceExporter.includes('allowedEnvironmentExamples.has(normalized)'));
check('Source export excludes secrets, dependency/build folders and its own archive', sourceExporter.includes('excludedDirectories') && sourceExporter.includes('normalized === outputRelative') && sourceExporter.includes('entry.isSymbolicLink()') && !sourceExporter.includes('archive.glob'));
check('Git attributes normalize text line endings', exists('.gitattributes') && read('.gitattributes').includes('eol=lf'));
check('Production deployment Compose example exists', exists('infra/docker-compose.production.yml'));
for (const file of ['scripts/check-local-imports.mjs', 'scripts/check-dependencies.mjs', 'scripts/check-config-syntax.mjs', 'scripts/run-pure-logic-checks.mjs']) check(`Audit script included: ${file}`, exists(file));


const vehicleService = read('backend/src/vehicles/vehicles.service.ts');
check('Vehicle deactivation locks the vehicle row and is transactional', vehicleService.includes('this.prisma.$transaction') && vehicleService.includes('SELECT id FROM \"Vehicle\" WHERE id = ${id} FOR UPDATE'));
check('Vehicle deactivation blocks unexpired confirmed bookings and connected sessions', vehicleService.includes("endAt: { gt: new Date() }") && vehicleService.includes('Disconnect the vehicle from its charger'));
check('Vehicle deactivation has dedicated success and conflict tests', exists('backend/src/vehicles/vehicles.service.spec.ts'));
check('Session start and booking creation lock vehicle rows against deactivation', sessionService.includes('Vehicle\" WHERE id = ${vehicleId} FOR UPDATE') && bookingService.includes('Vehicle\" WHERE id = ${dto.vehicleId} FOR UPDATE'));
check('Customer invoice payment is role and ownership restricted in API and UI', sessionService.includes('Only the EV owner can pay this invoice') && read('backend/src/sessions/sessions.controller.ts').includes("@Post(':id/pay') @Roles(RoleCode.EV_OWNER)") && read('frontend/src/pages/SessionsPage.tsx').includes('owner && session.disconnectedAt'));
check('Invoice payment authorization has dedicated service tests', exists('backend/src/sessions/sessions.service.spec.ts'));
check('Charging-session UI displays elapsed/completed charging duration', read('frontend/src/pages/SessionsPage.tsx').includes('Duration {formatDuration(') && exists('frontend/src/utils/formatDuration.test.ts'));
check('Booking UI uses slot-booking eligibility while walk-in UI requires immediate availability', read('frontend/src/pages/BookingsPage.tsx').includes('isChargerSelectableForBooking(c)') && read('frontend/src/pages/SessionsPage.tsx').includes('filter(isChargerAvailableForWalkIn)'));
check('Station API exposes connected-session state to prevent stale-availability UI', read('backend/src/stations/stations.service.ts').includes('hasConnectedSession: connectedSessionChargerIds.has(charger.id)') && read('frontend/src/types/domain.ts').includes('hasConnectedSession?: boolean'));
check('Station availability projection has unit tests for reserved, connected and faulted charger states', read('backend/src/stations/stations.service.spec.ts').includes('hasConnectedSession: true') && read('backend/src/stations/stations.service.spec.ts').includes('ChargerStatus.FAULTY'));
check('Booking eligibility allows future reservations outside an existing reservation but rejects connected/faulted chargers', read('frontend/src/utils/bookingDisplay.ts').includes("'CHARGING'") && read('frontend/src/utils/bookingDisplay.ts').includes('!charger.hasConnectedSession'));
check('Booking UI offers only connectors compatible with the selected vehicle', read('frontend/src/pages/BookingsPage.tsx').includes('c.connectorType.toLowerCase() === selectedVehicle.connectorType.toLowerCase()'));
check('Upcoming booking indicator matches API start-time semantics', read('frontend/src/pages/BookingsPage.tsx').includes('countUpcomingConfirmedBookings(rows)') && read('frontend/src/utils/bookingDisplay.ts').includes('startMs > nowMs'));
check('Premium UI design system documents palette, layout and accessibility', exists('docs/UI_DESIGN_SYSTEM.md') && read('docs/UI_DESIGN_SYSTEM.md').includes('Reduced-motion') && read('frontend/src/theme/theme.ts').includes("const forest = '#116B4F'"));
check('Application shell uses grouped, role-aware navigation and mobile drawer', read('frontend/src/layout/AppShell.tsx').includes('Network operations') && read('frontend/src/layout/AppShell.tsx').includes('aria-label="Open navigation"'));
check('Dashboard uses role-specific hero panels and operational visual hierarchy', read('frontend/src/pages/DashboardPage.tsx').includes('NETWORK COMMAND CENTER') && read('frontend/src/pages/DashboardPage.tsx').includes('Your upcoming reservations') && read('frontend/src/pages/DashboardPage.tsx').includes('Charger availability'));
check('Station directory surfaces live availability metrics and map-first discovery', read('frontend/src/pages/StationsPage.tsx').includes('Stations in view') && read('frontend/src/pages/StationsPage.tsx').includes('Network map') && read('frontend/src/pages/StationsPage.tsx').includes('gh-card-hover'));
check('Login demo workspaces are keyboard-accessible buttons', read('frontend/src/pages/LoginPage.tsx').includes('Button fullWidth color="inherit"') && read('frontend/src/pages/LoginPage.tsx').includes('DEMO WORKSPACES'));
check('Desktop dashboard design reference exists and is labelled illustrative', exists('docs/ui-previews/dashboard-desktop.png') && read('docs/UI_DESIGN_SYSTEM.md').includes('illustrative placeholders'));
check('Responsive mobile navigation has an end-to-end smoke test', read('frontend/e2e/smoke.spec.ts').includes('mobile navigation opens and routes to charging stations'));

const failed = checks.filter((item) => !item.pass);
console.log(`\nGreenHub source verification: ${checks.length - failed.length}/${checks.length} checks passed`);
for (const item of checks) console.log(`${item.pass ? 'PASS' : 'FAIL'}  ${item.name}${item.detail ? ` — ${item.detail}` : ''}`);
if (failed.length) process.exitCode = 1;
