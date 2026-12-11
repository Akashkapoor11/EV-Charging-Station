import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import process from 'node:process';

const root = process.cwd();
const require = createRequire(import.meta.url);
let ts;
try { ts = require('typescript'); }
catch {
  const candidates = [
    '/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript/lib/typescript.js',
    '/usr/local/lib/node_modules/typescript/lib/typescript.js',
  ];
  for (const candidate of candidates) if (fs.existsSync(candidate)) { ts = await import(candidate).then((m) => m.default || m); break; }
}
if (!ts) throw new Error('TypeScript compiler is required for pure logic checks.');
const ModuleCtor = require('node:module').Module;

function loadTypeScript(relativePath, stubs = {}) {
  const filename = path.join(root, relativePath);
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    fileName: filename,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true, esModuleInterop: true },
  }).outputText;
  const compiledModule = new ModuleCtor(filename);
  compiledModule.filename = filename;
  compiledModule.paths = ModuleCtor._nodeModulePaths(path.dirname(filename));
  const originalLoad = ModuleCtor._load;
  ModuleCtor._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
    return originalLoad.call(this, request, parent, isMain);
  };
  try { compiledModule._compile(compiled, filename); }
  finally { ModuleCtor._load = originalLoad; }
  return compiledModule.exports;
}

const billing = loadTypeScript('backend/src/sessions/billing.ts');
const stationHours = loadTypeScript('backend/src/common/utils/station-hours.ts');
const tariff = { baseRatePerKwh: 8, peakRatePerKwh: 12, idleFeePerMinute: 2, peakStartTime: '18:00', peakEndTime: '22:00', currency: 'INR' };
const reportStubs = {
  '@nestjs/common': { BadRequestException: class BadRequestException extends Error {}, Injectable: () => (target) => target },
  '../prisma/prisma.service': { PrismaService: class PrismaService {} },
};
const reports = loadTypeScript('backend/src/reports/reports.service.ts', reportStubs);
const bookingDisplay = loadTypeScript('frontend/src/utils/bookingDisplay.ts');

const tests = [];
function test(name, fn) {
  try { fn(); tests.push({ name, pass: true }); }
  catch (error) { tests.push({ name, pass: false, error: error?.stack || String(error) }); }
}

test('normal/peak energy split follows station-local timezone', () => {
  const result = billing.calculateEnergyCharges(10, new Date('2026-11-29T11:30:00Z'), new Date('2026-11-29T13:30:00Z'), tariff, 'Asia/Kolkata');
  assert.equal(result.normalEnergyKwh, 5);
  assert.equal(result.peakEnergyKwh, 5);
  assert.equal(result.energyCharges, 100);
});
test('overnight peak window is applied before midnight', () => {
  const result = billing.calculateEnergyCharges(8, new Date('2026-11-29T17:00:00Z'), new Date('2026-11-29T21:00:00Z'), { ...tariff, peakStartTime: '22:00', peakEndTime: '02:00' }, 'Asia/Kolkata');
  assert.equal(result.peakEnergyKwh, 7);
});
test('overnight peak window is applied after midnight', () => {
  const result = billing.calculateEnergyCharges(6, new Date('2026-11-29T19:00:00Z'), new Date('2026-11-29T20:00:00Z'), { ...tariff, peakStartTime: '22:00', peakEndTime: '02:00' }, 'Asia/Kolkata');
  assert.equal(result.peakEnergyKwh, 6);
  assert.equal(result.energyCharges, 72);
});
test('idle fee has no charge during first ten minutes', () => {
  assert.deepEqual(billing.calculateIdleFee(new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T10:10:00Z'), 2), { idleMinutes: 0, idleFee: 0 });
});
test('idle fee rounds partial post-grace minute upward', () => {
  assert.deepEqual(billing.calculateIdleFee(new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T10:12:01Z'), 2), { idleMinutes: 3, idleFee: 6 });
});
test('invalid energy inputs are rejected', () => {
  assert.throws(() => billing.calculateEnergyCharges(-1, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), tariff));
  assert.throws(() => billing.calculateEnergyCharges(Number.NaN, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), tariff));
});
test('invalid tariff rates and ambiguous peak windows are rejected', () => {
  assert.throws(() => billing.calculateEnergyCharges(1, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), { ...tariff, baseRatePerKwh: -1 }));
  assert.throws(() => billing.calculateEnergyCharges(1, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T11:00:00Z'), { ...tariff, peakEndTime: '18:00' }));
});
test('utilization splits session minutes across station-local dayparts', () => {
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });
  const result = reports.accumulateDayParts(new Date('2026-11-29T00:00:00Z').getTime(), new Date('2026-11-29T01:00:00Z').getTime(), formatter);
  assert.equal(result.NIGHT, 30);
  assert.equal(result.MORNING, 30);
  assert.equal(result.AFTERNOON + result.EVENING, 0);
});

test('station hours allow a daytime booking in the station timezone', () => {
  assert.equal(stationHours.isWithinStationHours(new Date('2026-11-30T04:30:00Z'), new Date('2026-11-30T05:00:00Z'), { openingTime: '09:00', closingTime: '18:00', timeZone: 'Asia/Kolkata' }), true);
});
test('station hours allow a booking to end exactly at closing time', () => {
  assert.equal(stationHours.isWithinStationHours(new Date('2026-11-30T12:00:00Z'), new Date('2026-11-30T12:30:00Z'), { openingTime: '09:00', closingTime: '18:00', timeZone: 'Asia/Kolkata' }), true);
});
test('station hours reject a booking outside opening or closing', () => {
  const hours = { openingTime: '09:00', closingTime: '18:00', timeZone: 'Asia/Kolkata' };
  assert.equal(stationHours.isWithinStationHours(new Date('2026-11-30T03:29:00Z'), new Date('2026-11-30T03:50:00Z'), hours), false);
  assert.equal(stationHours.isWithinStationHours(new Date('2026-11-30T12:30:00Z'), new Date('2026-11-30T13:00:00Z'), hours), false);
});
test('station hours support overnight booking windows and early morning tail', () => {
  const hours = { openingTime: '22:00', closingTime: '06:00', timeZone: 'Asia/Kolkata' };
  assert.equal(stationHours.isWithinStationHours(new Date('2026-11-30T17:00:00Z'), new Date('2026-11-30T19:00:00Z'), hours), true);
  assert.equal(stationHours.isWithinStationHours(new Date('2026-11-30T00:00:00Z'), new Date('2026-11-30T00:30:00Z'), hours), true);
});

test('future booking selection permits a reserved charger outside its current slot', () => {
  assert.equal(bookingDisplay.isChargerSelectableForBooking({ status: 'RESERVED' }), true);
  assert.equal(bookingDisplay.isChargerSelectableForBooking({ status: 'AVAILABLE', effectiveStatus: 'RESERVED' }), true);
});
test('future booking selection rejects connected, charging, faulty and maintained chargers', () => {
  assert.equal(bookingDisplay.isChargerSelectableForBooking({ status: 'CHARGING' }), false);
  assert.equal(bookingDisplay.isChargerSelectableForBooking({ status: 'FAULTY' }), false);
  assert.equal(bookingDisplay.isChargerSelectableForBooking({ status: 'UNDER_MAINTENANCE' }), false);
  assert.equal(bookingDisplay.isChargerSelectableForBooking({ status: 'RESERVED', hasConnectedSession: true }), false);
});
test('walk-in selection requires immediate availability and no connected vehicle', () => {
  assert.equal(bookingDisplay.isChargerAvailableForWalkIn({ status: 'AVAILABLE' }), true);
  assert.equal(bookingDisplay.isChargerAvailableForWalkIn({ status: 'AVAILABLE', effectiveStatus: 'RESERVED' }), false);
  assert.equal(bookingDisplay.isChargerAvailableForWalkIn({ status: 'AVAILABLE', hasConnectedSession: true }), false);
});
test('upcoming count uses confirmed future start time, matching the API rule', () => {
  const now = new Date('2026-11-30T10:00:00.000Z');
  assert.equal(bookingDisplay.countUpcomingConfirmedBookings([
    { status: 'CONFIRMED', startAt: '2026-11-30T09:00:00.000Z' },
    { status: 'CONFIRMED', startAt: '2026-11-30T11:00:00.000Z' },
    { status: 'CANCELLED', startAt: '2026-11-30T12:00:00.000Z' },
  ], now), 1);
});

test('equal opening and closing times represent 24-hour operation', () => {
  assert.equal(stationHours.isWithinStationHours(new Date('2026-11-30T23:45:00Z'), new Date('2026-12-01T00:15:00Z'), { openingTime: '00:00', closingTime: '00:00', timeZone: 'Asia/Kolkata' }), true);
});

tests.forEach((item) => console.log(`${item.pass ? 'PASS' : 'FAIL'}  ${item.name}${item.error ? `\n${item.error}` : ''}`));
console.log(`Pure business-logic checks: ${tests.filter((x) => x.pass).length}/${tests.length} passed.`);
if (tests.some((x) => !x.pass)) process.exitCode = 1;
