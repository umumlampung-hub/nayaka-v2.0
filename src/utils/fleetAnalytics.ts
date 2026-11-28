import {
  FuelLog,
  Handover,
  Loan,
  MaintenanceRecord,
  Vehicle,
} from '../types/nayaka';
import { normalizeDateStr, todayWib } from './dateWib';

export type VehicleServiceStatus = 'TERLAMBAT' | 'MENDEKATI' | 'AMAN';
export type VehicleStnkStatus = 'TERLAMBAT' | 'SEGERA' | 'AMAN' | 'BELUM_DIATUR';

export interface FuelSegmentPoint {
  logId: string;
  tanggal: string;
  jam: string;
  odometerKm: number;
  deltaKm: number;
  liter: number;
  kmPerLiter: number | null;
  nominalBiaya: number;
  spbu: string;
}

export interface VehicleOperationalReport {
  vehicle: Vehicle;
  currentOdometerKm: number;
  intervalServisKm: number;
  lastServiceKm: number;
  nextServiceKm: number;
  kmSinceLastService: number;
  kmRemainingToService: number;
  serviceProgressPct: number;
  serviceStatus: VehicleServiceStatus;
  stnkJatuhTempo?: string;
  stnkDaysRemaining: number | null;
  stnkStatus: VehicleStnkStatus;
  fuelLogsCount: number;
  totalFuelLiter: number;
  measuredFuelDistanceKm: number;
  measuredConsumedLiter: number;
  kmPerLiter: number | null;
  efficiencyMethod: 'ODOMETER_BBM' | 'ESTIMASI_TRIP' | 'BELUM_CUKUP_DATA';
  fuelSegments: FuelSegmentPoint[];
  totalTripDistanceKm: number;
  totalFuelCost: number;
  totalMaintenanceCost: number;
  totalOperationalCost: number;
  costPerKm: number | null;
  maintenanceCount: number;
  vehicleFuelLogs: FuelLog[];
  vehicleMaintenance: MaintenanceRecord[];
}

function diffDaysYmd(fromYmd: string, toYmd: string): number | null {
  const f = normalizeDateStr(fromYmd);
  const t = normalizeDateStr(toYmd);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const [fy, fm, fd] = f.split('-').map(Number);
  const [ty, tm, td] = t.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86400000);
}

export function buildVehicleOperationalReport(
  vehicle: Vehicle,
  fuelLogs: FuelLog[],
  maintenance: MaintenanceRecord[],
  loans: Loan[],
  handovers: Handover[],
  refToday = todayWib()
): VehicleOperationalReport {
  const vehicleFuelLogsAsc = fuelLogs
    .filter((f) => f.vehicleId === vehicle.id)
    .slice()
    .sort((a, b) => {
      const cmp = `${a.tanggal}T${a.jam}`.localeCompare(`${b.tanggal}T${b.jam}`);
      return cmp !== 0 ? cmp : (Number(a.odometerKm) || 0) - (Number(b.odometerKm) || 0);
    });

  const vehicleFuelLogs = vehicleFuelLogsAsc.slice().reverse();

  const vehicleLoans = loans.filter((l) => l.vehicleId === vehicle.id);
  const vehicleLoanIds = new Set(vehicleLoans.map((l) => l.id));
  const vehicleHandovers = handovers.filter((h) => vehicleLoanIds.has(h.loanId));

  const vehicleMaintenance = maintenance
    .filter((m) => m.asetTipe === 'KENDARAAN' && m.asetId === vehicle.id)
    .slice()
    .sort((a, b) => String(b.tanggalMulai ?? '').localeCompare(String(a.tanggalMulai ?? '')));

  // Odometer efektif tertinggi dari master kendaraan, handover trip, fuel logs, dan riwayat servis
  const maxHandoverKm = vehicleHandovers.reduce(
    (max, h) => Math.max(max, Number(h.odometerAwal) || 0, Number(h.odometerAkhir) || 0),
    0
  );
  const maxFuelKm = vehicleFuelLogsAsc.reduce(
    (max, f) => Math.max(max, Number(f.odometerKm) || 0),
    0
  );
  const maxMaintServiceKm = vehicleMaintenance.reduce(
    (max, m) => Math.max(max, Number(m.odometerServis) || 0),
    0
  );
  const currentOdometerKm = Math.max(
    Number(vehicle.odometerSaatIni) || 0,
    maxHandoverKm,
    maxFuelKm,
    Number(vehicle.lastServiceKm) || 0,
    maxMaintServiceKm
  );

  // Perhitungan Siklus Servis Berkala (mis. kelipatan 5.000 / 10.000 km)
  const intervalServisKm =
    vehicle.intervalServisKm && vehicle.intervalServisKm > 0 ? vehicle.intervalServisKm : 5000;

  const latestCompletedServiceRecord = vehicleMaintenance.find(
    (m) => m.jenisPemeliharaan === 'SERVIS_BERKALA' && m.status === 'SELESAI' && Number(m.odometerServis) > 0
  );
  const lastServiceKm = Math.max(
    Number(vehicle.lastServiceKm) || 0,
    Number(latestCompletedServiceRecord?.odometerServis) || 0
  );

  const nextServiceKm =
    lastServiceKm > 0
      ? lastServiceKm + intervalServisKm
      : Math.max(intervalServisKm, Math.ceil(Math.max(1, currentOdometerKm) / intervalServisKm) * intervalServisKm);

  const kmSinceLastService = Math.max(0, currentOdometerKm - lastServiceKm);
  const kmRemainingToService = nextServiceKm - currentOdometerKm;
  const serviceProgressPct = Math.min(
    100,
    Math.max(0, Math.round((kmSinceLastService / intervalServisKm) * 100))
  );
  const warnWindowKm = Math.min(500, Math.round(intervalServisKm * 0.1));

  let serviceStatus: VehicleServiceStatus = 'AMAN';
  if (currentOdometerKm >= nextServiceKm) {
    serviceStatus = 'TERLAMBAT';
  } else if (kmRemainingToService <= warnWindowKm) {
    serviceStatus = 'MENDEKATI';
  }

  // Perhitungan Jatuh Tempo STNK / Pajak
  const stnkJatuhTempo = normalizeDateStr(vehicle.stnkJatuhTempo) || undefined;
  const stnkDaysRemaining = stnkJatuhTempo ? diffDaysYmd(refToday, stnkJatuhTempo) : null;
  let stnkStatus: VehicleStnkStatus = 'BELUM_DIATUR';
  if (stnkDaysRemaining !== null) {
    if (stnkDaysRemaining < 0) stnkStatus = 'TERLAMBAT';
    else if (stnkDaysRemaining <= 30) stnkStatus = 'SEGERA';
    else stnkStatus = 'AMAN';
  }

  // Perhitungan Efisiensi BBM (km/liter)
  const totalFuelLiter = Number(
    vehicleFuelLogsAsc.reduce((sum, f) => sum + (Number(f.liter) || 0), 0).toFixed(2)
  );
  const totalFuelCost = Math.round(
    vehicleFuelLogsAsc.reduce((sum, f) => sum + (Number(f.nominalBiaya) || 0), 0)
  );

  const fuelSegments: FuelSegmentPoint[] = [];
  let measuredFuelDistanceKm = 0;
  let measuredConsumedLiter = 0;

  for (let i = 0; i < vehicleFuelLogsAsc.length; i++) {
    const cur = vehicleFuelLogsAsc[i];
    const prev = i > 0 ? vehicleFuelLogsAsc[i - 1] : null;
    const deltaKm = prev ? Math.max(0, (Number(cur.odometerKm) || 0) - (Number(prev.odometerKm) || 0)) : 0;
    const liters = Number(cur.liter) || 0;
    const segRatio =
      prev && deltaKm > 0 && liters > 0 ? Number((deltaKm / liters).toFixed(2)) : null;

    if (prev && deltaKm > 0 && liters > 0) {
      measuredFuelDistanceKm += deltaKm;
      measuredConsumedLiter += liters;
    }

    fuelSegments.push({
      logId: cur.id,
      tanggal: cur.tanggal,
      jam: cur.jam,
      odometerKm: Number(cur.odometerKm) || 0,
      deltaKm,
      liter: liters,
      kmPerLiter: segRatio,
      nominalBiaya: Number(cur.nominalBiaya) || 0,
      spbu: cur.spbu,
    });
  }

  const totalTripDistanceKm = vehicleHandovers.reduce((sum, h) => {
    if (h.odometerAwal !== undefined && h.odometerAkhir !== undefined) {
      return sum + Math.max(0, Number(h.odometerAkhir) - Number(h.odometerAwal));
    }
    return sum;
  }, 0);

  let kmPerLiter: number | null = null;
  let efficiencyMethod: VehicleOperationalReport['efficiencyMethod'] = 'BELUM_CUKUP_DATA';

  if (measuredFuelDistanceKm > 0 && measuredConsumedLiter > 0) {
    kmPerLiter = Number((measuredFuelDistanceKm / measuredConsumedLiter).toFixed(2));
    efficiencyMethod = 'ODOMETER_BBM';
  } else if (totalTripDistanceKm > 0 && totalFuelLiter > 0) {
    kmPerLiter = Number((totalTripDistanceKm / totalFuelLiter).toFixed(2));
    efficiencyMethod = 'ESTIMASI_TRIP';
  }

  const totalMaintenanceCost = Math.round(
    vehicleMaintenance.reduce((sum, m) => sum + (Number(m.biaya) || 0), 0)
  );
  const totalOperationalCost = totalFuelCost + totalMaintenanceCost;
  const referenceDistanceKm = measuredFuelDistanceKm > 0 ? measuredFuelDistanceKm : totalTripDistanceKm;
  const costPerKm =
    referenceDistanceKm > 0 ? Math.round(totalOperationalCost / referenceDistanceKm) : null;

  return {
    vehicle,
    currentOdometerKm,
    intervalServisKm,
    lastServiceKm,
    nextServiceKm,
    kmSinceLastService,
    kmRemainingToService,
    serviceProgressPct,
    serviceStatus,
    stnkJatuhTempo,
    stnkDaysRemaining,
    stnkStatus,
    fuelLogsCount: vehicleFuelLogsAsc.length,
    totalFuelLiter,
    measuredFuelDistanceKm,
    measuredConsumedLiter: Number(measuredConsumedLiter.toFixed(2)),
    kmPerLiter,
    efficiencyMethod,
    fuelSegments,
    totalTripDistanceKm,
    totalFuelCost,
    totalMaintenanceCost,
    totalOperationalCost,
    costPerKm,
    maintenanceCount: vehicleMaintenance.length,
    vehicleFuelLogs,
    vehicleMaintenance,
  };
}

export function buildAllFleetReports(
  vehicles: Vehicle[],
  fuelLogs: FuelLog[],
  maintenance: MaintenanceRecord[],
  loans: Loan[],
  handovers: Handover[],
  refToday = todayWib()
): VehicleOperationalReport[] {
  return vehicles.map((v) =>
    buildVehicleOperationalReport(v, fuelLogs, maintenance, loans, handovers, refToday)
  );
}
