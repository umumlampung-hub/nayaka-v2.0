export type UserRole =
  | 'ADMIN'
  | 'SEKRETARIS_KANWIL'
  | 'SEKRETARIS_UNIT'
  | 'PENGELOLA_ASET'
  | 'PENGELOLA_DINAS_LUAR'
  | 'PENGELOLA_KEUANGAN'
  | 'KEPALA_KANWIL'
  | 'KEPALA_BAGIAN'
  | 'PEGAWAI'
  | 'PENGEMUDI'
  | 'TAMU';

export type AssetAuthority =
  | 'NONE'
  | 'KENDARAAN'
  | 'PERALATAN'
  | 'KEDUANYA'
  | 'ATK'
  | 'RUMAH_DINAS'
  | 'ATK_RUMAH_DINAS'
  | 'SEMUA';

export type UserStatus = 'PENDING' | 'AKTIF' | 'NONAKTIF';

export interface User {
  id: string;
  username: string;
  nama: string;
  email: string;
  passwordHash: string;
  salt: string;
  role: UserRole;
  unitId: string;
  kewenanganAset: AssetAuthority;
  jabatan: string;
  noHp: string;
  fotoUrl: string;
  status: UserStatus;
  resetCode?: string;
  createdAt: string;
}

export interface Unit {
  id: string;
  kode: string;
  nama: string;
  namaPimpinan: string;
  isActive: boolean;
}

export interface Category {
  id: string;
  nama: string;
  warna: string;
  isActive: boolean;
}

export type AgendaPriority = 'TINGGI' | 'SEDANG' | 'RENDAH';
export type AgendaStatus = 'AKTIF' | 'SELESAI' | 'DITUNDA' | 'DIBATALKAN';
export type LeaderProposalStatus = 'TIDAK_PERLU' | 'USULAN' | 'DISETUJUI' | 'DITOLAK' | 'REVISI';

export interface Agenda {
  id: string;
  batchId: string;
  tanggal: string; // YYYY-MM-DD (1 row per date)
  waktuMulai: string; // HH:mm
  waktuSelesai: string; // HH:mm
  judul: string;
  kategoriId: string;
  pimpinanIds: string[]; // Unit IDs of leaders involved (e.g. unit-kanwil, unit-umum, etc.)
  unitId: string; // Proposing / owning unit
  lokasi: string;
  tautanMeeting: string;
  tautanMateri: string;
  prioritas: AgendaPriority;
  status: AgendaStatus;
  statusUsulanPimpinan: LeaderProposalStatus;
  catatanSekretaris: string;
  butuhMobilDinas: boolean;
  linkedLoanId?: string;
  delegatedToUserId?: string;
  delegatedToName?: string;
  delegationNote?: string;
  notulensi?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ActionItemStatus = 'BELUM' | 'PROSES' | 'SELESAI';

export interface ActionItem {
  id: string;
  agendaId: string;
  judulTugas: string;
  picUserId?: string;
  picNama: string;
  unitId: string;
  tenggat: string; // YYYY-MM-DD
  status: ActionItemStatus;
  catatan: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type AssetCondition = 'BAIK' | 'PERAWATAN' | 'RUSAK';

export interface Vehicle {
  id: string;
  kode: string;
  nama: string;
  nopol: string;
  jenis: string;
  kapasitas: number;
  tahun: number;
  kondisi: AssetCondition;
  statusOperasional: 'TERSEDIA' | 'DIGUNAKAN' | 'MAINTENANCE';
  odometerSaatIni?: number;
  intervalServisKm?: number;
  lastServiceKm?: number;
  lastServiceDate?: string; // YYYY-MM-DD
  stnkJatuhTempo?: string; // YYYY-MM-DD
}

export type EquipmentCategory = 'LAPTOP' | 'KAMERA' | 'PROYEKTOR' | 'LAINNYA';

export interface Equipment {
  id: string;
  kode: string;
  nama: string;
  kategori: EquipmentCategory;
  spesifikasi: string;
  serialNumber: string;
  kondisi: AssetCondition;
  statusOperasional: 'TERSEDIA' | 'DIPINJAM' | 'MAINTENANCE';
}

export interface Driver {
  id: string;
  userId?: string;
  nama: string;
  noHp: string;
  status: 'TERSEDIA' | 'BERTUGAS' | 'LIBUR';
}

export type LoanType = 'KENDARAAN' | 'PERALATAN' | 'GABUNGAN';
export type LoanStatus = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK' | 'BERJALAN' | 'SELESAI' | 'DIBATALKAN';

export interface Loan {
  id: string;
  batchId: string;
  jenisPeminjaman: LoanType;
  tanggal: string; // YYYY-MM-DD
  waktuMulai: string; // HH:mm
  waktuSelesai: string; // HH:mm
  pemohonId: string;
  unitId: string;
  tujuanDaerah: string;
  alasanPenggunaan: string;
  jumlahPenumpang: number;
  vehicleId?: string;
  equipmentIds: string[];
  driverId?: string;
  usulanDriverId?: string;
  status: LoanStatus;
  catatanApproval?: string;
  approvedBy?: string;
  createdAt: string;
}

export interface Handover {
  id: string;
  loanId: string;
  driverId?: string;
  odometerAwal?: number;
  odometerAkhir?: number;
  kondisiAwal: string;
  kondisiAkhir?: string;
  kendala?: string;
  buktiFotoUrl?: string;
  waktuSerah: string;
  waktuKembali?: string;
  petugasSerah: string;
  petugasTerima?: string;
}

export type MaintenanceType = 'SERVIS_BERKALA' | 'PERBAIKAN' | 'PAJAK_STNK';

export interface MaintenanceRecord {
  id: string;
  asetTipe: 'KENDARAAN' | 'PERALATAN';
  asetId: string;
  jenisPemeliharaan?: MaintenanceType;
  odometerServis?: number;
  tanggalMulai: string;
  tanggalSelesai?: string;
  deskripsi: string;
  biaya: number;
  status: 'DIJADWALKAN' | 'PROSES' | 'SELESAI';
  dicatatOleh: string;
}

export type FuelType =
  | 'PERTAMAX'
  | 'PERTALITE'
  | 'PERTAMAX_TURBO'
  | 'DEXLITE'
  | 'PERTAMINA_DEX'
  | 'BIOSOLAR';

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  PERTAMAX: 'Pertamax (RON 92)',
  PERTALITE: 'Pertalite (RON 90)',
  PERTAMAX_TURBO: 'Pertamax Turbo (RON 98)',
  DEXLITE: 'Dexlite (CN 51)',
  PERTAMINA_DEX: 'Pertamina Dex (CN 53)',
  BIOSOLAR: 'Biosolar',
};

export interface FuelLog {
  id: string;
  vehicleId: string;
  tanggal: string; // YYYY-MM-DD (WIB)
  jam: string; // HH:mm (WIB)
  odometerKm: number;
  jenisBbm: FuelType;
  liter: number;
  nominalBiaya: number;
  spbu: string;
  driverId?: string;
  catatan: string;
  buktiFotoUrl?: string;
  dicatatOlehId: string;
  dicatatOlehNama: string;
  createdAt: string;
}

export type AvailabilityKind = 'DINAS_LUAR' | 'CUTI' | 'DIKLAT' | 'IZIN';
export type AvailabilityStatus = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK' | 'DIBATALKAN';
export type AvailabilitySubjectType = 'PIMPINAN' | 'PEGAWAI' | 'PENGEMUDI';

export const AVAILABILITY_KIND_LABELS: Record<AvailabilityKind, string> = {
  DINAS_LUAR: 'Dinas Luar',
  CUTI: 'Cuti',
  DIKLAT: 'Diklat / Tugas Belajar',
  IZIN: 'Izin / Keperluan Lain',
};

export const AVAILABILITY_KIND_CODES: Record<AvailabilityKind, string> = {
  DINAS_LUAR: 'DL',
  CUTI: 'CT',
  DIKLAT: 'DK',
  IZIN: 'IZ',
};

export interface AvailabilityEntry {
  id: string;
  subjekTipe: AvailabilitySubjectType;
  userId?: string;
  driverId?: string;
  subjekNama: string;
  unitId: string;
  jabatan: string;
  jenis: AvailabilityKind;
  tanggalMulai: string; // YYYY-MM-DD (WIB)
  tanggalSelesai: string; // YYYY-MM-DD (WIB)
  sepanjangHari: boolean;
  waktuMulai?: string; // HH:mm
  waktuSelesai?: string; // HH:mm
  tujuanAtauKeterangan: string;
  nomorSuratTugas?: string;
  penggantiNama?: string;
  status: AvailabilityStatus;
  catatanApproval?: string;
  approvedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type NotificationType =
  | 'AGENDA'
  | 'PEMINJAMAN'
  | 'BENTROK'
  | 'SISTEM'
  | 'KEUANGAN'
  | 'ATK_RUMDIN';

export interface AppNotification {
  id: string;
  targetUserId?: string;
  targetRole?: UserRole | 'ALL';
  judul: string;
  pesan: string;
  tipe: NotificationType;
  targetTab: MenuViewId;
  targetRecordId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userNama: string;
  role: UserRole;
  aksi: string;
  entitas: string;
  recordId: string;
  alasan?: string;
  detailPerubahan: string;
}

export interface AppSettings {
  gasWebAppUrl: string;
  secondarySpreadsheetId?: string;
  waAdminName: string;
  waAdminPhone: string;
  meetingRooms: string[];
  kopSignatoryTitle: string;
  kopSignatoryName: string;
  kopSignatoryNip: string;
  lastSyncedAt?: string;
}

export interface SyncQueueItem {
  id: string;
  type: 'upsert' | 'delete';
  sheet: string;
  record?: unknown;
  recordId?: string;
  createdAt: string;
}

export type QuarterNumber = 1 | 2 | 3 | 4;

export type ExpenseCategoryCode = '51' | '52' | '53';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategoryCode, string> = {
  '51': '51 · Belanja Pegawai',
  '52': '52 · Belanja Barang',
  '53': '53 · Belanja Modal',
};

export const EXPENSE_CATEGORY_SHORT_LABELS: Record<ExpenseCategoryCode, string> = {
  '51': 'Belanja Pegawai',
  '52': 'Belanja Barang',
  '53': 'Belanja Modal',
};

export function resolveExpenseCategory(
  rawJenis?: unknown,
  kodeAkun?: string
): ExpenseCategoryCode {
  const raw = String(rawJenis ?? '').trim();
  if (raw.startsWith('51')) return '51';
  if (raw.startsWith('52')) return '52';
  if (raw.startsWith('53')) return '53';
  const akun = String(kodeAkun ?? '').trim();
  if (/^51\b|\/\s*51/.test(akun) || akun.startsWith('51')) return '51';
  if (/^53\b|\/\s*53/.test(akun) || akun.startsWith('53')) return '53';
  return '52';
}

export interface BudgetPlan {
  id: string;
  tahunAnggaran: number;
  unitId: string;
  jenisBelanja: ExpenseCategoryCode;
  kodeAkun: string;
  namaProgram: string;
  paguTotal: number;
  rencanaQ1: number;
  rencanaQ2: number;
  rencanaQ3: number;
  rencanaQ4: number;
  catatan: string;
  updatedBy: string;
  updatedAt: string;
}

export interface BudgetRealization {
  id: string;
  tahunAnggaran: number;
  unitId: string;
  planId?: string;
  triwulan: QuarterNumber;
  tanggal: string; // YYYY-MM-DD (WIB)
  nomorDokumen: string;
  nominal: number;
  uraian: string;
  dicatatOleh: string;
  createdAt: string;
}

export type AtkCategory =
  | 'ALAT_TULIS'
  | 'KERTAS_CETAK'
  | 'PERLENGKAPAN_KANTOR'
  | 'TINTA_TONER'
  | 'LAINNYA';

export const ATK_CATEGORY_LABELS: Record<AtkCategory, string> = {
  ALAT_TULIS: 'Alat Tulis',
  KERTAS_CETAK: 'Kertas & Cetak',
  PERLENGKAPAN_KANTOR: 'Perlengkapan Kantor',
  TINTA_TONER: 'Tinta & Toner',
  LAINNYA: 'Lainnya',
};

export interface AtkItem {
  id: string;
  kode: string;
  nama: string;
  kategori: AtkCategory;
  satuan: string;
  stokTersedia: number;
  stokMinimum: number;
  keterangan: string;
  updatedAt: string;
}

export interface AtkRequestLine {
  itemId: string;
  namaBarang: string;
  satuan: string;
  jumlahDiminta: number;
  jumlahDisetujui?: number;
}

export type AtkRequestStatus = 'MENUNGGU' | 'DISETUJUI' | 'SELESAI' | 'DITOLAK' | 'DIBATALKAN';

export interface AtkRequest {
  id: string;
  pemohonId: string;
  unitId: string;
  tanggal: string; // YYYY-MM-DD (WIB)
  items: AtkRequestLine[];
  keperluan: string;
  status: AtkRequestStatus;
  catatanApproval?: string;
  approvedBy?: string;
  diserahkanOleh?: string;
  waktuSerah?: string;
  createdAt: string;
  updatedAt: string;
}

export type ResidenceGrade = 'GOL_I' | 'GOL_II' | 'GOL_III';
export type ResidenceStatus = 'TERSEDIA' | 'DIHUNI' | 'PERBAIKAN';

export const RESIDENCE_GRADE_LABELS: Record<ResidenceGrade, string> = {
  GOL_I: 'Golongan I (Jabatan)',
  GOL_II: 'Golongan II (Pelaksana/Kasi)',
  GOL_III: 'Golongan III (Umum)',
};

export interface OfficialResidence {
  id: string;
  kode: string;
  namaUnit: string;
  alamat: string;
  golongan: ResidenceGrade;
  kapasitasKamar: number;
  kondisi: AssetCondition;
  status: ResidenceStatus;
  penghuniUserId?: string;
  penghuniNama?: string;
  tanggalMulaiHuni?: string; // YYYY-MM-DD
  catatan: string;
  updatedAt: string;
}

export type ResidenceRequestType = 'PENEMPATAN' | 'PERBAIKAN' | 'PENGEMBALIAN';
export type ResidenceRequestStatus =
  | 'MENUNGGU'
  | 'DISETUJUI'
  | 'PROSES'
  | 'SELESAI'
  | 'DITOLAK'
  | 'DIBATALKAN';

export const RESIDENCE_REQUEST_TYPE_LABELS: Record<ResidenceRequestType, string> = {
  PENEMPATAN: 'Permohonan Penempatan / Huni',
  PERBAIKAN: 'Laporan Perbaikan / Pemeliharaan',
  PENGEMBALIAN: 'Pengembalian Kunci / Keluar',
};

export interface ResidenceRequest {
  id: string;
  jenis: ResidenceRequestType;
  residenceId?: string;
  pemohonId: string;
  unitId: string;
  tanggalPengajuan: string; // YYYY-MM-DD (WIB)
  alasanAtauKeluhan: string;
  estimasiBiaya?: number;
  status: ResidenceRequestStatus;
  catatanApproval?: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type MenuViewId =
  | 'dashboard'
  | 'ruang-pimpinan'
  | 'kalender'
  | 'manajemen-kehadiran'
  | 'analitik'
  | 'peminjaman'
  | 'atk-rumah-dinas'
  | 'pengelolaan-keuangan'
  | 'rekam-agenda'
  | 'kelola-user'
  | 'inventaris-baru'
  | 'kelola-driver'
  | 'cetak-laporan'
  | 'notifikasi'
  | 'pengaturan';

export interface ConflictDetail {
  tanggal: string;
  jenis: 'PIMPINAN' | 'RUANGAN' | 'KENDARAAN' | 'PERALATAN' | 'DRIVER';
  alasan: string;
  konflikDengan: string;
  waktu: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrator',
  SEKRETARIS_KANWIL: 'Sekretaris Kepala Kanwil',
  SEKRETARIS_UNIT: 'Sekretaris Bagian/Bidang',
  PENGELOLA_ASET: 'Pengelola Aset & Rumah Tangga',
  PENGELOLA_DINAS_LUAR: 'Pengelola Dinas Luar dan Cuti',
  PENGELOLA_KEUANGAN: 'Pengelola Keuangan',
  KEPALA_KANWIL: 'Kepala Kantor Wilayah',
  KEPALA_BAGIAN: 'Kepala Bagian/Bidang',
  PEGAWAI: 'Pegawai',
  PENGEMUDI: 'Pengemudi',
  TAMU: 'Tamu (Akses Tanpa Login)',
};

export const ASSET_AUTHORITY_LABELS: Record<AssetAuthority, string> = {
  NONE: 'Tidak Ada',
  KENDARAAN: 'Kendaraan Dinas Saja',
  PERALATAN: 'Peralatan Elektronik Saja',
  KEDUANYA: 'Kendaraan & Peralatan',
  ATK: 'ATK / Persediaan Saja',
  RUMAH_DINAS: 'Rumah Dinas Saja',
  ATK_RUMAH_DINAS: 'ATK & Rumah Dinas',
  SEMUA: 'Semua Aset (Kendaraan, Peralatan, ATK & Rumdin)',
};
