-- Initial GreenHub relational schema. Generated to match prisma/schema.prisma.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TYPE "RoleCode" AS ENUM ('ADMIN', 'EV_OWNER', 'STATION_OPERATOR', 'MAINTENANCE_TECHNICIAN', 'OPERATIONS_MANAGER');
CREATE TYPE "ChargerStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'CHARGING', 'FAULTY', 'UNDER_MAINTENANCE');
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED', 'NO_SHOW', 'COMPLETED');
CREATE TYPE "SessionStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE "InvoiceStatus" AS ENUM ('UNPAID', 'PAID', 'VOID');
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

CREATE TABLE "Role" (
  "code" "RoleCode" NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Role_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "passwordHash" TEXT NOT NULL,
  "roleCode" "RoleCode" NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "refreshTokenHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "User_roleCode_fkey" FOREIGN KEY ("roleCode") REFERENCES "Role"("code") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_roleCode_isActive_idx" ON "User"("roleCode", "isActive");

CREATE TABLE "Vehicle" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "registrationNo" TEXT NOT NULL,
  "make" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "connectorType" TEXT NOT NULL,
  "batteryCapacityKwh" DOUBLE PRECISION NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Vehicle_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Vehicle_registrationNo_key" ON "Vehicle"("registrationNo");
CREATE INDEX "Vehicle_ownerId_idx" ON "Vehicle"("ownerId");
CREATE INDEX "Vehicle_connectorType_idx" ON "Vehicle"("connectorType");

CREATE TABLE "Station" (
  "id" TEXT NOT NULL,
  "stationCode" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "country" TEXT NOT NULL DEFAULT 'India',
  "timeZone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  "latitude" DOUBLE PRECISION NOT NULL,
  "longitude" DOUBLE PRECISION NOT NULL,
  "openingTime" TEXT NOT NULL DEFAULT '00:00',
  "closingTime" TEXT NOT NULL DEFAULT '23:59',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Station_stationCode_key" ON "Station"("stationCode");
CREATE INDEX "Station_city_isActive_idx" ON "Station"("city", "isActive");

CREATE TABLE "Charger" (
  "id" TEXT NOT NULL,
  "chargerCode" TEXT NOT NULL,
  "stationId" TEXT NOT NULL,
  "connectorType" TEXT NOT NULL,
  "powerKw" DOUBLE PRECISION NOT NULL,
  "status" "ChargerStatus" NOT NULL DEFAULT 'AVAILABLE',
  "statusUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Charger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Charger_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Charger_chargerCode_key" ON "Charger"("chargerCode");
CREATE INDEX "Charger_stationId_status_idx" ON "Charger"("stationId", "status");
CREATE INDEX "Charger_connectorType_status_idx" ON "Charger"("connectorType", "status");

CREATE TABLE "Tariff" (
  "id" TEXT NOT NULL,
  "stationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "baseRatePerKwh" DOUBLE PRECISION NOT NULL,
  "peakRatePerKwh" DOUBLE PRECISION NOT NULL,
  "peakStartTime" TEXT NOT NULL DEFAULT '18:00',
  "peakEndTime" TEXT NOT NULL DEFAULT '22:00',
  "idleFeePerMinute" DOUBLE PRECISION NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effectiveTo" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Tariff_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Tariff_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "Tariff_stationId_isActive_effectiveFrom_idx" ON "Tariff"("stationId", "isActive", "effectiveFrom");

CREATE TABLE "Booking" (
  "id" TEXT NOT NULL,
  "bookingRef" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "vehicleId" TEXT NOT NULL,
  "stationId" TEXT NOT NULL,
  "chargerId" TEXT NOT NULL,
  "startAt" TIMESTAMP(3) NOT NULL,
  "endAt" TIMESTAMP(3) NOT NULL,
  "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
  "cancellationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Booking_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Booking_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Booking_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Booking_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Booking_chargerId_fkey" FOREIGN KEY ("chargerId") REFERENCES "Charger"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Booking_bookingRef_key" ON "Booking"("bookingRef");
CREATE INDEX "Booking_chargerId_status_startAt_endAt_idx" ON "Booking"("chargerId", "status", "startAt", "endAt");
CREATE INDEX "Booking_userId_status_startAt_idx" ON "Booking"("userId", "status", "startAt");
CREATE INDEX "Booking_stationId_startAt_idx" ON "Booking"("stationId", "startAt");

CREATE TABLE "ChargingSession" (
  "id" TEXT NOT NULL,
  "sessionRef" TEXT NOT NULL,
  "bookingId" TEXT,
  "userId" TEXT NOT NULL,
  "vehicleId" TEXT NOT NULL,
  "stationId" TEXT NOT NULL,
  "chargerId" TEXT NOT NULL,
  "status" "SessionStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "disconnectedAt" TIMESTAMP(3),
  "energyKwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ChargingSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChargingSession_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ChargingSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ChargingSession_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ChargingSession_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ChargingSession_chargerId_fkey" FOREIGN KEY ("chargerId") REFERENCES "Charger"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ChargingSession_sessionRef_key" ON "ChargingSession"("sessionRef");
CREATE UNIQUE INDEX "ChargingSession_bookingId_key" ON "ChargingSession"("bookingId");
CREATE INDEX "ChargingSession_chargerId_status_idx" ON "ChargingSession"("chargerId", "status");
CREATE INDEX "ChargingSession_userId_startedAt_idx" ON "ChargingSession"("userId", "startedAt");
CREATE INDEX "ChargingSession_stationId_startedAt_idx" ON "ChargingSession"("stationId", "startedAt");

CREATE TABLE "Invoice" (
  "id" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "normalEnergyKwh" DOUBLE PRECISION NOT NULL,
  "peakEnergyKwh" DOUBLE PRECISION NOT NULL,
  "normalEnergyCost" DOUBLE PRECISION NOT NULL,
  "peakEnergyCost" DOUBLE PRECISION NOT NULL,
  "idleMinutes" INTEGER NOT NULL DEFAULT 0,
  "idleFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "energyCharges" DOUBLE PRECISION NOT NULL,
  "totalAmount" DOUBLE PRECISION NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "paymentStatus" "InvoiceStatus" NOT NULL DEFAULT 'UNPAID',
  "paymentReference" TEXT,
  "paidAt" TIMESTAMP(3),
  "tariffSnapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Invoice_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ChargingSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Invoice_invoiceNumber_key" ON "Invoice"("invoiceNumber");
CREATE UNIQUE INDEX "Invoice_sessionId_key" ON "Invoice"("sessionId");
CREATE INDEX "Invoice_paymentStatus_createdAt_idx" ON "Invoice"("paymentStatus", "createdAt");

CREATE TABLE "MaintenanceTicket" (
  "id" TEXT NOT NULL,
  "ticketNo" TEXT NOT NULL,
  "chargerId" TEXT NOT NULL,
  "reportedById" TEXT NOT NULL,
  "assignedToId" TEXT,
  "description" TEXT NOT NULL,
  "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
  "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "assignedAt" TIMESTAMP(3),
  "resolvedAt" TIMESTAMP(3),
  "downtimeMinutes" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MaintenanceTicket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MaintenanceTicket_chargerId_fkey" FOREIGN KEY ("chargerId") REFERENCES "Charger"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MaintenanceTicket_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MaintenanceTicket_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MaintenanceTicket_ticketNo_key" ON "MaintenanceTicket"("ticketNo");
CREATE INDEX "MaintenanceTicket_status_priority_openedAt_idx" ON "MaintenanceTicket"("status", "priority", "openedAt");
CREATE INDEX "MaintenanceTicket_chargerId_status_idx" ON "MaintenanceTicket"("chargerId", "status");

CREATE TABLE "ChargerStatusHistory" (
  "id" TEXT NOT NULL,
  "chargerId" TEXT NOT NULL,
  "previous" "ChargerStatus",
  "next" "ChargerStatus" NOT NULL,
  "changedById" TEXT,
  "reason" TEXT NOT NULL,
  "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChargerStatusHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChargerStatusHistory_chargerId_fkey" FOREIGN KEY ("chargerId") REFERENCES "Charger"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ChargerStatusHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ChargerStatusHistory_chargerId_changedAt_idx" ON "ChargerStatusHistory"("chargerId", "changedAt");

CREATE TABLE "AuditLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "entityId" TEXT,
  "metadata" JSONB,
  "ipAddress" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "AuditLog_entity_entityId_createdAt_idx" ON "AuditLog"("entity", "entityId", "createdAt");
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

CREATE TABLE "QAExecution" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "passed" INTEGER NOT NULL DEFAULT 0,
  "failed" INTEGER NOT NULL DEFAULT 0,
  "blocked" INTEGER NOT NULL DEFAULT 0,
  "errors" TEXT,
  "evidenceUrl" TEXT,
  "details" JSONB,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QAExecution_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QAExecution_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "QAExecution_createdById_createdAt_idx" ON "QAExecution"("createdById", "createdAt");
CREATE INDEX "QAExecution_status_createdAt_idx" ON "QAExecution"("status", "createdAt");

-- Explicit database guard: no two confirmed bookings may overlap on the same charger.
-- The application also locks the charger row and retries PostgreSQL serialization conflicts.
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_valid_window_check" CHECK ("endAt" > "startAt");
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_no_overlapping_confirmed_slots"
  EXCLUDE USING gist (
    "chargerId" WITH =,
    tsrange("startAt", "endAt", '[)') WITH &&
  ) WHERE ("status" = 'CONFIRMED');

-- A connected charging session occupies the charger until a deliberate unplug event.
CREATE UNIQUE INDEX "ChargingSession_one_connected_session_per_charger"
  ON "ChargingSession" ("chargerId") WHERE ("disconnectedAt" IS NULL);

-- One unresolved maintenance ticket per charger; prevents duplicate tickets under concurrency.
CREATE UNIQUE INDEX "MaintenanceTicket_one_open_ticket_per_charger"
  ON "MaintenanceTicket" ("chargerId") WHERE ("status" <> 'RESOLVED');
