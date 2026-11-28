import {
  ActionItem,
  Agenda,
  AppNotification,
  AppSettings,
  AuditLogEntry,
  AvailabilityEntry,
  Category,
  Driver,
  Equipment,
  FuelLog,
  Handover,
  Loan,
  MaintenanceRecord,
  SyncQueueItem,
  Unit,
  User,
  Vehicle,
} from '../types/nayaka';
import { normalizeDateStr, normalizeTimeStr } from '../utils/dateWib';
import { normalizeImageUrl } from '../utils/imageUtils';
import { createInitialSeedDataset, SeedDataset } from './seedData';

const DB_NAME = 'NayakaDB_v2';
const DB_VERSION = 4;
const DELETED_SEED_USERS_KEY = 'nayaka_deleted_seed_user_ids';

function getDeletedSeedUserIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_SEED_USERS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((v) => String(v))) : new Set();
  } catch {
    return new Set();
  }
}

export function markDeletedUserId(userId: string): void {
  try {
    const current = getDeletedSeedUserIds();
    current.add(userId);
    localStorage.setItem(DELETED_SEED_USERS_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // abaikan jika storage diblokir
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
  | 'notifications'
  | 'auditLogs'
  | 'settings'
  | 'syncQueue';

const STORES: StoreName[] = [
  'users',
  'units',
  'categories',
  'agendas',
  'vehicles',
  'equipment',
  'drivers',
  'loans',
  'handovers',
  'maintenance',
  'fuelLogs',
  'actionItems',
  'availabilities',
  'notifications',
  'auditLogs',
  'settings',
  'syncQueue',
];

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

function normalizeRemoteRows(
  store: Exclude<StoreName, 'settings' | 'syncQueue'>,
  rows: unknown[]
): unknown[] {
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
    case 'notifications':
      return objs.map((r) => normalizeNotification(r)).filter((n) => !!n.id);
    case 'auditLogs':
      return objs.map((r) => normalizeAuditLog(r)).filter((al) => !!al.id);
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      STORES.forEach((store) => {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: store === 'settings' ? 'key' : 'id' });
        }
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllFromStore<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const os = tx.objectStore(store);
    const req = os.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(store: StoreName, item: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function putManyInStore<T>(store: StoreName, items: T[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    items.forEach((item) => os.put(item));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(store: StoreName, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(store: StoreName): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface NayakaSnapshot extends SeedDataset {
  syncQueue: SyncQueueItem[];
}

export const STORE_TO_SHEET: Record<Exclude<StoreName, 'syncQueue'>, string> = {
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
  notifications: 'Notifications',
  auditLogs: 'AuditLog',
  settings: 'Settings',
};

function findMissingSeedDemoUsers(currentUsers: User[], seedUsers: User[]): User[] {
  const existingIds = new Set(currentUsers.map((u) => u.id));
  const existingUsernames = new Set(currentUsers.map((u) => u.username.toLowerCase()));
  const deletedIds = getDeletedSeedUserIds();
  return seedUsers.filter(
    (su) => !deletedIds.has(su.id) && !existingIds.has(su.id) && !existingUsernames.has(su.username.toLowerCase())
  );
}

export async function initializeAndLoadDb(): Promise<NayakaSnapshot> {
  const existingUsers = await getAllFromStore<User>('users');
  if (existingUsers.length === 0) {
    const seed = await createInitialSeedDataset();
    await putManyInStore('users', seed.users);
    await putManyInStore('units', seed.units);
    await putManyInStore('categories', seed.categories);
    await putManyInStore('agendas', seed.agendas);
    await putManyInStore('vehicles', seed.vehicles);
    await putManyInStore('equipment', seed.equipment);
    await putManyInStore('drivers', seed.drivers);
    await putManyInStore('loans', seed.loans);
    await putManyInStore('handovers', seed.handovers);
    await putManyInStore('maintenance', seed.maintenance);
    await putManyInStore('fuelLogs', seed.fuelLogs);
    await putManyInStore('actionItems', seed.actionItems);
    await putManyInStore('availabilities', seed.availabilities);
    await putManyInStore('notifications', seed.notifications);
    await putManyInStore('auditLogs', seed.auditLogs);
    await putInStore('settings', { key: 'app_settings', value: seed.settings });
  } else {
    const seed = await createInitialSeedDataset();
    const missingDemoUsers = findMissingSeedDemoUsers(
      existingUsers.map((u) => normalizeUser(u as User & Record<string, unknown>)),
      seed.users
    );
    if (missingDemoUsers.length > 0) {
      await putManyInStore('users', missingDemoUsers);
    }
    const existingAvail = await getAllFromStore<AvailabilityEntry>('availabilities');
    if (existingAvail.length === 0 && seed.availabilities.length > 0) {
      await putManyInStore('availabilities', seed.availabilities);
    }
  }

  return loadAllSnapshot();
}

export async function loadAllSnapshot(): Promise<NayakaSnapshot> {
  const [
    rawUsers,
    rawUnits,
    rawCategories,
    rawAgendas,
    rawVehicles,
    rawEquipment,
    rawDrivers,
    rawLoans,
    rawHandovers,
    rawMaintenance,
    rawFuelLogs,
    rawActionItems,
    rawAvailabilities,
    rawNotifications,
    rawAuditLogs,
    settingsRows,
    syncQueue,
  ] = await Promise.all([
    getAllFromStore<User>('users'),
    getAllFromStore<Unit>('units'),
    getAllFromStore<Category>('categories'),
    getAllFromStore<Agenda>('agendas'),
    getAllFromStore<Vehicle>('vehicles'),
    getAllFromStore<Equipment>('equipment'),
    getAllFromStore<Driver>('drivers'),
    getAllFromStore<Loan>('loans'),
    getAllFromStore<Handover>('handovers'),
    getAllFromStore<MaintenanceRecord>('maintenance'),
    getAllFromStore<FuelLog>('fuelLogs'),
    getAllFromStore<ActionItem>('actionItems'),
    getAllFromStore<AvailabilityEntry>('availabilities'),
    getAllFromStore<AppNotification>('notifications'),
    getAllFromStore<AuditLogEntry>('auditLogs'),
    getAllFromStore<{ key: string; value: AppSettings }>('settings'),
    getAllFromStore<SyncQueueItem>('syncQueue'),
  ]);

  const users = rawUsers.map((u) => normalizeUser(u as User & Record<string, unknown>));
  const units = rawUnits.map((u) => normalizeUnit(u as Unit & Record<string, unknown>));
  const categories = rawCategories.map((c) => normalizeCategory(c as Category & Record<string, unknown>));
  const agendas = rawAgendas.map((a) => normalizeAgenda(a as Agenda & Record<string, unknown>));
  const vehicles = rawVehicles.map((v) => normalizeVehicle(v as Vehicle & Record<string, unknown>));
  const equipment = rawEquipment.map((e) => normalizeEquipment(e as Equipment & Record<string, unknown>));
  const drivers = rawDrivers.map((d) => normalizeDriver(d as Driver & Record<string, unknown>));
  const loans = rawLoans.map((l) => normalizeLoan(l as Loan & Record<string, unknown>));
  const handovers = rawHandovers.map((h) => normalizeHandover(h as Handover & Record<string, unknown>));
  const maintenance = rawMaintenance.map((m) => normalizeMaintenance(m as MaintenanceRecord & Record<string, unknown>));
  const fuelLogs = rawFuelLogs.map((f) => normalizeFuelLog(f as FuelLog & Record<string, unknown>));
  const actionItems = rawActionItems.map((ai) => normalizeActionItem(ai as ActionItem & Record<string, unknown>));
  const availabilities = rawAvailabilities.map((av) => normalizeAvailability(av as AvailabilityEntry & Record<string, unknown>));
  const notifications = rawNotifications.map((n) => normalizeNotification(n as AppNotification & Record<string, unknown>));
  const auditLogs = rawAuditLogs.map((al) => normalizeAuditLog(al as AuditLogEntry & Record<string, unknown>));

  const defaultSettings: AppSettings = {
    gasWebAppUrl: '',
    waAdminName: 'Dimas Pratama (Admin TURT)',
    waAdminPhone: '6281270001234',
    meetingRooms: ['Ruang Rapat Utama Lt. 2', 'Ruang Rapat Lantai 1', 'Aula Krakatau', 'Ruang Rapat Bidang PPA', 'Virtual / Zoom Meeting'],
    kopSignatoryTitle: 'Kepala Bagian Umum',
    kopSignatoryName: 'Budi Santoso, S.E., M.Ak.',
    kopSignatoryNip: '19810412 200501 1 002',
  };

  const rawSettings = settingsRows.find((r) => r.key === 'app_settings')?.value;
  const settings: AppSettings = {
    ...defaultSettings,
    ...(rawSettings || {}),
    gasWebAppUrl: '', // URL GAS dikelola aman di server, tidak disimpan di browser
  };

  return {
    users,
    units,
    categories,
    agendas,
    vehicles,
    equipment,
    drivers,
    loans,
    handovers,
    maintenance,
    fuelLogs: fuelLogs.sort((a, b) => `${b.tanggal}T${b.jam}`.localeCompare(`${a.tanggal}T${a.jam}`)),
    actionItems: actionItems.sort((a, b) => a.tenggat.localeCompare(b.tenggat)),
    availabilities: availabilities.sort((a, b) => b.tanggalMulai.localeCompare(a.tanggalMulai)),
    notifications: notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    auditLogs: auditLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    settings,
    syncQueue,
  };
}

export async function upsertEntity<T extends { id: string }>(
  store: Exclude<StoreName, 'settings' | 'syncQueue'>,
  record: T,
  enqueueSync = true
): Promise<void> {
  await putInStore(store, record);
  if (enqueueSync) {
    const queueItem: SyncQueueItem = {
      id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'upsert',
      sheet: STORE_TO_SHEET[store],
      record,
      createdAt: new Date().toISOString(),
    };
    await putInStore('syncQueue', queueItem);
  }
}

export async function upsertManyEntities<T extends { id: string }>(
  store: Exclude<StoreName, 'settings' | 'syncQueue'>,
  records: T[],
  enqueueSync = true
): Promise<void> {
  await putManyInStore(store, records);
  if (enqueueSync && records.length > 0) {
    const queueItems: SyncQueueItem[] = records.map((record, idx) => ({
      id: `sq-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'upsert',
      sheet: STORE_TO_SHEET[store],
      record,
      createdAt: new Date().toISOString(),
    }));
    await putManyInStore('syncQueue', queueItems);
  }
}

export async function deleteEntity(
  store: Exclude<StoreName, 'settings' | 'syncQueue'>,
  id: string,
  enqueueSync = true
): Promise<void> {
  await deleteFromStore(store, id);
  if (enqueueSync) {
    const queueItem: SyncQueueItem = {
      id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'delete',
      sheet: STORE_TO_SHEET[store],
      recordId: id,
      createdAt: new Date().toISOString(),
    };
    await putInStore('syncQueue', queueItem);
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  const sanitized: AppSettings = { ...settings, gasWebAppUrl: '' };
  await putInStore('settings', { key: 'app_settings', value: sanitized });
}

export async function loadStaticGasUrl(): Promise<string> {
  try {
    const rows = await getAllFromStore<{ key: string; value: unknown }>('settings');
    const row = rows.find((r) => r.key === 'static_gas_url');
    return typeof row?.value === 'string' ? row.value.trim() : '';
  } catch {
    return '';
  }
}

export async function saveStaticGasUrl(url: string): Promise<void> {
  await putInStore('settings', { key: 'static_gas_url', value: url.trim() });
}

export async function clearStaticGasUrl(): Promise<void> {
  try {
    await deleteFromStore('settings', 'static_gas_url');
  } catch {
    // abaikan jika belum ada
  }
}

export async function enqueueSettingsSync(settings: AppSettings): Promise<void> {
  const entries: Array<{ key: string; value: unknown }> = [
    { key: 'waAdminName', value: settings.waAdminName },
    { key: 'waAdminPhone', value: settings.waAdminPhone },
    { key: 'meetingRooms', value: settings.meetingRooms },
    { key: 'kopSignatoryTitle', value: settings.kopSignatoryTitle },
    { key: 'kopSignatoryName', value: settings.kopSignatoryName },
    { key: 'kopSignatoryNip', value: settings.kopSignatoryNip },
  ];
  const queueItems: SyncQueueItem[] = entries.map((record, idx) => ({
    id: `sq-${Date.now()}-set-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'upsert',
    sheet: 'Settings',
    record,
    createdAt: new Date().toISOString(),
  }));
  await putManyInStore('syncQueue', queueItems);
}

export async function clearSyncQueueItems(ids: string[]): Promise<void> {
  for (const id of ids) {
    await deleteFromStore('syncQueue', id);
  }
}

export async function replaceAllFromRemote(data: Partial<Record<string, unknown[]>>): Promise<void> {
  const mapping: Array<[Exclude<StoreName, 'settings' | 'syncQueue'>, string]> = [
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
    ['notifications', 'Notifications'],
    ['auditLogs', 'AuditLog'],
  ];

  for (const [store, sheet] of mapping) {
    const rows = data[sheet];
    if (Array.isArray(rows) && rows.length > 0) {
      const normalized = normalizeRemoteRows(store, rows);
      if (normalized.length === 0) continue;

      if (store === 'users') {
        const remoteUsers = normalized as User[];
        const seed = await createInitialSeedDataset();
        const missingDemoUsers = findMissingSeedDemoUsers(remoteUsers, seed.users);
        const existingLocalUsers = await getAllFromStore<User>('users');
        const localById = new Map<string, User>();
        existingLocalUsers.forEach((lu) => {
          const norm = normalizeUser(lu as User & Record<string, unknown>);
          localById.set(norm.id, norm);
        });
        const remoteIds = new Set(remoteUsers.map((u) => u.id));
        const remoteUsernames = new Set(remoteUsers.map((u) => u.username.toLowerCase()));
        const seedIds = new Set(seed.users.map((u) => u.id));
        const preservedLocalDemoUsers = Array.from(localById.values()).filter(
          (u) =>
            seedIds.has(u.id) &&
            !remoteIds.has(u.id) &&
            !remoteUsernames.has(u.username.toLowerCase())
        );

        const mergedById = new Map<string, User>();
        missingDemoUsers.forEach((u) => mergedById.set(u.id, u));
        preservedLocalDemoUsers.forEach((u) => mergedById.set(u.id, u));
        remoteUsers.forEach((u) => {
          const existingLocal = localById.get(u.id);
          mergedById.set(u.id, {
            ...u,
            passwordHash: u.passwordHash || existingLocal?.passwordHash || '',
            salt: u.salt || existingLocal?.salt || '',
          });
        });

        await clearStore('users');
        await putManyInStore('users', Array.from(mergedById.values()));
      } else {
        await clearStore(store);
        await putManyInStore(store, normalized);
      }
    }
  }

  // Sinkronkan pengaturan non-rahasia (WhatsApp, Ruang Rapat, Penandatangan PDF)
  const remoteSettingsRows = data.Settings;
  if (Array.isArray(remoteSettingsRows) && remoteSettingsRows.length > 0) {
    const existingRows = await getAllFromStore<{ key: string; value: AppSettings }>('settings');
    const currentSettings = existingRows.find((r) => r.key === 'app_settings')?.value ?? {
      gasWebAppUrl: '',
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
    const nextSettings: AppSettings = { ...currentSettings, gasWebAppUrl: '' };
    for (const row of remoteSettingsRows) {
      if (!row || typeof row !== 'object') continue;
      const obj = row as Record<string, unknown>;
      const k = asString(obj.key);
      const v = obj.value;
      if (k === 'waAdminName' && typeof v === 'string' && v.trim()) nextSettings.waAdminName = v.trim();
      if (k === 'waAdminPhone' && typeof v === 'string' && v.trim()) nextSettings.waAdminPhone = v.trim();
      if (k === 'kopSignatoryTitle' && typeof v === 'string' && v.trim()) nextSettings.kopSignatoryTitle = v.trim();
      if (k === 'kopSignatoryName' && typeof v === 'string' && v.trim()) nextSettings.kopSignatoryName = v.trim();
      if (k === 'kopSignatoryNip' && typeof v === 'string' && v.trim()) nextSettings.kopSignatoryNip = v.trim();
      if (k === 'meetingRooms') {
        const rooms = asStringArray(v);
        if (rooms.length > 0) nextSettings.meetingRooms = rooms;
      }
    }
    await saveAppSettings(nextSettings);
  }
}

export async function resetDatabaseToSeed(): Promise<NayakaSnapshot> {
  try {
    localStorage.removeItem(DELETED_SEED_USERS_KEY);
  } catch {
    // abaikan jika storage diblokir
  }
  for (const store of STORES) {
    await clearStore(store);
  }
  return initializeAndLoadDb();
}
