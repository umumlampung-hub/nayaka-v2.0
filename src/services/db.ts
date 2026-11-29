import {
  ActionItem,
  Agenda,
  AppNotification,
  AppSettings,
  AtkItem,
  AtkRequest,
  AtkRequestLine,
  AuditLogEntry,
  AvailabilityEntry,
  BudgetPlan,
  BudgetRealization,
  Category,
  Driver,
  Equipment,
  FuelLog,
  Handover,
  Loan,
  MaintenanceRecord,
  OfficialResidence,
  QuarterNumber,
  ResidenceRequest,
  resolveExpenseCategory,
  Unit,
  User,
  Vehicle,
} from '../types/nayaka';
import { normalizeDateStr, normalizeTimeStr } from '../utils/dateWib';
import { normalizeImageUrl } from '../utils/imageUtils';
import type { SeedDataset } from './seedData';

const LEGACY_IDB_NAME = 'NayakaDB_v2';
const LEGACY_DELETED_SEED_KEY = 'nayaka_deleted_seed_user_ids';
const STATIC_GAS_SESSION_KEY = 'nayaka_static_gas_url';

export function cleanupLegacyIndexedDb(): void {
  try {
    if (typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB?.deleteDatabase) {
      window.indexedDB.deleteDatabase(LEGACY_IDB_NAME);
    }
  } catch {
    // abaikan jika browser memblokir akses indexedDB
  }
  try {
    localStorage.removeItem(LEGACY_DELETED_SEED_KEY);
  } catch {
    // abaikan
  }
}

export type StoreName =
  | 'users'
  | 'units'
  | 'categories'
  | 'agendas'
  | 'vehicles'
  | 'equipment'
  | 'drivers'
  | 'loans'
  | 'handovers'
  | 'maintenance'
  | 'fuelLogs'
  | 'actionItems'
  | 'availabilities'
  | 'budgetPlans'
  | 'budgetRealizations'
  | 'atkItems'
  | 'atkRequests'
  | 'officialResidences'
  | 'residenceRequests'
  | 'notifications'
  | 'auditLogs'
  | 'settings';

export type EntityStoreName = Exclude<StoreName, 'settings'>;

export interface NayakaSnapshot extends SeedDataset {}

export const STORE_TO_SHEET: Record<StoreName, string> = {
  users: 'Users',
  units: 'Units',
  categories: 'Categories',
  agendas: 'Agendas',
  vehicles: 'Vehicles',
  equipment: 'Equipment',
  drivers: 'Drivers',
  loans: 'Loans',
  handovers: 'Handovers',
  maintenance: 'Maintenance',
  fuelLogs: 'FuelLogs',
  actionItems: 'ActionItems',
  availabilities: 'Availabilities',
  budgetPlans: 'BudgetPlans',
  budgetRealizations: 'BudgetRealizations',
  atkItems: 'AtkItems',
  atkRequests: 'AtkRequests',
  officialResidences: 'OfficialResidences',
  residenceRequests: 'ResidenceRequests',
  notifications: 'Notifications',
  auditLogs: 'AuditLog',
  settings: 'Settings',
};

export const SHEET_TO_STORE: Record<string, EntityStoreName> = {
  Users: 'users',
  Units: 'units',
  Categories: 'categories',
  Agendas: 'agendas',
  Vehicles: 'vehicles',
  Equipment: 'equipment',
  Drivers: 'drivers',
  Loans: 'loans',
  Handovers: 'handovers',
  Maintenance: 'maintenance',
  FuelLogs: 'fuelLogs',
  ActionItems: 'actionItems',
  Availabilities: 'availabilities',
  BudgetPlans: 'budgetPlans',
  BudgetRealizations: 'budgetRealizations',
  AtkItems: 'atkItems',
  AtkRequests: 'atkRequests',
  OfficialResidences: 'officialResidences',
  ResidenceRequests: 'residenceRequests',
  Notifications: 'notifications',
  AuditLog: 'auditLogs',
};

function asString(val: unknown, fallback = ''): string {
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function asOptionalString(val: unknown): string | undefined {
  if (val === null || val === undefined) return undefined;
  const s = String(val).trim();
  return s ? s : undefined;
}

function asNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val === null || val === undefined || val === '') return fallback;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asOptionalNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function asBoolean(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'ya') return true;
    if (low === 'false' || low === '0' || low === 'tidak') return false;
  }
  if (typeof val === 'number') return val !== 0;
  return fallback;
}

function asStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((v) => String(v ?? '').trim()).filter(Boolean);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v ?? '').trim()).filter(Boolean);
        }
      } catch {
        // fallback ke pemisah koma
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeUser(raw: Partial<User> & Record<string, unknown>): User {
  return {
    id: asString(raw.id),
    username: asString(raw.username),
    nama: asString(raw.nama, 'Pengguna'),
    email: asString(raw.email),
    passwordHash: asString(raw.passwordHash),
    salt: asString(raw.salt),
    role: (asString(raw.role, 'PEGAWAI') || 'PEGAWAI') as User['role'],
    unitId: asString(raw.unitId, 'unit-umum') || 'unit-umum',
    kewenanganAset: (asString(raw.kewenanganAset, 'NONE') || 'NONE') as User['kewenanganAset'],
    jabatan: asString(raw.jabatan, 'Pegawai'),
    noHp: asString(raw.noHp),
    fotoUrl: normalizeImageUrl(asString(raw.fotoUrl)),
    status: (asString(raw.status, 'AKTIF') || 'AKTIF') as User['status'],
    resetCode: asOptionalString(raw.resetCode),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
  };
}

function normalizeUnit(raw: Partial<Unit> & Record<string, unknown>): Unit {
  return {
    id: asString(raw.id),
    kode: asString(raw.kode),
    nama: asString(raw.nama),
    namaPimpinan: asString(raw.namaPimpinan),
    isActive: asBoolean(raw.isActive, true),
  };
}

function normalizeCategory(raw: Partial<Category> & Record<string, unknown>): Category {
  return {
    id: asString(raw.id),
    nama: asString(raw.nama),
    warna: asString(raw.warna, '#092653'),
    isActive: asBoolean(raw.isActive, true),
  };
}

function normalizeAgenda(raw: Partial<Agenda> & Record<string, unknown>): Agenda {
  return {
    id: asString(raw.id),
    batchId: asString(raw.batchId),
    tanggal: normalizeDateStr(raw.tanggal),
    waktuMulai: normalizeTimeStr(raw.waktuMulai) || '08:00',
    waktuSelesai: normalizeTimeStr(raw.waktuSelesai) || '09:00',
    judul: asString(raw.judul),
    kategoriId: asString(raw.kategoriId, 'cat-rakor'),
    pimpinanIds: asStringArray(raw.pimpinanIds),
    unitId: asString(raw.unitId, 'unit-umum'),
    lokasi: asString(raw.lokasi),
    tautanMeeting: asString(raw.tautanMeeting),
    tautanMateri: asString(raw.tautanMateri),
    prioritas: (asString(raw.prioritas, 'SEDANG') || 'SEDANG') as Agenda['prioritas'],
    status: (asString(raw.status, 'AKTIF') || 'AKTIF') as Agenda['status'],
    statusUsulanPimpinan: (asString(raw.statusUsulanPimpinan, 'TIDAK_PERLU') || 'TIDAK_PERLU') as Agenda['statusUsulanPimpinan'],
    catatanSekretaris: asString(raw.catatanSekretaris),
    butuhMobilDinas: asBoolean(raw.butuhMobilDinas, false),
    linkedLoanId: asOptionalString(raw.linkedLoanId),
    delegatedToUserId: asOptionalString(raw.delegatedToUserId),
    delegatedToName: asOptionalString(raw.delegatedToName),
    delegationNote: asOptionalString(raw.delegationNote),
    notulensi: asOptionalString(raw.notulensi),
    createdBy: asString(raw.createdBy),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function normalizeVehicle(raw: Partial<Vehicle> & Record<string, unknown>): Vehicle {
  return {
    id: asString(raw.id),
    kode: asString(raw.kode),
    nama: asString(raw.nama),
    nopol: asString(raw.nopol),
    jenis: asString(raw.jenis),
    kapasitas: asNumber(raw.kapasitas, 4),
    tahun: asNumber(raw.tahun, 2023),
    kondisi: (asString(raw.kondisi, 'BAIK') || 'BAIK') as Vehicle['kondisi'],
    statusOperasional: (asString(raw.statusOperasional, 'TERSEDIA') || 'TERSEDIA') as Vehicle['statusOperasional'],
    odometerSaatIni: asOptionalNumber(raw.odometerSaatIni),
    intervalServisKm: asOptionalNumber(raw.intervalServisKm) ?? 5000,
    lastServiceKm: asOptionalNumber(raw.lastServiceKm),
    lastServiceDate: normalizeDateStr(raw.lastServiceDate) || undefined,
    stnkJatuhTempo: normalizeDateStr(raw.stnkJatuhTempo) || undefined,
  };
}

function normalizeEquipment(raw: Partial<Equipment> & Record<string, unknown>): Equipment {
  return {
    id: asString(raw.id),
    kode: asString(raw.kode),
    nama: asString(raw.nama),
    kategori: (asString(raw.kategori, 'LAINNYA') || 'LAINNYA') as Equipment['kategori'],
    spesifikasi: asString(raw.spesifikasi),
    serialNumber: asString(raw.serialNumber),
    kondisi: (asString(raw.kondisi, 'BAIK') || 'BAIK') as Equipment['kondisi'],
    statusOperasional: (asString(raw.statusOperasional, 'TERSEDIA') || 'TERSEDIA') as Equipment['statusOperasional'],
  };
}

function normalizeDriver(raw: Partial<Driver> & Record<string, unknown>): Driver {
  return {
    id: asString(raw.id),
    userId: asOptionalString(raw.userId),
    nama: asString(raw.nama),
    noHp: asString(raw.noHp),
    status: (asString(raw.status, 'TERSEDIA') || 'TERSEDIA') as Driver['status'],
  };
}

function normalizeLoan(raw: Partial<Loan> & Record<string, unknown>): Loan {
  return {
    id: asString(raw.id),
    batchId: asString(raw.batchId),
    jenisPeminjaman: (asString(raw.jenisPeminjaman, 'KENDARAAN') || 'KENDARAAN') as Loan['jenisPeminjaman'],
    tanggal: normalizeDateStr(raw.tanggal),
    waktuMulai: normalizeTimeStr(raw.waktuMulai) || '08:00',
    waktuSelesai: normalizeTimeStr(raw.waktuSelesai) || '16:00',
    pemohonId: asString(raw.pemohonId),
    unitId: asString(raw.unitId, 'unit-umum'),
    tujuanDaerah: asString(raw.tujuanDaerah, '-'),
    alasanPenggunaan: asString(raw.alasanPenggunaan, '-'),
    jumlahPenumpang: asNumber(raw.jumlahPenumpang, 1),
    vehicleId: asOptionalString(raw.vehicleId),
    equipmentIds: asStringArray(raw.equipmentIds),
    driverId: asOptionalString(raw.driverId),
    usulanDriverId: asOptionalString(raw.usulanDriverId),
    status: (asString(raw.status, 'MENUNGGU') || 'MENUNGGU') as Loan['status'],
    catatanApproval: asOptionalString(raw.catatanApproval),
    approvedBy: asOptionalString(raw.approvedBy),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
  };
}

function normalizeHandover(raw: Partial<Handover> & Record<string, unknown>): Handover {
  return {
    id: asString(raw.id),
    loanId: asString(raw.loanId),
    driverId: asOptionalString(raw.driverId),
    odometerAwal: asOptionalNumber(raw.odometerAwal),
    odometerAkhir: asOptionalNumber(raw.odometerAkhir),
    kondisiAwal: asString(raw.kondisiAwal, 'Baik'),
    kondisiAkhir: asOptionalString(raw.kondisiAkhir),
    kendala: asOptionalString(raw.kendala),
    buktiFotoUrl: normalizeImageUrl(asString(raw.buktiFotoUrl)) || undefined,
    waktuSerah: asString(raw.waktuSerah),
    waktuKembali: asOptionalString(raw.waktuKembali),
    petugasSerah: asString(raw.petugasSerah),
    petugasTerima: asOptionalString(raw.petugasTerima),
  };
}

function normalizeMaintenance(raw: Partial<MaintenanceRecord> & Record<string, unknown>): MaintenanceRecord {
  return {
    id: asString(raw.id),
    asetTipe: (asString(raw.asetTipe, 'KENDARAAN') || 'KENDARAAN') as MaintenanceRecord['asetTipe'],
    asetId: asString(raw.asetId),
    jenisPemeliharaan: (asOptionalString(raw.jenisPemeliharaan) as MaintenanceRecord['jenisPemeliharaan']) || undefined,
    odometerServis: asOptionalNumber(raw.odometerServis),
    tanggalMulai: normalizeDateStr(raw.tanggalMulai),
    tanggalSelesai: normalizeDateStr(raw.tanggalSelesai) || undefined,
    deskripsi: asString(raw.deskripsi),
    biaya: asNumber(raw.biaya, 0),
    status: (asString(raw.status, 'PROSES') || 'PROSES') as MaintenanceRecord['status'],
    dicatatOleh: asString(raw.dicatatOleh),
  };
}

function normalizeFuelLog(raw: Partial<FuelLog> & Record<string, unknown>): FuelLog {
  return {
    id: asString(raw.id),
    vehicleId: asString(raw.vehicleId),
    tanggal: normalizeDateStr(raw.tanggal),
    jam: normalizeTimeStr(raw.jam) || '08:00',
    odometerKm: asNumber(raw.odometerKm, 0),
    jenisBbm: (asString(raw.jenisBbm, 'PERTAMAX') || 'PERTAMAX') as FuelLog['jenisBbm'],
    liter: asNumber(raw.liter, 0),
    nominalBiaya: asNumber(raw.nominalBiaya, 0),
    spbu: asString(raw.spbu),
    driverId: asOptionalString(raw.driverId),
    catatan: asString(raw.catatan),
    buktiFotoUrl: normalizeImageUrl(asString(raw.buktiFotoUrl)) || undefined,
    dicatatOlehId: asString(raw.dicatatOlehId),
    dicatatOlehNama: asString(raw.dicatatOlehNama),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
  };
}

function normalizeActionItem(raw: Partial<ActionItem> & Record<string, unknown>): ActionItem {
  return {
    id: asString(raw.id),
    agendaId: asString(raw.agendaId),
    judulTugas: asString(raw.judulTugas),
    picUserId: asOptionalString(raw.picUserId),
    picNama: asString(raw.picNama),
    unitId: asString(raw.unitId, 'unit-umum'),
    tenggat: normalizeDateStr(raw.tenggat),
    status: (asString(raw.status, 'BELUM_MULAI') || 'BELUM_MULAI') as ActionItem['status'],
    catatan: asString(raw.catatan),
    createdBy: asString(raw.createdBy),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function normalizeAvailability(raw: Partial<AvailabilityEntry> & Record<string, unknown>): AvailabilityEntry {
  const start = normalizeDateStr(raw.tanggalMulai);
  const end = normalizeDateStr(raw.tanggalSelesai) || start;
  const fullDay = asBoolean(raw.sepanjangHari, true);
  return {
    id: asString(raw.id),
    subjekTipe: (asString(raw.subjekTipe, 'PEGAWAI') || 'PEGAWAI') as AvailabilityEntry['subjekTipe'],
    userId: asOptionalString(raw.userId),
    driverId: asOptionalString(raw.driverId),
    subjekNama: asString(raw.subjekNama, 'Pegawai'),
    unitId: asString(raw.unitId, 'unit-umum'),
    jabatan: asString(raw.jabatan),
    jenis: (asString(raw.jenis, 'DINAS_LUAR') || 'DINAS_LUAR') as AvailabilityEntry['jenis'],
    tanggalMulai: start,
    tanggalSelesai: end >= start ? end : start,
    sepanjangHari: fullDay,
    waktuMulai: fullDay ? undefined : normalizeTimeStr(raw.waktuMulai) || '08:00',
    waktuSelesai: fullDay ? undefined : normalizeTimeStr(raw.waktuSelesai) || '17:00',
    tujuanAtauKeterangan: asString(raw.tujuanAtauKeterangan, '-'),
    nomorSuratTugas: asOptionalString(raw.nomorSuratTugas),
    penggantiNama: asOptionalString(raw.penggantiNama),
    status: (asString(raw.status, 'DISETUJUI') || 'DISETUJUI') as AvailabilityEntry['status'],
    catatanApproval: asOptionalString(raw.catatanApproval),
    approvedBy: asOptionalString(raw.approvedBy),
    createdBy: asString(raw.createdBy),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function normalizeNotification(raw: Partial<AppNotification> & Record<string, unknown>): AppNotification {
  return {
    id: asString(raw.id),
    targetUserId: asOptionalString(raw.targetUserId),
    targetRole: asOptionalString(raw.targetRole) as AppNotification['targetRole'],
    judul: asString(raw.judul),
    pesan: asString(raw.pesan),
    tipe: (asString(raw.tipe, 'SISTEM') || 'SISTEM') as AppNotification['tipe'],
    targetTab: asOptionalString(raw.targetTab) as AppNotification['targetTab'],
    targetRecordId: asOptionalString(raw.targetRecordId),
    isRead: asBoolean(raw.isRead, false),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
  };
}

function normalizeAuditLog(raw: Partial<AuditLogEntry> & Record<string, unknown>): AuditLogEntry {
  return {
    id: asString(raw.id),
    timestamp: asString(raw.timestamp, new Date().toISOString()),
    userId: asString(raw.userId),
    userNama: asString(raw.userNama),
    role: (asString(raw.role, 'PEGAWAI') || 'PEGAWAI') as AuditLogEntry['role'],
    aksi: asString(raw.aksi),
    entitas: asString(raw.entitas),
    recordId: asString(raw.recordId),
    alasan: asOptionalString(raw.alasan),
    detailPerubahan: asString(raw.detailPerubahan),
  };
}

function normalizeBudgetPlan(raw: Partial<BudgetPlan> & Record<string, unknown>): BudgetPlan {
  const kodeAkun = asString(raw.kodeAkun);
  return {
    id: asString(raw.id),
    tahunAnggaran: asNumber(raw.tahunAnggaran, new Date().getFullYear()),
    unitId: asString(raw.unitId, 'unit-umum') || 'unit-umum',
    jenisBelanja: resolveExpenseCategory(raw.jenisBelanja, kodeAkun),
    kodeAkun,
    namaProgram: asString(raw.namaProgram, 'Program Anggaran'),
    paguTotal: asNumber(raw.paguTotal, 0),
    rencanaQ1: asNumber(raw.rencanaQ1, 0),
    rencanaQ2: asNumber(raw.rencanaQ2, 0),
    rencanaQ3: asNumber(raw.rencanaQ3, 0),
    rencanaQ4: asNumber(raw.rencanaQ4, 0),
    catatan: asString(raw.catatan),
    updatedBy: asString(raw.updatedBy),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function normalizeBudgetRealization(
  raw: Partial<BudgetRealization> & Record<string, unknown>
): BudgetRealization {
  const qRaw = asNumber(raw.triwulan, 1);
  const triwulan = (qRaw >= 1 && qRaw <= 4 ? qRaw : 1) as QuarterNumber;
  return {
    id: asString(raw.id),
    tahunAnggaran: asNumber(raw.tahunAnggaran, new Date().getFullYear()),
    unitId: asString(raw.unitId, 'unit-umum') || 'unit-umum',
    planId: asOptionalString(raw.planId),
    triwulan,
    tanggal: normalizeDateStr(raw.tanggal),
    nomorDokumen: asString(raw.nomorDokumen),
    nominal: asNumber(raw.nominal, 0),
    uraian: asString(raw.uraian),
    dicatatOleh: asString(raw.dicatatOleh),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
  };
}

function normalizeAtkItem(raw: Partial<AtkItem> & Record<string, unknown>): AtkItem {
  return {
    id: asString(raw.id),
    kode: asString(raw.kode),
    nama: asString(raw.nama),
    kategori: (asString(raw.kategori, 'LAINNYA') || 'LAINNYA') as AtkItem['kategori'],
    satuan: asString(raw.satuan, 'Pcs') || 'Pcs',
    stokTersedia: asNumber(raw.stokTersedia, 0),
    stokMinimum: asNumber(raw.stokMinimum, 0),
    keterangan: asString(raw.keterangan),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function parseAtkRequestLines(val: unknown): AtkRequestLine[] {
  let arr: unknown[] = [];
  if (Array.isArray(val)) {
    arr = val;
  } else if (typeof val === 'string' && val.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(val.trim());
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
  }
  return arr
    .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
    .map((entry) => ({
      itemId: asString(entry.itemId),
      namaBarang: asString(entry.namaBarang),
      satuan: asString(entry.satuan, 'Pcs'),
      jumlahDiminta: asNumber(entry.jumlahDiminta, 0),
      jumlahDisetujui: asOptionalNumber(entry.jumlahDisetujui),
    }))
    .filter((line) => line.itemId || line.namaBarang);
}

function normalizeAtkRequest(raw: Partial<AtkRequest> & Record<string, unknown>): AtkRequest {
  return {
    id: asString(raw.id),
    pemohonId: asString(raw.pemohonId),
    unitId: asString(raw.unitId, 'unit-umum') || 'unit-umum',
    tanggal: normalizeDateStr(raw.tanggal),
    items: parseAtkRequestLines(raw.items),
    keperluan: asString(raw.keperluan),
    status: (asString(raw.status, 'MENUNGGU') || 'MENUNGGU') as AtkRequest['status'],
    catatanApproval: asOptionalString(raw.catatanApproval),
    approvedBy: asOptionalString(raw.approvedBy),
    diserahkanOleh: asOptionalString(raw.diserahkanOleh),
    waktuSerah: asOptionalString(raw.waktuSerah),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function normalizeOfficialResidence(
  raw: Partial<OfficialResidence> & Record<string, unknown>
): OfficialResidence {
  return {
    id: asString(raw.id),
    kode: asString(raw.kode),
    namaUnit: asString(raw.namaUnit),
    alamat: asString(raw.alamat),
    golongan: (asString(raw.golongan, 'GOL_II') || 'GOL_II') as OfficialResidence['golongan'],
    kapasitasKamar: asNumber(raw.kapasitasKamar, 2),
    kondisi: (asString(raw.kondisi, 'BAIK') || 'BAIK') as OfficialResidence['kondisi'],
    status: (asString(raw.status, 'TERSEDIA') || 'TERSEDIA') as OfficialResidence['status'],
    penghuniUserId: asOptionalString(raw.penghuniUserId),
    penghuniNama: asOptionalString(raw.penghuniNama),
    tanggalMulaiHuni: normalizeDateStr(raw.tanggalMulaiHuni) || undefined,
    catatan: asString(raw.catatan),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function normalizeResidenceRequest(
  raw: Partial<ResidenceRequest> & Record<string, unknown>
): ResidenceRequest {
  return {
    id: asString(raw.id),
    jenis: (asString(raw.jenis, 'PENEMPATAN') || 'PENEMPATAN') as ResidenceRequest['jenis'],
    residenceId: asOptionalString(raw.residenceId),
    pemohonId: asString(raw.pemohonId),
    unitId: asString(raw.unitId, 'unit-umum') || 'unit-umum',
    tanggalPengajuan: normalizeDateStr(raw.tanggalPengajuan),
    alasanAtauKeluhan: asString(raw.alasanAtauKeluhan),
    estimasiBiaya: asOptionalNumber(raw.estimasiBiaya),
    status: (asString(raw.status, 'MENUNGGU') || 'MENUNGGU') as ResidenceRequest['status'],
    catatanApproval: asOptionalString(raw.catatanApproval),
    approvedBy: asOptionalString(raw.approvedBy),
    createdAt: asString(raw.createdAt, new Date().toISOString()),
    updatedAt: asString(raw.updatedAt, new Date().toISOString()),
  };
}

function normalizeRemoteRows(store: EntityStoreName, rows: unknown[]): unknown[] {
  const objs = rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object');
  switch (store) {
    case 'users':
      return objs.map((r) => normalizeUser(r)).filter((u) => !!u.id);
    case 'units':
      return objs.map((r) => normalizeUnit(r)).filter((u) => !!u.id);
    case 'categories':
      return objs.map((r) => normalizeCategory(r)).filter((c) => !!c.id);
    case 'agendas':
      return objs.map((r) => normalizeAgenda(r)).filter((a) => !!a.id);
    case 'vehicles':
      return objs.map((r) => normalizeVehicle(r)).filter((v) => !!v.id);
    case 'equipment':
      return objs.map((r) => normalizeEquipment(r)).filter((e) => !!e.id);
    case 'drivers':
      return objs.map((r) => normalizeDriver(r)).filter((d) => !!d.id);
    case 'loans':
      return objs.map((r) => normalizeLoan(r)).filter((l) => !!l.id);
    case 'handovers':
      return objs.map((r) => normalizeHandover(r)).filter((h) => !!h.id);
    case 'maintenance':
      return objs.map((r) => normalizeMaintenance(r)).filter((m) => !!m.id);
    case 'fuelLogs':
      return objs.map((r) => normalizeFuelLog(r)).filter((f) => !!f.id);
    case 'actionItems':
      return objs.map((r) => normalizeActionItem(r)).filter((ai) => !!ai.id);
    case 'availabilities':
      return objs.map((r) => normalizeAvailability(r)).filter((av) => !!av.id);
    case 'budgetPlans':
      return objs.map((r) => normalizeBudgetPlan(r)).filter((bp) => !!bp.id);
    case 'budgetRealizations':
      return objs.map((r) => normalizeBudgetRealization(r)).filter((br) => !!br.id);
    case 'atkItems':
      return objs.map((r) => normalizeAtkItem(r)).filter((it) => !!it.id);
    case 'atkRequests':
      return objs.map((r) => normalizeAtkRequest(r)).filter((req) => !!req.id);
    case 'officialResidences':
      return objs.map((r) => normalizeOfficialResidence(r)).filter((res) => !!res.id);
    case 'residenceRequests':
      return objs.map((r) => normalizeResidenceRequest(r)).filter((req) => !!req.id);
    case 'notifications':
      return objs.map((r) => normalizeNotification(r)).filter((n) => !!n.id);
    case 'auditLogs':
      return objs.map((r) => normalizeAuditLog(r)).filter((al) => !!al.id);
  }
}

export function createDefaultSettings(): AppSettings {
  return {
    gasWebAppUrl: '',
    secondarySpreadsheetId: '',
    waAdminName: 'Dimas Pratama (Admin TURT)',
    waAdminPhone: '6281270001234',
    meetingRooms: [
      'Ruang Rapat Utama Lt. 2',
      'Ruang Rapat Lantai 1',
      'Aula Krakatau',
      'Ruang Rapat Bidang PPA',
      'Virtual / Zoom Meeting',
    ],
    kopSignatoryTitle: 'Kepala Bagian Umum',
    kopSignatoryName: 'Budi Santoso, S.E., M.Ak.',
    kopSignatoryNip: '19810412 200501 1 002',
  };
}

export function createEmptySnapshot(): NayakaSnapshot {
  return {
    users: [],
    units: [],
    categories: [],
    agendas: [],
    vehicles: [],
    equipment: [],
    drivers: [],
    loans: [],
    handovers: [],
    maintenance: [],
    fuelLogs: [],
    actionItems: [],
    availabilities: [],
    budgetPlans: [],
    budgetRealizations: [],
    atkItems: [],
    atkRequests: [],
    officialResidences: [],
    residenceRequests: [],
    notifications: [],
    auditLogs: [],
    settings: createDefaultSettings(),
  };
}

function sortSnapshotCollections(snap: NayakaSnapshot): NayakaSnapshot {
  return {
    ...snap,
    fuelLogs: [...snap.fuelLogs].sort((a, b) => `${b.tanggal}T${b.jam}`.localeCompare(`${a.tanggal}T${a.jam}`)),
    actionItems: [...snap.actionItems].sort((a, b) => a.tenggat.localeCompare(b.tenggat)),
    availabilities: [...snap.availabilities].sort((a, b) => b.tanggalMulai.localeCompare(a.tanggalMulai)),
    budgetRealizations: [...snap.budgetRealizations].sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    atkRequests: [...snap.atkRequests].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    residenceRequests: [...snap.residenceRequests].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    notifications: [...snap.notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    auditLogs: [...snap.auditLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
  };
}

export function normalizeRemoteSnapshot(
  data: Partial<Record<string, unknown[]>>,
  prevSettings?: AppSettings,
  lastSyncedAt?: string | null
): NayakaSnapshot {
  const next = createEmptySnapshot();
  const mapping: Array<[EntityStoreName, string]> = [
    ['users', 'Users'],
    ['units', 'Units'],
    ['categories', 'Categories'],
    ['agendas', 'Agendas'],
    ['vehicles', 'Vehicles'],
    ['equipment', 'Equipment'],
    ['drivers', 'Drivers'],
    ['loans', 'Loans'],
    ['handovers', 'Handovers'],
    ['maintenance', 'Maintenance'],
    ['fuelLogs', 'FuelLogs'],
    ['actionItems', 'ActionItems'],
    ['availabilities', 'Availabilities'],
    ['budgetPlans', 'BudgetPlans'],
    ['budgetRealizations', 'BudgetRealizations'],
    ['atkItems', 'AtkItems'],
    ['atkRequests', 'AtkRequests'],
    ['officialResidences', 'OfficialResidences'],
    ['residenceRequests', 'ResidenceRequests'],
    ['notifications', 'Notifications'],
    ['auditLogs', 'AuditLog'],
  ];

  for (const [store, sheet] of mapping) {
    const rows = data[sheet];
    if (Array.isArray(rows)) {
      (next[store] as unknown[]) = normalizeRemoteRows(store, rows);
    }
  }

  const baseSettings: AppSettings = {
    ...(prevSettings || createDefaultSettings()),
    gasWebAppUrl: '',
  };
  const remoteSettingsRows = data.Settings;
  if (Array.isArray(remoteSettingsRows)) {
    for (const row of remoteSettingsRows) {
      if (!row || typeof row !== 'object') continue;
      const obj = row as Record<string, unknown>;
      const k = asString(obj.key);
      const v = obj.value;
      if (k === 'secondarySpreadsheetId' && typeof v === 'string') {
        baseSettings.secondarySpreadsheetId = v.trim();
      }
      if (k === 'waAdminName' && typeof v === 'string' && v.trim()) baseSettings.waAdminName = v.trim();
      if (k === 'waAdminPhone' && typeof v === 'string' && v.trim()) baseSettings.waAdminPhone = v.trim();
      if (k === 'kopSignatoryTitle' && typeof v === 'string' && v.trim()) baseSettings.kopSignatoryTitle = v.trim();
      if (k === 'kopSignatoryName' && typeof v === 'string' && v.trim()) baseSettings.kopSignatoryName = v.trim();
      if (k === 'kopSignatoryNip' && typeof v === 'string' && v.trim()) baseSettings.kopSignatoryNip = v.trim();
      if (k === 'meetingRooms') {
        const rooms = asStringArray(v);
        if (rooms.length > 0) baseSettings.meetingRooms = rooms;
      }
    }
  }
  if (lastSyncedAt) {
    baseSettings.lastSyncedAt = lastSyncedAt;
  }
  next.settings = baseSettings;

  return sortSnapshotCollections(next);
}

export interface SnapshotOperation {
  type: 'upsert' | 'delete';
  sheet: string;
  record?: Record<string, unknown>;
  id?: string;
}

export function applyOperationsToSnapshot(
  snapshot: NayakaSnapshot,
  operations: SnapshotOperation[]
): NayakaSnapshot {
  const next: NayakaSnapshot = {
    ...snapshot,
    users: [...snapshot.users],
    units: [...snapshot.units],
    categories: [...snapshot.categories],
    agendas: [...snapshot.agendas],
    vehicles: [...snapshot.vehicles],
    equipment: [...snapshot.equipment],
    drivers: [...snapshot.drivers],
    loans: [...snapshot.loans],
    handovers: [...snapshot.handovers],
    maintenance: [...snapshot.maintenance],
    fuelLogs: [...snapshot.fuelLogs],
    actionItems: [...snapshot.actionItems],
    availabilities: [...snapshot.availabilities],
    budgetPlans: [...snapshot.budgetPlans],
    budgetRealizations: [...snapshot.budgetRealizations],
    atkItems: [...snapshot.atkItems],
    atkRequests: [...snapshot.atkRequests],
    officialResidences: [...snapshot.officialResidences],
    residenceRequests: [...snapshot.residenceRequests],
    notifications: [...snapshot.notifications],
    auditLogs: [...snapshot.auditLogs],
    settings: { ...snapshot.settings, gasWebAppUrl: '' },
  };

  for (const op of operations) {
    if (op.sheet === 'Settings' && op.type === 'upsert' && op.record) {
      const k = asString(op.record.key);
      const v = op.record.value;
      if (k === 'secondarySpreadsheetId' && typeof v === 'string') next.settings.secondarySpreadsheetId = v.trim();
      if (k === 'waAdminName' && typeof v === 'string') next.settings.waAdminName = v;
      if (k === 'waAdminPhone' && typeof v === 'string') next.settings.waAdminPhone = v;
      if (k === 'kopSignatoryTitle' && typeof v === 'string') next.settings.kopSignatoryTitle = v;
      if (k === 'kopSignatoryName' && typeof v === 'string') next.settings.kopSignatoryName = v;
      if (k === 'kopSignatoryNip' && typeof v === 'string') next.settings.kopSignatoryNip = v;
      if (k === 'meetingRooms') next.settings.meetingRooms = asStringArray(v);
      continue;
    }

    const store = SHEET_TO_STORE[op.sheet];
    if (!store) continue;

    if (op.type === 'upsert' && op.record) {
      const normalizedList = normalizeRemoteRows(store, [op.record]);
      const item = normalizedList[0] as { id: string } | undefined;
      if (!item) continue;
      const arr = next[store] as Array<{ id: string }>;
      const idx = arr.findIndex((r) => r.id === item.id);
      if (idx >= 0) {
        arr[idx] = item;
      } else {
        arr.push(item);
      }
    } else if (op.type === 'delete' && op.id) {
      const arr = next[store] as Array<{ id: string }>;
      (next[store] as Array<{ id: string }>) = arr.filter((r) => r.id !== op.id);
    }
  }

  return sortSnapshotCollections(next);
}

export function buildSettingsOperations(settings: AppSettings): SnapshotOperation[] {
  const entries: Array<{ key: string; value: unknown }> = [
    { key: 'secondarySpreadsheetId', value: settings.secondarySpreadsheetId || '' },
    { key: 'waAdminName', value: settings.waAdminName },
    { key: 'waAdminPhone', value: settings.waAdminPhone },
    { key: 'meetingRooms', value: settings.meetingRooms },
    { key: 'kopSignatoryTitle', value: settings.kopSignatoryTitle },
    { key: 'kopSignatoryName', value: settings.kopSignatoryName },
    { key: 'kopSignatoryNip', value: settings.kopSignatoryNip },
  ];
  return entries.map((record) => ({
    type: 'upsert',
    sheet: 'Settings',
    record,
  }));
}

export function loadStaticGasUrl(): string {
  try {
    return (sessionStorage.getItem(STATIC_GAS_SESSION_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveStaticGasUrl(url: string): void {
  try {
    sessionStorage.setItem(STATIC_GAS_SESSION_KEY, url.trim());
  } catch {
    // abaikan
  }
}

export function clearStaticGasUrl(): void {
  try {
    sessionStorage.removeItem(STATIC_GAS_SESSION_KEY);
  } catch {
    // abaikan
  }
}
