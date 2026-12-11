export type RoleCode = 'ADMIN' | 'EV_OWNER' | 'STATION_OPERATOR' | 'MAINTENANCE_TECHNICIAN' | 'OPERATIONS_MANAGER';
export type ChargerStatus = 'AVAILABLE' | 'RESERVED' | 'CHARGING' | 'FAULTY' | 'UNDER_MAINTENANCE';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW' | 'COMPLETED';
export type InvoiceStatus = 'UNPAID' | 'PAID' | 'VOID';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type TicketPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  roleCode: RoleCode;
  isActive?: boolean;
}

export interface Vehicle {
  id: string;
  registrationNo: string;
  make: string;
  model: string;
  connectorType: string;
  batteryCapacityKwh: number;
}

export interface Charger {
  id: string;
  chargerCode: string;
  connectorType: string;
  powerKw: number;
  status: ChargerStatus;
  effectiveStatus?: ChargerStatus;
  hasConnectedSession?: boolean;
}

export interface Station {
  id: string;
  stationCode: string;
  name: string;
  address: string;
  city: string;
  state: string;
  country: string;
  timeZone?: string;
  latitude: number;
  longitude: number;
  /** HH:MM local time — e.g. "06:00" */
  openingTime?: string;
  /** HH:MM local time — e.g. "23:00" */
  closingTime?: string;
  chargers: Charger[];
  availableChargers: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  totalAmount: number | string;
  currency: string;
  paymentStatus: InvoiceStatus;
  idleFee: number | string;
  energyCharges: number | string;
}

export interface Booking {
  id: string;
  bookingRef: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  cancellationReason?: string;
  station: { name: string; city: string };
  charger: Charger;
  vehicle: Vehicle;
  /** Populated when a session was created from this booking */
  session?: {
    id: string;
    sessionRef: string;
    status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
    energyKwh: number;
    invoice?: Invoice;
  };
}

export interface ChargingSession {
  id: string;
  sessionRef: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  startedAt: string;
  completedAt?: string;
  disconnectedAt?: string;
  energyKwh: number;
  station: Station;
  charger: Charger;
  vehicle: Vehicle;
  booking?: Booking;
  invoice?: Invoice;
}

export interface MaintenanceTicket {
  id: string;
  ticketNo: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  openedAt: string;
  resolvedAt?: string;
  charger: Charger & { station: Station };
  reportedBy: { id: string; name: string; email: string };
  assignedTo?: { id: string; name: string; email: string };
}

export interface AuditRecord {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorId: string | null;
  actor: { name: string; email: string } | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}
