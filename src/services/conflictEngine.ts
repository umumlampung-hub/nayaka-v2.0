import {
  AVAILABILITY_KIND_LABELS,
  Agenda,
  AvailabilityEntry,
  ConflictDetail,
  Driver,
  Equipment,
  Loan,
  Unit,
  Vehicle,
} from '../types/nayaka';
import { timesOverlap } from '../utils/dateWib';

export function isVirtualLocation(location: string): boolean {
  return /virtual|zoom|gmeet|google meet|teams|webinar|online|daring/i.test(location || '');
}

export function isAvailabilityOverlapping(
  entry: AvailabilityEntry,
  tanggal: string,
  waktuMulai?: string,
  waktuSelesai?: string
): boolean {
  if (entry.status !== 'DISETUJUI') return false;
  if (tanggal < entry.tanggalMulai || tanggal > entry.tanggalSelesai) return false;
  if (entry.sepanjangHari) return true;
  if (!waktuMulai || !waktuSelesai) return true;
  return timesOverlap(
    waktuMulai,
    waktuSelesai,
    entry.waktuMulai || '08:00',
    entry.waktuSelesai || '17:00'
  );
}

export interface LeaderAvailabilityWarning {
  tanggal: string;
  unitId: string;
  unitNama: string;
  subjekNama: string;
  jenisLabel: string;
  waktuLabel: string;
  keterangan: string;
  penggantiNama?: string;
}

export function detectLeaderAvailabilityWarnings(
  dates: string[],
  waktuMulai: string,
  waktuSelesai: string,
  pimpinanIds: string[],
  availabilities: AvailabilityEntry[],
  units: Unit[]
): LeaderAvailabilityWarning[] {
  const warnings: LeaderAvailabilityWarning[] = [];
  const seen = new Set<string>();

  for (const tanggal of dates) {
    for (const entry of availabilities) {
      if (entry.subjekTipe !== 'PIMPINAN') continue;
      if (!pimpinanIds.includes(entry.unitId)) continue;
      if (!isAvailabilityOverlapping(entry, tanggal, waktuMulai, waktuSelesai)) continue;

      const key = `${tanggal}::${entry.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const unit = units.find((u) => u.id === entry.unitId);
      warnings.push({
        tanggal,
        unitId: entry.unitId,
        unitNama: unit ? `${unit.nama} (${unit.namaPimpinan})` : entry.unitId,
        subjekNama: entry.subjekNama,
        jenisLabel: AVAILABILITY_KIND_LABELS[entry.jenis] ?? entry.jenis,
        waktuLabel: entry.sepanjangHari
          ? 'Sepanjang Hari'
          : `${entry.waktuMulai || '08:00'}–${entry.waktuSelesai || '17:00'} WIB`,
        keterangan: entry.tujuanAtauKeterangan,
        penggantiNama: entry.penggantiNama,
      });
    }
  }

  return warnings;
}

export interface AgendaConflictInput {
  ignoreAgendaId?: string;
  dates: string[];
  waktuMulai: string;
  waktuSelesai: string;
  pimpinanIds: string[];
  lokasi: string;
}

export function detectAgendaConflicts(
  input: AgendaConflictInput,
  existingAgendas: Agenda[],
  units: Unit[]
): ConflictDetail[] {
  const conflicts: ConflictDetail[] = [];
  const inputIsVirtual = isVirtualLocation(input.lokasi);
  const normalizedRoom = String(input.lokasi ?? '').trim().toLowerCase();

  for (const tanggal of input.dates) {
    const dayAgendas = existingAgendas.filter(
      (a) =>
        a.tanggal === tanggal &&
        a.id !== input.ignoreAgendaId &&
        a.status !== 'DIBATALKAN' &&
        a.status !== 'DITUNDA'
    );

    for (const existing of dayAgendas) {
      if (!timesOverlap(input.waktuMulai, input.waktuSelesai, existing.waktuMulai, existing.waktuSelesai)) {
        continue;
      }

      // 1. Cek benturan pejabat pimpinan yang sama pada tanggal dan jam yang sama
      const existingLeaders = Array.isArray(existing.pimpinanIds) ? existing.pimpinanIds : [];
      const overlappingLeaders = input.pimpinanIds.filter((pid) => existingLeaders.includes(pid));
      if (overlappingLeaders.length > 0) {
        const leaderNames = overlappingLeaders
          .map((id) => units.find((u) => u.id === id)?.nama ?? id)
          .join(', ');
        conflicts.push({
          tanggal,
          jenis: 'PIMPINAN',
          alasan: `Bentrok jadwal pimpinan (${leaderNames})`,
          konflikDengan: existing.judul,
          waktu: `${existing.waktuMulai}–${existing.waktuSelesai} WIB`,
        });
      }

      // 2. Cek benturan ruang rapat fisik (kecuali lokasi mengandung virtual/zoom)
      const existingLoc = String(existing.lokasi ?? '');
      const existingIsVirtual = isVirtualLocation(existingLoc);
      if (
        !inputIsVirtual &&
        !existingIsVirtual &&
        normalizedRoom.length > 0 &&
        existingLoc.trim().toLowerCase() === normalizedRoom
      ) {
        conflicts.push({
          tanggal,
          jenis: 'RUANGAN',
          alasan: `Bentrok ruang rapat "${input.lokasi}"`,
          konflikDengan: existing.judul,
          waktu: `${existing.waktuMulai}–${existing.waktuSelesai} WIB`,
        });
      }
    }
  }

  return conflicts;
}

export interface LoanConflictInput {
  ignoreLoanId?: string;
  dates: string[];
  waktuMulai: string;
  waktuSelesai: string;
  vehicleId?: string;
  equipmentIds: string[];
  driverId?: string;
}

export function detectLoanConflicts(
  input: LoanConflictInput,
  existingLoans: Loan[],
  vehicles: Vehicle[],
  equipment: Equipment[],
  drivers: Driver[],
  availabilities: AvailabilityEntry[] = []
): ConflictDetail[] {
  const conflicts: ConflictDetail[] = [];
  const inputEqIds = Array.isArray(input.equipmentIds) ? input.equipmentIds : [];

  for (const tanggal of input.dates) {
    const activeLoans = existingLoans.filter(
      (l) =>
        l.tanggal === tanggal &&
        l.id !== input.ignoreLoanId &&
        l.status !== 'DITOLAK' &&
        l.status !== 'DIBATALKAN' &&
        l.status !== 'SELESAI'
    );

    for (const existing of activeLoans) {
      if (!timesOverlap(input.waktuMulai, input.waktuSelesai, existing.waktuMulai, existing.waktuSelesai)) {
        continue;
      }

      if (input.vehicleId && existing.vehicleId === input.vehicleId) {
        const veh = vehicles.find((v) => v.id === input.vehicleId);
        conflicts.push({
          tanggal,
          jenis: 'KENDARAAN',
          alasan: `Kendaraan ${veh ? `${veh.nama} (${veh.nopol})` : input.vehicleId} sudah dipesan`,
          konflikDengan: existing.alasanPenggunaan || '-',
          waktu: `${existing.waktuMulai}–${existing.waktuSelesai} WIB`,
        });
      }

      const existingEqIds = Array.isArray(existing.equipmentIds) ? existing.equipmentIds : [];
      for (const eqId of inputEqIds) {
        if (existingEqIds.includes(eqId)) {
          const item = equipment.find((e) => e.id === eqId);
          conflicts.push({
            tanggal,
            jenis: 'PERALATAN',
            alasan: `Peralatan ${item ? `${item.nama} (${item.kode})` : eqId} sedang dipinjam`,
            konflikDengan: existing.alasanPenggunaan || '-',
            waktu: `${existing.waktuMulai}–${existing.waktuSelesai} WIB`,
          });
        }
      }

      if (input.driverId && existing.driverId === input.driverId) {
        const drv = drivers.find((d) => d.id === input.driverId);
        conflicts.push({
          tanggal,
          jenis: 'DRIVER',
          alasan: `Pengemudi ${drv?.nama ?? input.driverId} sudah memiliki penugasan lain`,
          konflikDengan: existing.alasanPenggunaan || '-',
          waktu: `${existing.waktuMulai}–${existing.waktuSelesai} WIB`,
        });
      }
    }

    if (input.driverId && availabilities.length > 0) {
      const drv = drivers.find((d) => d.id === input.driverId);
      const driverUnavail = availabilities.find(
        (av) =>
          av.subjekTipe === 'PENGEMUDI' &&
          (av.driverId === input.driverId || (drv?.userId && av.userId === drv.userId)) &&
          isAvailabilityOverlapping(av, tanggal, input.waktuMulai, input.waktuSelesai)
      );
      if (driverUnavail) {
        const kindLabel = AVAILABILITY_KIND_LABELS[driverUnavail.jenis] ?? driverUnavail.jenis;
        conflicts.push({
          tanggal,
          jenis: 'DRIVER',
          alasan: `Pengemudi ${drv?.nama ?? driverUnavail.subjekNama} sedang ${kindLabel}`,
          konflikDengan: driverUnavail.tujuanAtauKeterangan,
          waktu: driverUnavail.sepanjangHari
            ? 'Sepanjang Hari'
            : `${driverUnavail.waktuMulai || '08:00'}–${driverUnavail.waktuSelesai || '17:00'} WIB`,
        });
      }
    }
  }

  return conflicts;
}

export function findAvailableVehicleAndDriver(
  dates: string[],
  waktuMulai: string,
  waktuSelesai: string,
  vehicles: Vehicle[],
  drivers: Driver[],
  existingLoans: Loan[],
  availabilities: AvailabilityEntry[] = []
): { vehicle?: Vehicle; driver?: Driver } {
  const usableVehicles = vehicles.filter((v) => v.kondisi === 'BAIK' && v.statusOperasional !== 'MAINTENANCE');
  const usableDrivers = drivers.filter((d) => d.status !== 'LIBUR');

  let selectedVehicle: Vehicle | undefined;
  for (const veh of usableVehicles) {
    const conflicts = detectLoanConflicts(
      { dates, waktuMulai, waktuSelesai, vehicleId: veh.id, equipmentIds: [] },
      existingLoans,
      vehicles,
      [],
      drivers,
      availabilities
    );
    if (conflicts.length === 0) {
      selectedVehicle = veh;
      break;
    }
  }

  let selectedDriver: Driver | undefined;
  for (const drv of usableDrivers) {
    const conflicts = detectLoanConflicts(
      { dates, waktuMulai, waktuSelesai, driverId: drv.id, equipmentIds: [] },
      existingLoans,
      vehicles,
      [],
      drivers,
      availabilities
    );
    if (conflicts.length === 0) {
      selectedDriver = drv;
      break;
    }
  }

  return { vehicle: selectedVehicle, driver: selectedDriver };
}
