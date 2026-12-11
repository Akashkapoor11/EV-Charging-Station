import 'dotenv/config';
import { PrismaClient, RoleCode, ChargerStatus, BookingStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createReference } from '../src/common/utils/ids';

const prisma = new PrismaClient();

async function main() {
  // Seed data is synthetic demonstration data. It is not TCS-provided production/customer data.
  await prisma.notification.deleteMany();
  await prisma.qAExecution.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.chargerStatusHistory.deleteMany();
  await prisma.maintenanceTicket.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.chargingSession.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.tariff.deleteMany();
  await prisma.charger.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.station.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();

  const roles = [
    [RoleCode.ADMIN, 'Network Administrator', 'Manage users, stations, chargers and tariffs.'],
    [RoleCode.EV_OWNER, 'EV Owner', 'Register vehicles, book slots, charge and pay invoices.'],
    [RoleCode.STATION_OPERATOR, 'Station Operator', 'Monitor station chargers and manage on-site sessions.'],
    [RoleCode.MAINTENANCE_TECHNICIAN, 'Maintenance Technician', 'Resolve charger faults and update assigned tickets.'],
    [RoleCode.OPERATIONS_MANAGER, 'Operations Manager', 'Monitor utilization, revenue and network reports.'],
  ] as const;
  for (const [code, label, description] of roles) await prisma.role.create({ data: { code, label, description } });

  const passwordHash = await bcrypt.hash('Demo@12345', 12);
  const users: Record<string, any> = {};
  const userInputs = [
    ['admin@greenhub.demo', 'Demo Administrator', RoleCode.ADMIN, '+91 90000 00001'],
    ['owner@greenhub.demo', 'Demo EV Owner', RoleCode.EV_OWNER, '+91 90000 00002'],
    ['owner2@greenhub.demo', 'Demo EV Owner 2', RoleCode.EV_OWNER, '+91 90000 00003'],
    ['operator@greenhub.demo', 'Demo Operator', RoleCode.STATION_OPERATOR, '+91 90000 00004'],
    ['technician@greenhub.demo', 'Demo Technician', RoleCode.MAINTENANCE_TECHNICIAN, '+91 90000 00005'],
    ['manager@greenhub.demo', 'Demo Manager', RoleCode.OPERATIONS_MANAGER, '+91 90000 00006'],
  ] as const;
  for (const [email, name, roleCode, phone] of userInputs) {
    users[email] = await prisma.user.create({ data: { email, name, roleCode, phone, passwordHash } });
  }

  const stationInputs = [
    { stationCode: 'LKO-HAZ-01', name: 'Hazratganj Green Hub', address: 'Mahatma Gandhi Marg, Hazratganj', city: 'Lucknow', state: 'Uttar Pradesh', latitude: 26.8508, longitude: 80.9492 },
    { stationCode: 'LKO-GOM-02', name: 'Gomti Nagar Charge Point', address: 'Vibhuti Khand, Gomti Nagar', city: 'Lucknow', state: 'Uttar Pradesh', latitude: 26.8700, longitude: 81.0080 },
    { stationCode: 'KAN-CIV-01', name: 'Civil Lines EV Plaza', address: 'Mall Road, Civil Lines', city: 'Kanpur', state: 'Uttar Pradesh', latitude: 26.4750, longitude: 80.3500 },
    { stationCode: 'DEL-CP-01', name: 'Connaught Place Rapid Charge', address: 'Baba Kharak Singh Marg', city: 'New Delhi', state: 'Delhi', latitude: 28.6315, longitude: 77.2167 },
    { stationCode: 'BLR-WHT-01', name: 'Whitefield Mobility Hub', address: 'ITPL Main Road, Whitefield', city: 'Bengaluru', state: 'Karnataka', latitude: 12.9698, longitude: 77.7500 },
  ];
  const stations: any[] = [];
  for (const data of stationInputs) stations.push(await prisma.station.create({ data }));

  const chargerInputs = [
    { station: 0, code: 'LKO-HZ-CCS-01', connector: 'CCS2', power: 60 },
    { station: 0, code: 'LKO-HZ-T2-02', connector: 'Type 2', power: 22 },
    { station: 1, code: 'LKO-GN-CCS-01', connector: 'CCS2', power: 120 },
    { station: 1, code: 'LKO-GN-CCS-02', connector: 'CCS2', power: 60 },
    { station: 2, code: 'KAN-CV-CCS-01', connector: 'CCS2', power: 60 },
    { station: 2, code: 'KAN-CV-T2-02', connector: 'Type 2', power: 22 },
    { station: 3, code: 'DEL-CP-CCS-01', connector: 'CCS2', power: 150 },
    { station: 4, code: 'BLR-WF-CCS-01', connector: 'CCS2', power: 120 },
  ];
  const chargers: any[] = [];
  for (const item of chargerInputs) chargers.push(await prisma.charger.create({ data: { chargerCode: item.code, connectorType: item.connector, powerKw: item.power, stationId: stations[item.station].id } }));

  for (const station of stations) {
    await prisma.tariff.create({
      data: {
        stationId: station.id, name: 'Standard EV Tariff', baseRatePerKwh: 8,
        peakRatePerKwh: 12, peakStartTime: '18:00', peakEndTime: '22:00', idleFeePerMinute: 2,
        currency: 'INR', effectiveFrom: new Date(Date.now() - 30 * 86_400_000),
      }
    });
  }

  const vehicles = await Promise.all([
    prisma.vehicle.create({ data: { ownerId: users['owner@greenhub.demo'].id, registrationNo: 'UP32EV1001', make: 'Tata', model: 'Nexon EV', connectorType: 'CCS2', batteryCapacityKwh: 40.5 } }),
    prisma.vehicle.create({ data: { ownerId: users['owner@greenhub.demo'].id, registrationNo: 'UP32EV1002', make: 'MG', model: 'ZS EV', connectorType: 'CCS2', batteryCapacityKwh: 50.3 } }),
    prisma.vehicle.create({ data: { ownerId: users['owner2@greenhub.demo'].id, registrationNo: 'UP32EV2001', make: 'Hyundai', model: 'Kona Electric', connectorType: 'CCS2', batteryCapacityKwh: 39.2 } }),
    prisma.vehicle.create({ data: { ownerId: users['owner2@greenhub.demo'].id, registrationNo: 'UP32EV2002', make: 'BYD', model: 'Atto 3', connectorType: 'CCS2', batteryCapacityKwh: 60.5 } }),
  ]);

  // Seed historical charging activity for dashboard and invoice demonstrations.
  const completedStart = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const completedEnd = new Date(completedStart.getTime() + 35 * 60 * 1000);
  const completedSession = await prisma.chargingSession.create({
    data: {
      sessionRef: createReference('SES'), userId: users['owner@greenhub.demo'].id, vehicleId: vehicles[0].id,
      stationId: stations[0].id, chargerId: chargers[0].id, status: 'COMPLETED', startedAt: completedStart,
      completedAt: completedEnd, disconnectedAt: new Date(completedEnd.getTime() + 4 * 60_000), energyKwh: 18.4,
    }
  });
  await prisma.invoice.create({
    data: {
      invoiceNumber: createReference('INV'), sessionId: completedSession.id,
      normalEnergyKwh: 18.4, peakEnergyKwh: 0, normalEnergyCost: 147.2, peakEnergyCost: 0,
      idleMinutes: 0, idleFee: 0, energyCharges: 147.2, totalAmount: 147.2,
      currency: 'INR', paymentStatus: 'PAID', paymentReference: createReference('MOCKPAY'), paidAt: new Date(completedEnd.getTime() + 10 * 60_000),
      tariffSnapshot: { name: 'Standard EV Tariff', baseRatePerKwh: 8, peakRatePerKwh: 12, peakStartTime: '18:00', peakEndTime: '22:00', idleFeePerMinute: 2, note: 'Synthetic seed invoice' },
    }
  });

  const futureStart = new Date(Date.now() + 26 * 60 * 60 * 1000);
  futureStart.setMinutes(0, 0, 0);
  const futureEnd = new Date(futureStart.getTime() + 45 * 60_000);
  const upcoming = await prisma.booking.create({
    data: {
      bookingRef: createReference('GH'), userId: users['owner@greenhub.demo'].id,
      vehicleId: vehicles[0].id, stationId: stations[0].id, chargerId: chargers[1].id,
      startAt: futureStart, endAt: futureEnd, status: BookingStatus.CONFIRMED,
    }
  });
  const secondStart = new Date(futureStart.getTime() + 2 * 60 * 60 * 1000);
  await prisma.booking.create({
    data: {
      bookingRef: createReference('GH'), userId: users['owner@greenhub.demo'].id,
      vehicleId: vehicles[1].id, stationId: stations[1].id, chargerId: chargers[2].id,
      startAt: secondStart, endAt: new Date(secondStart.getTime() + 45 * 60_000), status: BookingStatus.CONFIRMED,
    }
  });

  const quickDemoStart = new Date(Date.now() + 60_000);
  const quickDemoBooking = await prisma.booking.create({
    data: {
      bookingRef: createReference('GH'), userId: users['owner2@greenhub.demo'].id,
      vehicleId: vehicles[2].id, stationId: stations[4].id, chargerId: chargers[7].id,
      startAt: quickDemoStart, endAt: new Date(quickDemoStart.getTime() + 45 * 60_000), status: BookingStatus.CONFIRMED,
    }
  });

  // Every charger begins with an explicit Available history event.
  for (const charger of chargers) {
    await prisma.chargerStatusHistory.create({ data: { chargerId: charger.id, previous: null, next: ChargerStatus.AVAILABLE, reason: 'Initial charger registration / seed state' } });
  }
  const ticket = await prisma.maintenanceTicket.create({
    data: {
      ticketNo: createReference('MT'), chargerId: chargers[5].id,
      reportedById: users['operator@greenhub.demo'].id,
      description: 'Intermittent connector temperature warning during simulated load test.', priority: 'HIGH', status: 'OPEN',
    }
  });
  await prisma.charger.update({ where: { id: chargers[5].id }, data: { status: ChargerStatus.FAULTY, statusUpdatedAt: new Date() } });
  await prisma.chargerStatusHistory.create({ data: { chargerId: chargers[5].id, previous: ChargerStatus.AVAILABLE, next: ChargerStatus.FAULTY, changedById: users['operator@greenhub.demo'].id, reason: `Seed maintenance ticket ${ticket.ticketNo}` } });

  await prisma.notification.createMany({
    data: [
      { userId: users['owner@greenhub.demo'].id, type: 'BOOKING_CONFIRMED', title: 'Booking confirmed', message: `Booking ${upcoming.bookingRef} is confirmed at Hazratganj Green Hub.`, entityType: 'Booking', entityId: upcoming.id },
      { userId: users['owner@greenhub.demo'].id, type: 'SESSION_COMPLETED', title: 'Invoice available', message: 'A previous charging session has a paid demonstration invoice.', entityType: 'ChargingSession', entityId: completedSession.id },
      { userId: users['technician@greenhub.demo'].id, type: 'MAINTENANCE_ASSIGNED', title: 'Maintenance queue updated', message: `Open ticket ${ticket.ticketNo} is awaiting assignment.`, entityType: 'MaintenanceTicket', entityId: ticket.id },
    ]
  });

  await prisma.auditLog.createMany({
    data: [
      { actorId: users['admin@greenhub.demo'].id, action: 'SEED_NETWORK', entity: 'Station', entityId: stations[0].id, metadata: { stationCode: stations[0].stationCode, source: 'synthetic_demo_seed' } },
      { actorId: users['owner@greenhub.demo'].id, action: 'CREATE', entity: 'Booking', entityId: upcoming.id, metadata: { bookingRef: upcoming.bookingRef, source: 'synthetic_demo_seed' } },
      { actorId: users['operator@greenhub.demo'].id, action: 'CREATE_FAULT', entity: 'MaintenanceTicket', entityId: ticket.id, metadata: { ticketNo: ticket.ticketNo, source: 'synthetic_demo_seed' } },
    ]
  });

  console.log('GreenHub seed completed.');
  console.log('Demo login password for all seeded accounts: Demo@12345');
  console.log('Admin: admin@greenhub.demo | EV owner: owner@greenhub.demo | Operator: operator@greenhub.demo | Technician: technician@greenhub.demo | Manager: manager@greenhub.demo');
  console.log(`Seed upcoming booking reference (owner): ${upcoming.bookingRef}`);
  console.log(`Quick demo booking reference (owner2; starts in ~1 minute): ${quickDemoBooking.bookingRef}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
}).finally(async () => prisma.$disconnect());
