import { ChargerStatus } from '@prisma/client';

export async function recordChargerStatus(
  tx: any,
  chargerId: string,
  next: ChargerStatus,
  changedById: string | null,
  reason: string,
) {
  const charger = await tx.charger.findUnique({ where: { id: chargerId }, select: { status: true } });
  if (!charger) return;
  if (charger.status === next) return;
  await tx.charger.update({ where: { id: chargerId }, data: { status: next, statusUpdatedAt: new Date() } });
  await tx.chargerStatusHistory.create({
    data: { chargerId, previous: charger.status, next, changedById, reason },
  });
}
