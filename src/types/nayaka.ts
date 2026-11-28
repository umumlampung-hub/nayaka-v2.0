export type UserRole =
  | 'ADMIN'
  | 'SEKRETARIS_KANWIL'
  | 'SEKRETARIS_UNIT'
  | 'PENGELOLA_ASET'
  | 'PENGELOLA_DINAS_LUAR'
  | 'KEPALA_KANWIL'
  | 'KEPALA_BAGIAN'
  | 'PEGAWAI'
  | 'PENGEMUDI'
  | 'TAMU';

export type AssetAuthority = 'NONE' | 'KENDARAAN' | 'PERALATAN' | 'KEDUANYA';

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

export type NotificationType = 'AGENDA' | 'PEMINJAMAN' | 'BENTROK' | 'SISTEM';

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

export type MenuViewId =
  | 'dashboard'
  | 'ruang-pimpinan'
  | 'kalender'
  | 'analitik'
  | 'peminjaman'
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
  PENGELOLA_ASET: 'Pengelola Kendaraan & Peralatan',
  PENGELOLA_DINAS_LUAR: 'Pengelola Dinas Luar dan Cuti',
  KEPALA_KANWIL: 'Kepala Kantor Wilayah',
  KEPALA_BAGIAN: 'Kepala Bagian/Bidang',
  PEGAWAI: 'Pegawai',
  PENGEMUDI: 'Pengemudi',
  TAMU: 'Tamu (Akses Tanpa Login)',
};
