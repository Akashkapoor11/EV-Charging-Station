-- Financial amounts use exact fixed precision rather than binary floating point.
ALTER TABLE "Tariff"
  ALTER COLUMN "baseRatePerKwh" TYPE DECIMAL(12,4) USING ROUND("baseRatePerKwh"::numeric, 4),
  ALTER COLUMN "peakRatePerKwh" TYPE DECIMAL(12,4) USING ROUND("peakRatePerKwh"::numeric, 4),
  ALTER COLUMN "idleFeePerMinute" TYPE DECIMAL(12,4) USING ROUND("idleFeePerMinute"::numeric, 4);

ALTER TABLE "Invoice"
  ALTER COLUMN "normalEnergyCost" TYPE DECIMAL(14,2) USING ROUND("normalEnergyCost"::numeric, 2),
  ALTER COLUMN "peakEnergyCost" TYPE DECIMAL(14,2) USING ROUND("peakEnergyCost"::numeric, 2),
  ALTER COLUMN "idleFee" TYPE DECIMAL(14,2) USING ROUND("idleFee"::numeric, 2),
  ALTER COLUMN "energyCharges" TYPE DECIMAL(14,2) USING ROUND("energyCharges"::numeric, 2),
  ALTER COLUMN "totalAmount" TYPE DECIMAL(14,2) USING ROUND("totalAmount"::numeric, 2);

-- Keep invalid measurements and negative financial values out of persistent storage.
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_batteryCapacityKwh_positive" CHECK ("batteryCapacityKwh" > 0);
ALTER TABLE "Charger" ADD CONSTRAINT "Charger_powerKw_positive" CHECK ("powerKw" > 0);
ALTER TABLE "Tariff" ADD CONSTRAINT "Tariff_rates_nonnegative" CHECK ("baseRatePerKwh" >= 0 AND "peakRatePerKwh" >= 0 AND "idleFeePerMinute" >= 0);
ALTER TABLE "ChargingSession" ADD CONSTRAINT "ChargingSession_energyKwh_nonnegative" CHECK ("energyKwh" >= 0);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_amounts_nonnegative" CHECK ("normalEnergyCost" >= 0 AND "peakEnergyCost" >= 0 AND "idleFee" >= 0 AND "energyCharges" >= 0 AND "totalAmount" >= 0);
ALTER TABLE "MaintenanceTicket" ADD CONSTRAINT "MaintenanceTicket_downtimeMinutes_nonnegative" CHECK ("downtimeMinutes" >= 0);
