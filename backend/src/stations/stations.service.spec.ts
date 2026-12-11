import { StationsService } from './stations.service';
import { ChargerStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit.service';
import { ChargerEventsGateway } from '../events/charger-events.gateway';

describe('StationsService.list', () => {
  const makeService = (data: { stations?: unknown[]; busy?: string[]; connected?: string[] } = {}) => {
    const prisma = {
      station: { findMany: jest.fn().mockResolvedValue(data.stations ?? []) },
      booking: { findMany: jest.fn().mockResolvedValue((data.busy ?? []).map((chargerId) => ({ chargerId }))) },
      chargingSession: { findMany: jest.fn().mockResolvedValue((data.connected ?? []).map((chargerId) => ({ chargerId }))) },
    } as unknown as PrismaService;
    const service = new StationsService(prisma, {} as AuditService, {} as ChargerEventsGateway);
    return { service, prisma };
  };

  it('marks a currently reserved charger effectively reserved without claiming a connected session', async () => {
    const { service } = makeService({
      stations: [{ id: 'station-1', chargers: [{ id: 'charger-1', status: ChargerStatus.AVAILABLE }] }],
      busy: ['charger-1'],
    });

    const result = await service.list({});
    expect(result[0].chargers[0]).toMatchObject({ effectiveStatus: ChargerStatus.RESERVED, hasConnectedSession: false });
    expect(result[0].availableChargers).toBe(0);
  });

  it('reports connected-session state separately from the persisted/effective charger status', async () => {
    const { service } = makeService({
      stations: [{ id: 'station-1', chargers: [{ id: 'charger-1', status: ChargerStatus.RESERVED }] }],
      connected: ['charger-1'],
    });

    const result = await service.list({});
    expect(result[0].chargers[0]).toMatchObject({ effectiveStatus: ChargerStatus.RESERVED, hasConnectedSession: true });
  });

  it('keeps faulted chargers unavailable and counts only actually available chargers', async () => {
    const { service } = makeService({
      stations: [{ id: 'station-1', chargers: [
        { id: 'charger-1', status: ChargerStatus.FAULTY },
        { id: 'charger-2', status: ChargerStatus.AVAILABLE },
      ] }],
    });

    const result = await service.list({});
    expect(result[0].chargers[0].effectiveStatus).toBe(ChargerStatus.FAULTY);
    expect(result[0].availableChargers).toBe(1);
  });
});
