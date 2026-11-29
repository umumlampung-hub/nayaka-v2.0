import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionItem,
  ActionItemStatus,
  Agenda,
  AgendaStatus,
  AppNotification,
  AppSettings,
  AssetAuthority,
  AtkItem,
  AtkRequest,
  AtkRequestLine,
  AtkRequestStatus,
  AuditLogEntry,
  AvailabilityEntry,
  AvailabilityKind,
  AvailabilityStatus,
  AvailabilitySubjectType,
  AVAILABILITY_KIND_LABELS,
  BudgetPlan,
  BudgetRealization,
  Category,
  ConflictDetail,
  Driver,
  Equipment,
  FuelLog,
  FuelType,
  Handover,
  LeaderProposalStatus,
  Loan,
  LoanType,
  MaintenanceRecord,
  MenuViewId,
  OfficialResidence,
  ResidenceRequest,
  ResidenceRequestStatus,
  ResidenceRequestType,
  Unit,
  User,
  UserRole,
  UserStatus,
  Vehicle,
} from '../types/nayaka';
import {
  applyOperationsToSnapshot,
  buildSettingsOperations,
  cleanupLegacyIndexedDb,
  createEmptySnapshot,
  EntityStoreName,
  NayakaSnapshot,
  normalizeRemoteSnapshot,
  SnapshotOperation,
  STORE_TO_SHEET,
} from '../services/db';
import { detectAgendaConflicts, detectLoanConflicts, findAvailableVehicleAndDriver } from '../services/conflictEngine';

const loadSeedDataset = async (): Promise<NayakaSnapshot> => {
  const mod = await import('../services/seedData');
  return mod.createInitialSeedDataset();
};
import {
  changeServerPassword,
  clearServerGasUrl,
  commitOperationsToGas,
  fetchAdminBackupSnapshot,
  fetchServerBootstrap,
  fetchServerGasStatus,
  pullSnapshotFromGas,
  restoreBackupSnapshot,
  safeParseJsonResponse,
  saveServerGasUrl,
  ServerGasStatus,
  testServerGasConnection,
  uploadImageToDriveOrDataUrl,
} from '../services/gasSync';
import {
  BackupFormat,
  BackupSheetsMap,
  exportBackupCsv,
  exportBackupExcel,
  exportBackupJson,
  RestoreMode,
  snapshotToSheetsMap,
} from '../utils/backupRestore';
import { generateSalt, generateSecretResetCode, hashPassword, uid, verifyPassword } from '../utils/crypto';
import { addDaysWib, expandDateRange, formatTanggalId, getGreetingWib, nowWibIso, todayWib } from '../utils/dateWib';
import { buildAllFleetReports } from '../utils/fleetAnalytics';
import {
  canAccessAtkOrResidence,
  canAccessMenu,
  canApproveAvailability,
  canApproveEquipmentLoan,
  canApproveLeaderProposal,
  canApproveLoan,
  canApproveVehicleLoan,
  canCancelOwnLoan,
  canCreateAgenda,
  canDelegateAgenda,
  canEditMinutesOrActionItem,
  canManageAtk,
  canManageDrivers,
  canManageEquipment,
  canManageFinance,
  canManageResidence,
  canManageVehicles,
  canModifyAgenda,
  canModifyAvailability,
  canQuickFlagAgenda,
  canRecordFuel,
  canSubmitAvailability,
  canSubmitLoan,
  canUpdateActionItemStatus,
  isActionItemInUnitScope,
  isAdmin,
  isGuest,
} from '../utils/rbac';
import { ToastItem } from '../components/common/ToastStack';

const SESSION_KEY = 'nayaka_active_user_id';
const SERVER_TOKEN_KEY = 'nayaka_server_token';
const THEME_KEY = 'nayaka_theme_mode';
const AUTO_PULL_INTERVAL_MS = 60 * 1000;
const RESUME_MIN_STALE_MS = 15 * 1000;

export interface IntegratedVehicleAllocation {
  vehicleId: string;
  driverId?: string;
  tujuanDaerah?: string;
  alasanPenggunaan?: string;
  jumlahPenumpang?: number;
}

export interface SaveAgendaPayload {
  id?: string;
  tanggalMulai: string;
  tanggalSelesai?: string;
  waktuMulai: string;
  waktuSelesai: string;
  judul: string;
  kategoriId: string;
  pimpinanIds: string[];
  unitId: string;
  lokasi: string;
  tautanMeeting: string;
  tautanMateri: string;
  prioritas: Agenda['prioritas'];
  statusUsulanPimpinan: LeaderProposalStatus;
  catatanSekretaris: string;
  butuhMobilDinas: boolean;
  alokasiMobil?: IntegratedVehicleAllocation;
  alasanKoreksi?: string;
}

export interface SaveLoanPayload {
  tanggalMulai: string;
  tanggalSelesai?: string;
  waktuMulai: string;
  waktuSelesai: string;
  jenisPeminjaman: LoanType;
  tujuanDaerah: string;
  alasanPenggunaan: string;
  jumlahPenumpang: number;
  vehicleId?: string;
  equipmentIds: string[];
  usulanDriverId?: string;
}

export interface SaveFuelLogPayload {
  vehicleId: string;
  tanggal: string;
  jam: string;
  odometerKm: number;
  jenisBbm: FuelType;
  liter: number;
  nominalBiaya: number;
  spbu: string;
  driverId?: string;
  catatan: string;
  fotoFile?: File | null;
}

export type SaveMaintenancePayload = Omit<MaintenanceRecord, 'id' | 'dicatatOleh'> & {
  id?: string;
  newStnkJatuhTempo?: string;
};

export interface SaveAvailabilityPayload {
  id?: string;
  subjekTipe: AvailabilitySubjectType;
  userId?: string;
  driverId?: string;
  subjekNama: string;
  unitId: string;
  jabatan: string;
  jenis: AvailabilityKind;
  tanggalMulai: string;
  tanggalSelesai: string;
  sepanjangHari: boolean;
  waktuMulai?: string;
  waktuSelesai?: string;
  tujuanAtauKeterangan: string;
  nomorSuratTugas?: string;
  penggantiNama?: string;
  status?: AvailabilityStatus;
}

interface NayakaContextValue {
  isBooting: boolean;
  isDark: boolean;
  toggleTheme: () => void;
  currentUser: User | null;
  activeMenu: MenuViewId;
  setActiveMenu: (menu: MenuViewId) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  data: NayakaSnapshot;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  isSyncing: boolean;
  gasStatus: ServerGasStatus;
  serverAuthActive: boolean;
  refreshGasStatus: () => Promise<ServerGasStatus | null>;
  saveServerGasConfig: (
    gasWebAppUrl: string,
    adminCredentials?: { adminUsername?: string; adminPassword?: string }
  ) => Promise<{ ok: boolean; message?: string; error?: string; requireAdminPassword?: boolean }>;
  clearServerGasConfig: () => Promise<{ ok: boolean; message?: string; error?: string }>;
  testServerGasConfig: () => Promise<{ ok: boolean; message?: string; error?: string; authRequired?: boolean }>;
  syncNow: (direction?: 'push' | 'pull' | 'both', options?: { silent?: boolean; forcePull?: boolean }) => Promise<void>;
  reauthModalOpen: boolean;
  reauthReason: string;
  openReauthModal: (reason?: string, pendingAction?: 'sync' | 'test-gas') => void;
  closeReauthModal: () => void;
  completeServerReauth: (password: string) => Promise<{ ok: boolean; error?: string }>;

  // Auth
  login: (usernameOrEmail: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  enterAsGuest: () => void;
  logout: () => void;
  registerUser: (input: {
    nama: string;
    username: string;
    email: string;
    unitId: string;
    jabatan: string;
    noHp: string;
    password: string;
    fotoFile?: File | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; code?: string; error?: string }>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  updateOwnProfilePhoto: (file: File) => Promise<{ ok: boolean; error?: string }>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;

  // Agendas & Executive Features
  saveAgenda: (payload: SaveAgendaPayload) => Promise<{ ok: boolean; conflicts?: ConflictDetail[]; error?: string; createdIds?: string[] }>;
  quickFlagAgenda: (agendaId: string, status: AgendaStatus, reason?: string) => Promise<void>;
  duplicateAgendaNextDay: (agendaId: string) => Promise<{ ok: boolean; error?: string; conflicts?: ConflictDetail[] }>;
  deleteAgenda: (agendaId: string, reason?: string) => Promise<void>;
  decideLeaderProposal: (agendaId: string, decision: Exclude<LeaderProposalStatus, 'TIDAK_PERLU' | 'USULAN'>, note: string) => Promise<void>;
  delegateAgenda: (
    agendaId: string,
    payload: { delegatedToUserId?: string; delegatedToName: string; delegationNote: string }
  ) => Promise<void>;
  saveAgendaMinutes: (agendaId: string, notulensi: string) => Promise<void>;
  saveActionItem: (payload: {
    id?: string;
    agendaId: string;
    judulTugas: string;
    picUserId?: string;
    picNama: string;
    unitId: string;
    tenggat: string;
    status: ActionItemStatus;
    catatan: string;
  }) => Promise<void>;
  deleteActionItem: (actionItemId: string) => Promise<void>;

  // Availability (Dinas Luar / Cuti / Diklat / Izin)
  saveAvailability: (payload: SaveAvailabilityPayload) => Promise<{ ok: boolean; error?: string }>;
  decideAvailability: (id: string, decision: 'DISETUJUI' | 'DITOLAK', note?: string) => Promise<{ ok: boolean; error?: string }>;
  deleteAvailability: (id: string) => Promise<void>;

  // Loans, Handovers, Maintenance
  submitLoan: (payload: SaveLoanPayload) => Promise<{ ok: boolean; conflicts?: ConflictDetail[]; error?: string; createdLoans?: Loan[] }>;
  approveOrRejectLoan: (
    loanId: string,
    decision: 'DISETUJUI' | 'DITOLAK',
    updates: { vehicleId?: string; equipmentIds?: string[]; driverId?: string; catatanApproval: string }
  ) => Promise<{ ok: boolean; error?: string; conflicts?: ConflictDetail[] }>;
  cancelLoan: (loanId: string) => Promise<void>;
  recordDriverStartTrip: (loanId: string, odometerAwal: number, kondisiAwal: string) => Promise<void>;
  recordDriverCompleteTrip: (
    loanId: string,
    odometerAkhir: number,
    kondisiAkhir: string,
    kendala: string,
    fotoFile?: File | null
  ) => Promise<void>;
  recordEquipmentHandover: (loanId: string, mode: 'SERAH' | 'KEMBALI', kondisi: string, kendala?: string) => Promise<void>;
  saveMaintenance: (record: SaveMaintenancePayload) => Promise<void>;
  saveFuelLog: (payload: SaveFuelLogPayload) => Promise<{ ok: boolean; error?: string }>;
  deleteFuelLog: (id: string) => Promise<void>;

  // Pengelolaan Keuangan (Triwulanan Akumulatif)
  saveBudgetPlan: (
    plan: Omit<BudgetPlan, 'id' | 'updatedBy' | 'updatedAt'> & { id?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteBudgetPlan: (id: string) => Promise<{ ok: boolean; error?: string }>;
  saveBudgetRealization: (
    realization: Omit<BudgetRealization, 'id' | 'dicatatOleh' | 'createdAt'> & { id?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteBudgetRealization: (id: string) => Promise<{ ok: boolean; error?: string }>;

  // ATK & Rumah Dinas
  saveAtkItem: (
    item: Omit<AtkItem, 'id' | 'updatedAt'> & { id?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteAtkItem: (id: string) => Promise<{ ok: boolean; error?: string }>;
  submitAtkRequest: (payload: {
    tanggal: string;
    items: AtkRequestLine[];
    keperluan: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  decideAtkRequest: (
    requestId: string,
    decision: Extract<AtkRequestStatus, 'DISETUJUI' | 'SELESAI' | 'DITOLAK'>,
    options?: {
      catatanApproval?: string;
      approvedQuantities?: Record<string, number>;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelAtkRequest: (requestId: string) => Promise<void>;

  saveOfficialResidence: (
    residence: Omit<OfficialResidence, 'id' | 'updatedAt'> & { id?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteOfficialResidence: (id: string) => Promise<{ ok: boolean; error?: string }>;
  submitResidenceRequest: (payload: {
    jenis: ResidenceRequestType;
    residenceId?: string;
    tanggalPengajuan: string;
    alasanAtauKeluhan: string;
    estimasiBiaya?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  decideResidenceRequest: (
    requestId: string,
    decision: Extract<ResidenceRequestStatus, 'DISETUJUI' | 'PROSES' | 'SELESAI' | 'DITOLAK'>,
    options?: {
      residenceId?: string;
      catatanApproval?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelResidenceRequest: (requestId: string) => Promise<void>;

  // Master Data & Admin
  saveVehicle: (vehicle: Omit<Vehicle, 'id'> & { id?: string }) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  saveEquipment: (eq: Omit<Equipment, 'id'> & { id?: string }) => Promise<void>;
  deleteEquipment: (id: string) => Promise<void>;
  saveDriver: (driver: Omit<Driver, 'id'> & { id?: string }) => Promise<void>;
  deleteDriver: (id: string) => Promise<void>;
  updateUserAdmin: (userId: string, patch: { role?: UserRole; unitId?: string; kewenanganAset?: AssetAuthority; status?: UserStatus; alasan?: string }) => Promise<void>;
  adminCreateUser: (input: {
    nama: string;
    username: string;
    email: string;
    unitId: string;
    role: UserRole;
    kewenanganAset: AssetAuthority;
    jabatan: string;
    noHp: string;
    status: UserStatus;
    password: string;
    fotoFile?: File | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  adminUpdateUserProfile: (
    userId: string,
    input: {
      nama: string;
      username: string;
      email: string;
      unitId: string;
      role: UserRole;
      kewenanganAset: AssetAuthority;
      jabatan: string;
      noHp: string;
      status: UserStatus;
      newPassword?: string;
      fotoFile?: File | null;
      removePhoto?: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteUserAdmin: (userId: string) => Promise<{ ok: boolean; error?: string }>;
  saveUnit: (unit: Omit<Unit, 'id'> & { id?: string }) => Promise<void>;
  deleteUnit: (id: string) => Promise<{ ok: boolean; error?: string }>;
  saveCategory: (category: Omit<Category, 'id'> & { id?: string }) => Promise<void>;
  deleteCategory: (id: string) => Promise<{ ok: boolean; error?: string }>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  exportBackupData: (
    format: BackupFormat,
    selectedSheets?: string[]
  ) => Promise<{
    ok: boolean;
    filename?: string;
    totalSheets?: number;
    totalRows?: number;
    error?: string;
  }>;
  restoreBackupData: (
    sheets: BackupSheetsMap,
    mode: RestoreMode,
    selectedSheets?: string[]
  ) => Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    totalRecords?: number;
    restoredSheets?: string[];
  }>;
  resetDemoData: () => Promise<void>;

  // Notifications
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  unreadNotificationsCount: number;
}

const NayakaContext = createContext<NayakaContextValue | null>(null);

function createGuestUser(): User {
  return {
    id: 'usr-tamu',
    username: 'tamu',
    nama: 'Sekelik',
    email: '',
    passwordHash: '',
    salt: '',
    role: 'TAMU',
    unitId: 'unit-umum',
    kewenanganAset: 'NONE',
    jabatan: 'Akses Tamu (Hanya-Baca)',
    noHp: '',
    fotoUrl: '',
    status: 'AKTIF',
    createdAt: nowWibIso(),
  };
}

function readStoredServerToken(): string | null {
  try {
    const t = localStorage.getItem(SERVER_TOKEN_KEY);
    return t && t.trim() ? t.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredServerToken(token: string | null): void {
  try {
    if (token && token.trim()) {
      localStorage.setItem(SERVER_TOKEN_KEY, token.trim());
    } else {
      localStorage.removeItem(SERVER_TOKEN_KEY);
    }
  } catch {
    // abaikan jika storage diblokir
  }
}

export const NayakaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isBooting, setIsBooting] = useState(true);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [data, setData] = useState<NayakaSnapshot>(() => createEmptySnapshot());
  const dataRef = useRef<NayakaSnapshot>(data);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeMenu, setActiveMenu] = useState<MenuViewId>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [serverAuthActive, setServerAuthActive] = useState(false);
  const [reauthModalOpen, setReauthModalOpen] = useState(false);
  const [reauthReason, setReauthReason] = useState('');
  const [gasStatus, setGasStatus] = useState<ServerGasStatus>({
    backendAvailable: true,
    configured: false,
    source: 'none',
    lockedByEnv: false,
    maskedUrl: '',
    lastSyncedAt: null,
    lastError: null,
    version: 1,
    updatedAt: '',
    hasSharedData: false,
  });

  const authTokenRef = useRef<string | null>(readStoredServerToken());
  const pendingReauthActionRef = useRef<null | 'sync' | 'test-gas'>(null);
  const serverVersionRef = useRef<number>(1);
  const syncInFlightRef = useRef(false);
  const lastPullAtRef = useRef<number>(0);

  // Buffer operasi dalam memori untuk dikirim secara atomik per aksi ke GAS/Server (tanpa IndexedDB)
  const stagedSnapshotRef = useRef<NayakaSnapshot | null>(null);
  const stagedOpsRef = useRef<SnapshotOperation[]>([]);
  const lastMutationErrorRef = useRef<string | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const persistAuthToken = useCallback((token: string | null) => {
    authTokenRef.current = token;
    writeStoredServerToken(token);
  }, []);

  // Sinkronisasi class .dark pada <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Abaikan error penyimpanan tema
    }
  }, [isDark]);

  const toggleTheme = useCallback(() => setIsDark((prev) => !prev), []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = uid('toast');
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const openReauthModal = useCallback(
    (reason?: string, pendingAction?: 'sync' | 'test-gas') => {
      pendingReauthActionRef.current = pendingAction ?? null;
      setReauthReason(
        reason ||
          'Sesi login server belum aktif atau kedaluwarsa. Masukkan password akun Anda untuk melanjutkan penyimpanan ke server & Google Sheets.'
      );
      setReauthModalOpen(true);
    },
    []
  );

  const closeReauthModal = useCallback(() => {
    pendingReauthActionRef.current = null;
    setReauthModalOpen(false);
    setReauthReason('');
  }, []);

  const refreshGasStatus = useCallback(async () => {
    const status = await fetchServerGasStatus();
    if (status) {
      setGasStatus(status);
      serverVersionRef.current = status.version;
    }
    return status;
  }, []);

  // Helper staging in-memory (menggantikan IndexedDB agar 100% langsung commit ke GAS)
  const ensureStagedSnapshot = (): NayakaSnapshot => {
    return stagedSnapshotRef.current ?? dataRef.current;
  };

  const upsertEntity = async <T extends { id: string }>(
    store: EntityStoreName,
    record: T,
    syncToRemote = true
  ): Promise<void> => {
    const op: SnapshotOperation = {
      type: 'upsert',
      sheet: STORE_TO_SHEET[store],
      record: record as unknown as Record<string, unknown>,
    };
    stagedSnapshotRef.current = applyOperationsToSnapshot(ensureStagedSnapshot(), [op]);
    if (syncToRemote) {
      stagedOpsRef.current.push(op);
    }
  };

  const upsertManyEntities = async <T extends { id: string }>(
    store: EntityStoreName,
    records: T[],
    syncToRemote = true
  ): Promise<void> => {
    if (records.length === 0) return;
    const sheet = STORE_TO_SHEET[store];
    const ops: SnapshotOperation[] = records.map((rec) => ({
      type: 'upsert',
      sheet,
      record: rec as unknown as Record<string, unknown>,
    }));
    stagedSnapshotRef.current = applyOperationsToSnapshot(ensureStagedSnapshot(), ops);
    if (syncToRemote) {
      stagedOpsRef.current.push(...ops);
    }
  };

  const deleteEntity = async (
    store: EntityStoreName,
    id: string,
    syncToRemote = true
  ): Promise<void> => {
    const op: SnapshotOperation = {
      type: 'delete',
      sheet: STORE_TO_SHEET[store],
      id,
    };
    stagedSnapshotRef.current = applyOperationsToSnapshot(ensureStagedSnapshot(), [op]);
    if (syncToRemote) {
      stagedOpsRef.current.push(op);
    }
  };

  const saveAppSettings = async (settings: AppSettings): Promise<void> => {
    const base = ensureStagedSnapshot();
    stagedSnapshotRef.current = {
      ...base,
      settings: { ...settings, gasWebAppUrl: '' },
    };
  };

  const enqueueSettingsSync = async (settings: AppSettings): Promise<void> => {
    const ops = buildSettingsOperations(settings);
    stagedSnapshotRef.current = applyOperationsToSnapshot(ensureStagedSnapshot(), ops);
    stagedOpsRef.current.push(...ops);
  };

  const applySnapshotAndSyncUser = useCallback((nextSnap: NayakaSnapshot) => {
    dataRef.current = nextSnap;
    setData(nextSnap);
    setCurrentUser((prev) => {
      if (!prev || prev.id === 'usr-tamu') return prev;
      const updated = nextSnap.users.find((u) => u.id === prev.id && u.status === 'AKTIF');
      return updated ?? prev;
    });
  }, []);

  const refreshData = useCallback(async (): Promise<NayakaSnapshot> => {
    lastMutationErrorRef.current = null;
    const ops = stagedOpsRef.current;
    const stagedSnap = stagedSnapshotRef.current;
    stagedOpsRef.current = [];
    stagedSnapshotRef.current = null;

    if (ops.length > 0) {
      setIsSyncing(true);
      try {
        const res = await commitOperationsToGas(ops, authTokenRef.current);
        if (!res.ok) {
          lastMutationErrorRef.current = res.message;
          if (res.authRequired) {
            persistAuthToken(null);
            setServerAuthActive(false);
            openReauthModal(res.message, undefined);
          } else {
            pushToast({
              title: 'Gagal Menyimpan ke Google Sheets',
              message: res.message,
              variant: 'error',
            });
          }
          return dataRef.current;
        }

        const syncedAt = res.lastSyncedAt || nowWibIso();
        const nextSnap = res.data
          ? normalizeRemoteSnapshot(res.data, stagedSnap?.settings ?? dataRef.current.settings, syncedAt)
          : {
              ...(stagedSnap ?? dataRef.current),
              settings: {
                ...(stagedSnap?.settings ?? dataRef.current.settings),
                gasWebAppUrl: '',
                lastSyncedAt: syncedAt,
              },
            };

        lastPullAtRef.current = Date.now();
        if (res.version) serverVersionRef.current = res.version;
        setGasStatus((prev) => ({
          ...prev,
          version: res.version ?? prev.version,
          lastSyncedAt: syncedAt,
          lastError: null,
          hasSharedData: true,
        }));
        applySnapshotAndSyncUser(nextSnap);
        return nextSnap;
      } finally {
        setIsSyncing(false);
      }
    }

    if (stagedSnap) {
      applySnapshotAndSyncUser(stagedSnap);
      return stagedSnap;
    }
    return dataRef.current;
  }, [applySnapshotAndSyncUser, openReauthModal, persistAuthToken, pushToast]);

  const syncFleetComplianceNotifications = useCallback(
    async (snapOverride?: NayakaSnapshot, actorOverride?: User | null, showToast = false) => {
      const actor = actorOverride === undefined ? currentUser : actorOverride;
      if (!actor || isGuest(actor)) return;
      if (!canManageVehicles(actor)) return;

      const snap = snapOverride ?? dataRef.current;
      const reports = buildAllFleetReports(
        snap.vehicles,
        snap.fuelLogs,
        snap.maintenance,
        snap.loans,
        snap.handovers
      );

      const existingKeys = new Set(
        snap.notifications.map((n) => n.targetRecordId).filter((k): k is string => Boolean(k))
      );

      const newNotifs: AppNotification[] = [];
      const createdAt = nowWibIso();

      reports.forEach((rep) => {
        const v = rep.vehicle;
        if (rep.serviceStatus === 'TERLAMBAT' || rep.serviceStatus === 'MENDEKATI') {
          const key = `srv-${v.id}-${rep.nextServiceKm}-${rep.serviceStatus}`;
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            const isOver = rep.serviceStatus === 'TERLAMBAT';
            newNotifs.push({
              id: uid('ntf'),
              targetRole: 'PENGELOLA_ASET',
              judul: isOver
                ? `Batas Servis Berkala Terlampaui (${v.nopol})`
                : `Mendekati Batas Servis Berkala (${v.nopol})`,
              pesan: isOver
                ? `${v.nama} (${v.nopol}) mencapai ${rep.currentOdometerKm.toLocaleString('id-ID')} km (batas servis ${rep.nextServiceKm.toLocaleString('id-ID')} km, interval ${rep.intervalServisKm.toLocaleString('id-ID')} km). Segera jadwalkan servis berkala.`
                : `${v.nama} (${v.nopol}) berada di ${rep.currentOdometerKm.toLocaleString('id-ID')} km — tersisa ${Math.max(0, rep.kmRemainingToService).toLocaleString('id-ID')} km menuju servis ${rep.nextServiceKm.toLocaleString('id-ID')} km.`,
              tipe: 'SISTEM',
              targetTab: 'peminjaman',
              targetRecordId: key,
              isRead: false,
              createdAt,
            });
          }
        }

        if (rep.stnkStatus === 'TERLAMBAT' || rep.stnkStatus === 'SEGERA') {
          const key = `stnk-${v.id}-${rep.stnkJatuhTempo ?? 'none'}-${rep.stnkStatus}`;
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            const isExpired = rep.stnkStatus === 'TERLAMBAT';
            const tglLabel = rep.stnkJatuhTempo ? formatTanggalId(rep.stnkJatuhTempo) : '-';
            newNotifs.push({
              id: uid('ntf'),
              targetRole: 'PENGELOLA_ASET',
              judul: isExpired
                ? `Pajak / STNK Jatuh Tempo (${v.nopol})`
                : `Pajak / STNK Segera Jatuh Tempo (${v.nopol})`,
              pesan: isExpired
                ? `STNK ${v.nama} (${v.nopol}) melewati jatuh tempo ${tglLabel} (${Math.abs(rep.stnkDaysRemaining ?? 0)} hari). Segera lakukan perpanjangan.`
                : `STNK ${v.nama} (${v.nopol}) akan jatuh tempo pada ${tglLabel} (tersisa ${rep.stnkDaysRemaining ?? 0} hari).`,
              tipe: 'SISTEM',
              targetTab: 'peminjaman',
              targetRecordId: key,
              isRead: false,
              createdAt,
            });
          }
        }
      });

      if (newNotifs.length > 0) {
        await upsertManyEntities('notifications', newNotifs);
        await refreshData();
        if (showToast) {
          pushToast({
            title: `${newNotifs.length} Peringatan Armada`,
            message: newNotifs[0].pesan,
            variant: 'warning',
            targetTab: 'peminjaman',
          });
        }
      }
    },
    [currentUser, pushToast, refreshData]
  );

  // Boot splash screen + bersihkan IndexedDB lama + muat data terpadu dari server/GAS dalam 1 permintaan
  useEffect(() => {
    let active = true;
    const boot = async () => {
      cleanupLegacyIndexedDb();

      let snap = createEmptySnapshot();
      let srvStatus: ServerGasStatus | null = null;
      let meResp: { authenticated?: boolean; token?: string; user?: User } | null = null;
      let shouldBgRefresh = false;

      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const storedToken = readStoredServerToken();
          const bootRes = await fetchServerBootstrap(storedToken);

          if (bootRes && bootRes.backendAvailable) {
            srvStatus = bootRes.status;
            meResp = {
              authenticated: bootRes.auth.authenticated,
              token: bootRes.auth.token,
              user: bootRes.auth.user as User | undefined,
            };
            shouldBgRefresh = bootRes.stale;

            if (active) {
              setGasStatus(srvStatus);
              serverVersionRef.current = srvStatus.version;
            }

            const pullRes = bootRes.snapshot;
            if (pullRes.ok && pullRes.data) {
              lastPullAtRef.current = Date.now();
              if (pullRes.version) serverVersionRef.current = pullRes.version;
              snap = normalizeRemoteSnapshot(
                pullRes.data,
                snap.settings,
                pullRes.lastSyncedAt || nowWibIso()
              );
            } else if (srvStatus.configured && !pullRes.ok) {
              if (active) {
                pushToast({
                  title: 'Koneksi Google Sheets Terkendala',
                  message: pullRes.message,
                  variant: 'warning',
                });
              }
            } else if (!srvStatus.configured && !srvStatus.hasSharedData) {
              snap = await loadSeedDataset();
            }
          } else {
            // Mode preview statis tanpa backend /api/*
            srvStatus = bootRes?.status ?? null;
            if (active && srvStatus) {
              setGasStatus(srvStatus);
            }
            const pullRes = await pullSnapshotFromGas({ force: true });
            if (pullRes.ok && pullRes.data) {
              lastPullAtRef.current = Date.now();
              snap = normalizeRemoteSnapshot(
                pullRes.data,
                snap.settings,
                pullRes.lastSyncedAt || nowWibIso()
              );
            } else if (!srvStatus?.configured) {
              snap = await loadSeedDataset();
            }
          }
        } catch {
          snap = await loadSeedDataset();
        }
      } else {
        snap = await loadSeedDataset();
      }

      if (!active) return;

      if (snap.settings.lastSyncedAt) {
        const parsedTs = Date.parse(snap.settings.lastSyncedAt);
        if (!Number.isNaN(parsedTs)) {
          lastPullAtRef.current = Math.max(lastPullAtRef.current, parsedTs);
        }
      }

      dataRef.current = snap;
      setData(snap);

      let resolvedUser: User | null = null;
      if (srvStatus?.backendAvailable) {
        if (meResp?.authenticated && meResp.user) {
          if (typeof meResp.token === 'string' && meResp.token) {
            persistAuthToken(meResp.token);
          }
          setServerAuthActive(true);
          resolvedUser =
            snap.users.find((u) => u.id === meResp?.user?.id && u.status === 'AKTIF') ??
            meResp.user;
        } else {
          persistAuthToken(null);
          setServerAuthActive(false);
          try {
            localStorage.removeItem(SESSION_KEY);
          } catch {
            // abaikan
          }
        }
      } else {
        // Fallback hanya untuk host statis tanpa server API
        try {
          const savedUserId = localStorage.getItem(SESSION_KEY);
          if (savedUserId) {
            const found = snap.users.find((u) => u.id === savedUserId && u.status === 'AKTIF');
            if (found) resolvedUser = found;
          }
        } catch {
          // abaikan
        }
      }

      const activeUser = resolvedUser ?? createGuestUser();
      setCurrentUser(activeUser);
      setIsBooting(false);

      if (shouldBgRefresh) {
        void syncNow('pull', { silent: true, forcePull: true });
      }
      if (resolvedUser && !isGuest(resolvedUser) && (meResp?.authenticated || !srvStatus?.backendAvailable)) {
        void syncFleetComplianceNotifications(snap, resolvedUser, true);
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, []);

  const writeAudit = useCallback(
    async (aksi: string, entitas: string, recordId: string, detailPerubahan: string, alasan = '') => {
      const actor = currentUser;
      const entry: AuditLogEntry = {
        id: uid('aud'),
        timestamp: nowWibIso(),
        userId: actor?.id ?? 'system',
        userNama: actor?.nama ?? 'Sistem',
        role: actor?.role ?? 'ADMIN',
        aksi,
        entitas,
        recordId,
        alasan,
        detailPerubahan,
      };
      await upsertEntity('auditLogs', entry);
    },
    [currentUser]
  );

  const createNotification = useCallback(
    async (notif: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>) => {
      const record: AppNotification = {
        ...notif,
        id: uid('ntf'),
        isRead: false,
        createdAt: nowWibIso(),
      };
      await upsertEntity('notifications', record);
      pushToast({
        title: notif.judul,
        message: notif.pesan,
        variant: notif.tipe === 'BENTROK' ? 'warning' : 'info',
        targetTab: notif.targetTab,
      });
    },
    [pushToast]
  );

  const navigateMenu = useCallback(
    (menu: MenuViewId) => {
      if (currentUser && !canAccessMenu(currentUser, menu)) {
        setActiveMenu('dashboard');
        return;
      }
      setActiveMenu(menu);
    },
    [currentUser]
  );

  // Tarik data terbaru langsung dari Google Sheets / Server (terbuka untuk seluruh pegawai & tamu tanpa verifikasi admin)
  const syncNow = useCallback(
    async (
      _direction: 'push' | 'pull' | 'both' = 'pull',
      options?: { silent?: boolean; forcePull?: boolean }
    ) => {
      const silent = options?.silent ?? false;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!silent) {
          pushToast({
            title: 'Perangkat Sedang Offline',
            message: 'Sambungkan internet untuk memuat data terbaru dari Google Sheets.',
            variant: 'warning',
          });
        }
        return;
      }

      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setIsSyncing(true);

      try {
        const pullRes = await pullSnapshotFromGas({ force: options?.forcePull ?? !silent });
        if (pullRes.ok) {
          lastPullAtRef.current = Date.now();
          if (pullRes.version) serverVersionRef.current = pullRes.version;
          const syncedAt = pullRes.lastSyncedAt || nowWibIso();

          if (pullRes.data) {
            const nextSnap = normalizeRemoteSnapshot(pullRes.data, dataRef.current.settings, syncedAt);
            applySnapshotAndSyncUser(nextSnap);
          }

          if (!silent) {
            pushToast({
              title: 'Sinkronisasi Selesai',
              message: pullRes.message,
              variant: 'success',
            });
          }
        } else if (!silent) {
          pushToast({
            title: 'Tarik Data Google Sheets Gagal',
            message: pullRes.message,
            variant: 'warning',
          });
        }

        await refreshGasStatus();
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [applySnapshotAndSyncUser, pushToast, refreshGasStatus]
  );

  // Sinkronisasi Realtime (SSE) + Pull berkala 1 menit + saat resume/online (untuk semua role termasuk Pegawai & Tamu)
  useEffect(() => {
    if (isBooting) return;

    const runContextualPull = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastPullAtRef.current >= RESUME_MIN_STALE_MS) {
        void syncNow('pull', { silent: true, forcePull: true });
      }
    };

    let eventSource: EventSource | null = null;
    if (
      gasStatus.backendAvailable &&
      typeof EventSource !== 'undefined' &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      try {
        eventSource = new EventSource('/api/sync/events');
        eventSource.addEventListener('sync', (evt) => {
          try {
            const payload = JSON.parse((evt as MessageEvent).data) as {
              type?: string;
              sseUnsupported?: boolean;
              version?: number;
            };
            if (payload.sseUnsupported) {
              eventSource?.close();
              eventSource = null;
              return;
            }
            const incomingVer = Number(payload.version || 0);
            if (incomingVer > serverVersionRef.current) {
              serverVersionRef.current = incomingVer;
              void syncNow('pull', { silent: true, forcePull: true });
            }
          } catch {
            // abaikan
          }
        });
      } catch {
        // Fallback ke interval polling
      }
    }

    const intervalId = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (document.visibilityState !== 'visible') return;
      void syncNow('pull', { silent: true, forcePull: gasStatus.configured });
    }, AUTO_PULL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runContextualPull();
      }
    };

    const handleOnline = () => {
      runContextualPull();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      eventSource?.close();
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [gasStatus.backendAvailable, gasStatus.configured, isBooting, syncNow]);

  // AUTH
  const performLogin = useCallback(
    async (
      usernameOrEmail: string,
      password: string,
      options?: { preserveMenu?: boolean; quietToast?: boolean; requireServer?: boolean }
    ) => {
      const key = usernameOrEmail.trim().toLowerCase();
      if (gasStatus.backendAvailable && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const resp = await fetch('/api/auth/login', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'NAYAKA',
            },
            body: JSON.stringify({ usernameOrEmail, password }),
          });
          const parsed = await safeParseJsonResponse<{ ok?: boolean; token?: string; user?: User; error?: string }>(resp);
          if (parsed.isJson) {
            const json = parsed.data;
            if (!resp.ok || !json?.ok || !json.user) {
              return { ok: false, error: json?.error || 'Gagal masuk ke sistem.' };
            }
            persistAuthToken(json.token || null);
            setServerAuthActive(true);

            const loggedUser: User = json.user;
            setCurrentUser(loggedUser);
            if (!options?.preserveMenu) {
              setActiveMenu('dashboard');
            }
            try {
              localStorage.setItem(SESSION_KEY, loggedUser.id);
            } catch {
              // ignore
            }
            if (!options?.quietToast) {
              pushToast({
                title: `${getGreetingWib()}, ${loggedUser.nama}`,
                message: `Masuk sebagai ${loggedUser.jabatan}`,
                variant: 'success',
              });
            }
            if (Date.now() - lastPullAtRef.current >= RESUME_MIN_STALE_MS) {
              void syncNow('pull', { silent: true, forcePull: true });
            }
            if (canManageVehicles(loggedUser)) {
              void syncFleetComplianceNotifications(undefined, loggedUser, true);
            }
            return { ok: true };
          }
        } catch {
          if (options?.requireServer) {
            return { ok: false, error: 'Gagal terhubung ke server untuk verifikasi sesi.' };
          }
        }
      } else if (options?.requireServer && gasStatus.backendAvailable) {
        return { ok: false, error: 'Perangkat sedang offline. Sambungkan internet untuk verifikasi server.' };
      }

      // Fallback hanya saat preview statis tanpa server API
      const user = dataRef.current.users.find(
        (u) => u.username.toLowerCase() === key || u.email.toLowerCase() === key
      );
      if (!user) return { ok: false, error: 'Akun tidak ditemukan.' };
      if (user.status === 'PENDING') {
        return { ok: false, error: 'Akun Anda masih menunggu persetujuan Administrator.' };
      }
      if (user.status === 'NONAKTIF') {
        return { ok: false, error: 'Akun Anda dinonaktifkan. Hubungi Administrator.' };
      }
      const valid = await verifyPassword(password, user.salt, user.passwordHash);
      if (!valid) return { ok: false, error: 'Password tidak sesuai.' };

      setCurrentUser(user);
      if (!options?.preserveMenu) {
        setActiveMenu('dashboard');
      }
      try {
        localStorage.setItem(SESSION_KEY, user.id);
      } catch {
        // ignore
      }
      if (!options?.quietToast) {
        pushToast({
          title: `${getGreetingWib()}, ${user.nama}`,
          message: `Masuk sebagai ${user.jabatan}`,
          variant: 'success',
        });
      }
      if (canManageVehicles(user)) {
        void syncFleetComplianceNotifications(undefined, user, true);
      }
      return { ok: true };
    },
    [gasStatus.backendAvailable, persistAuthToken, pushToast, syncFleetComplianceNotifications, syncNow]
  );

  const login = useCallback(
    async (usernameOrEmail: string, password: string) => performLogin(usernameOrEmail, password),
    [performLogin]
  );

  const enterAsGuest = useCallback(() => {
    persistAuthToken(null);
    setServerAuthActive(false);
    setCurrentUser(createGuestUser());
    setActiveMenu('dashboard');
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    }
    pushToast({
      title: 'Mode Tamu Aktif',
      message: 'Akses langsung ke Dashboard, Kalender Pimpinan, dan Analitik Beban Waktu.',
      variant: 'info',
    });
  }, [persistAuthToken, pushToast]);

  const logout = useCallback(() => {
    persistAuthToken(null);
    setServerAuthActive(false);
    setCurrentUser(createGuestUser());
    setActiveMenu('dashboard');
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    }
    pushToast({
      title: 'Keluar dari Akun',
      message: 'Anda kini berada pada Dashboard mode Tamu (Hanya-Baca).',
      variant: 'info',
    });
  }, [persistAuthToken, pushToast]);

  const registerUser = useCallback(
    async (input: {
      nama: string;
      username: string;
      email: string;
      unitId: string;
      jabatan: string;
      noHp: string;
      password: string;
      fotoFile?: File | null;
    }) => {
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanUser = input.username.trim().toLowerCase();
      if (!cleanUser || !cleanEmail || !input.nama.trim() || input.password.length < 6) {
        return { ok: false, error: 'Lengkapi seluruh data (password minimal 6 karakter).' };
      }
      if (data.users.some((u) => u.username.toLowerCase() === cleanUser || u.email.toLowerCase() === cleanEmail)) {
        return { ok: false, error: 'Username atau email sudah terdaftar.' };
      }

      let fotoUrl = '';
      if (input.fotoFile) {
        const uploaded = await uploadImageToDriveOrDataUrl(input.fotoFile, data.settings, {
          maxDim: 640,
          quality: 0.84,
        });
        fotoUrl = uploaded.url;
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(input.password, salt);
      const newUser: User = {
        id: uid('usr'),
        username: cleanUser,
        nama: input.nama.trim(),
        email: cleanEmail,
        passwordHash,
        salt,
        role: 'PEGAWAI',
        unitId: input.unitId,
        kewenanganAset: 'NONE',
        jabatan: input.jabatan.trim() || 'Pegawai',
        noHp: input.noHp.trim(),
        fotoUrl,
        status: 'PENDING',
        createdAt: nowWibIso(),
      };

      const adminNotif: AppNotification = {
        id: uid('ntf'),
        targetRole: 'ADMIN',
        judul: 'Pendaftaran Akun Baru',
        pesan: `${newUser.nama} mendaftar dan menunggu persetujuan role oleh Admin.`,
        tipe: 'SISTEM',
        targetTab: 'kelola-user',
        targetRecordId: newUser.id,
        isRead: false,
        createdAt: nowWibIso(),
      };

      if (gasStatus.backendAvailable) {
        try {
          const resp = await fetch('/api/public/user-onboarding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'register', record: newUser, notification: adminNotif }),
          });
          const parsed = await safeParseJsonResponse<{ ok?: boolean; error?: string }>(resp);
          if (!resp.ok || !parsed.isJson || !parsed.data?.ok) {
            return { ok: false, error: parsed.data?.error || 'Gagal mengirim pendaftaran ke server.' };
          }
          await syncNow('pull', { silent: true, forcePull: true });
          pushToast({
            title: adminNotif.judul,
            message: adminNotif.pesan,
            variant: 'info',
            targetTab: 'kelola-user',
          });
          return { ok: true };
        } catch {
          return { ok: false, error: 'Gagal terhubung ke server pendaftaran.' };
        }
      }

      await upsertEntity('users', newUser);
      await upsertEntity('notifications', adminNotif);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({
        title: adminNotif.judul,
        message: adminNotif.pesan,
        variant: 'info',
        targetTab: 'kelola-user',
      });
      return { ok: true };
    },
    [data.settings, data.users, gasStatus.backendAvailable, pushToast, refreshData, syncNow]
  );

  const requestPasswordReset = useCallback(
    async (email: string) => {
      const clean = email.trim().toLowerCase();
      if (gasStatus.backendAvailable && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const resp = await fetch('/api/public/user-onboarding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reset-request', email: clean }),
          });
          const parsed = await safeParseJsonResponse<{ ok?: boolean; code?: string; error?: string }>(resp);
          if (parsed.isJson) {
            const json = parsed.data;
            if (resp.ok && json?.ok) {
              return { ok: true, code: json.code };
            }
            return { ok: false, error: json?.error || 'Email tidak ditemukan dalam database pengguna.' };
          }
        } catch {
          return { ok: false, error: 'Gagal menghubungi server untuk verifikasi email.' };
        }
      }

      const target = data.users.find((u) => u.email.toLowerCase() === clean);
      if (!target) {
        return { ok: false, error: 'Email tidak ditemukan dalam database pengguna.' };
      }
      const code = generateSecretResetCode();
      await upsertEntity('users', { ...target, resetCode: code });
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      return { ok: true, code };
    },
    [data.users, gasStatus.backendAvailable, refreshData]
  );

  const confirmPasswordReset = useCallback(
    async (email: string, code: string, newPassword: string) => {
      const clean = email.trim().toLowerCase();
      if (newPassword.length < 6) {
        return { ok: false, error: 'Password baru minimal 6 karakter.' };
      }
      if (gasStatus.backendAvailable && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const resp = await fetch('/api/public/user-onboarding', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reset-confirm', email: clean, code, newPassword }),
          });
          const parsed = await safeParseJsonResponse<{ ok?: boolean; error?: string }>(resp);
          if (parsed.isJson) {
            const json = parsed.data;
            if (resp.ok && json?.ok) {
              await syncNow('pull', { silent: true, forcePull: true });
              return { ok: true };
            }
            return { ok: false, error: json?.error || 'Reset password gagal.' };
          }
        } catch {
          return { ok: false, error: 'Gagal menghubungi server saat menyimpan password baru.' };
        }
      }

      const target = data.users.find((u) => u.email.toLowerCase() === clean);
      if (!target || !target.resetCode || target.resetCode !== code.trim()) {
        return { ok: false, error: 'Kode rahasia tidak cocok atau kedaluwarsa.' };
      }
      const salt = generateSalt();
      const passwordHash = await hashPassword(newPassword, salt);
      await upsertEntity('users', { ...target, salt, passwordHash, resetCode: '' });
      await writeAudit('RESET_PASSWORD', 'Users', target.id, `Password akun ${target.username} diperbarui via kode rahasia.`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      return { ok: true };
    },
    [data.users, gasStatus.backendAvailable, refreshData, syncNow, writeAudit]
  );

  const updateOwnProfilePhoto = useCallback(
    async (file: File) => {
      if (!currentUser || isGuest(currentUser)) {
        return { ok: false, error: 'Silakan login dengan akun pegawai untuk mengubah foto profil.' };
      }
      if (!file.type.startsWith('image/')) {
        return { ok: false, error: 'File yang dipilih harus berupa gambar (JPG, PNG, WebP).' };
      }
      if (file.size > 5 * 1024 * 1024) {
        return { ok: false, error: 'Ukuran foto maksimal 5 MB.' };
      }

      const uploaded = await uploadImageToDriveOrDataUrl(file, data.settings, {
        maxDim: 640,
        quality: 0.84,
      });
      const updatedUser: User = { ...currentUser, fotoUrl: uploaded.url };
      await upsertEntity('users', updatedUser);
      await writeAudit('UBAH_FOTO_PROFIL', 'Users', currentUser.id, `${currentUser.nama} memperbarui foto profil.`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      setCurrentUser(updatedUser);
      pushToast({
        title: 'Foto Profil Diperbarui',
        message: 'Foto profil Anda berhasil disimpan ke Google Sheets.',
        variant: 'success',
      });
      return { ok: true };
    },
    [currentUser, data.settings, pushToast, refreshData, writeAudit]
  );

  const changeOwnPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!currentUser || isGuest(currentUser)) {
        return { ok: false, error: 'Silakan login dengan akun pegawai untuk mengubah password.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Password baru minimal 6 karakter.' };
      }

      if (gasStatus.backendAvailable) {
        const res = await changeServerPassword(currentPassword, newPassword, authTokenRef.current);
        if (res.authRequired) {
          persistAuthToken(null);
          setServerAuthActive(false);
          openReauthModal(res.error || 'Sesi login kedaluwarsa. Masukkan password akun Anda.', undefined);
          return { ok: false, error: res.error };
        }
        if (!res.ok) {
          return { ok: false, error: res.error || 'Gagal memperbarui password.' };
        }
        if (res.data) {
          const nextSnap = normalizeRemoteSnapshot(res.data, dataRef.current.settings, nowWibIso());
          applySnapshotAndSyncUser(nextSnap);
        }
        await writeAudit('UBAH_PASSWORD', 'Users', currentUser.id, `${currentUser.nama} memperbarui password akun.`);
        await refreshData();
        pushToast({
          title: 'Password Diperbarui',
          message: 'Password baru Anda berhasil disimpan ke Google Sheets.',
          variant: 'success',
        });
        return { ok: true };
      }

      const valid = await verifyPassword(currentPassword, currentUser.salt, currentUser.passwordHash);
      if (!valid) {
        return { ok: false, error: 'Password saat ini tidak sesuai.' };
      }
      const salt = generateSalt();
      const passwordHash = await hashPassword(newPassword, salt);
      const updatedUser: User = { ...currentUser, salt, passwordHash };
      await upsertEntity('users', updatedUser);
      await writeAudit('UBAH_PASSWORD', 'Users', currentUser.id, `${currentUser.nama} memperbarui password akun.`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      setCurrentUser(updatedUser);
      pushToast({
        title: 'Password Diperbarui',
        message: 'Password baru Anda berhasil disimpan.',
        variant: 'success',
      });
      return { ok: true };
    },
    [applySnapshotAndSyncUser, currentUser, gasStatus.backendAvailable, openReauthModal, persistAuthToken, pushToast, refreshData, writeAudit]
  );

  // AGENDAS
  const saveAgenda = useCallback(
    async (payload: SaveAgendaPayload) => {
      if (isGuest(currentUser)) {
        return { ok: false, error: 'Mode tamu hanya-baca dan tidak dapat menyimpan agenda.' };
      }
      const existingAgenda = payload.id ? data.agendas.find((a) => a.id === payload.id) : undefined;
      if (payload.id) {
        if (!existingAgenda || !canModifyAgenda(currentUser, existingAgenda)) {
          return { ok: false, error: 'Anda tidak memiliki izin untuk mengubah agenda ini.' };
        }
      } else if (!canCreateAgenda(currentUser)) {
        return { ok: false, error: 'Anda tidak memiliki izin untuk merekam agenda baru.' };
      }
      if (payload.waktuSelesai <= payload.waktuMulai) {
        return { ok: false, error: 'Jam selesai harus lebih besar dari jam mulai.' };
      }
      const range = expandDateRange(payload.tanggalMulai, payload.tanggalSelesai ?? payload.tanggalMulai, 31);
      if (range.error) return { ok: false, error: range.error };

      const conflicts = detectAgendaConflicts(
        {
          ignoreAgendaId: payload.id,
          dates: range.dates,
          waktuMulai: payload.waktuMulai,
          waktuSelesai: payload.waktuSelesai,
          pimpinanIds: payload.pimpinanIds,
          lokasi: payload.lokasi,
        },
        data.agendas,
        data.units
      );

      if (conflicts.length > 0) {
        await createNotification({
          targetUserId: currentUser?.id,
          judul: 'Benturan Agenda Terdeteksi',
          pesan: `${conflicts[0].alasan} pada ${conflicts[0].tanggal} (${conflicts[0].waktu}).`,
          tipe: 'BENTROK',
          targetTab: 'rekam-agenda',
        });
        await refreshData();
        return { ok: false, conflicts, error: 'Terdapat benturan jadwal atau ruang rapat. Periksa detail konflik.' };
      }

      const now = nowWibIso();
      const batchId = uid('batch');
      const existingLinkedLoan = existingAgenda?.linkedLoanId
        ? data.loans.find((l) => l.id === existingAgenda.linkedLoanId)
        : undefined;
      const hasActiveLinkedLoan =
        !!existingLinkedLoan &&
        existingLinkedLoan.status !== 'DIBATALKAN' &&
        existingLinkedLoan.status !== 'DITOLAK' &&
        existingLinkedLoan.status !== 'SELESAI';
      const agendasToSave: Agenda[] = [];
      const loansToSave: Loan[] = [];

      if (payload.butuhMobilDinas && !hasActiveLinkedLoan) {
        let chosenVehicleId = payload.alokasiMobil?.vehicleId;
        let chosenDriverId = payload.alokasiMobil?.driverId;

        if (chosenVehicleId) {
          const loanConflicts = detectLoanConflicts(
            {
              dates: range.dates,
              waktuMulai: payload.waktuMulai,
              waktuSelesai: payload.waktuSelesai,
              vehicleId: chosenVehicleId,
              driverId: chosenDriverId || undefined,
              equipmentIds: [],
            },
            data.loans,
            data.vehicles,
            data.equipment,
            data.drivers,
            data.availabilities
          );
          if (loanConflicts.length > 0) {
            return {
              ok: false,
              conflicts: loanConflicts,
              error: `Benturan alokasi kendaraan/pengemudi: ${loanConflicts[0].alasan}`,
            };
          }
        } else {
          const available = findAvailableVehicleAndDriver(
            range.dates,
            payload.waktuMulai,
            payload.waktuSelesai,
            data.vehicles,
            data.drivers,
            data.loans,
            data.availabilities
          );
          if (!available.vehicle) {
            return {
              ok: false,
              error: 'Tidak ada kendaraan dinas yang tersedia pada tanggal dan jam tersebut. Hilangkan centang mobil dinas atau ubah waktu.',
            };
          }
          chosenVehicleId = available.vehicle.id;
          chosenDriverId = available.driver?.id;
        }

        const loanBatch = uid('lbatch');
        range.dates.forEach((tgl, i) => {
          const loanId = uid('loan');
          loansToSave.push({
            id: loanId,
            batchId: loanBatch,
            jenisPeminjaman: 'KENDARAAN',
            tanggal: tgl,
            waktuMulai: payload.waktuMulai,
            waktuSelesai: payload.waktuSelesai,
            pemohonId: currentUser?.id ?? 'usr-sekkanwil',
            unitId: payload.unitId,
            tujuanDaerah: payload.alokasiMobil?.tujuanDaerah?.trim() || payload.lokasi,
            alasanPenggunaan: payload.alokasiMobil?.alasanPenggunaan?.trim() || `Dukungan Agenda: ${payload.judul}`,
            jumlahPenumpang: payload.alokasiMobil?.jumlahPenumpang ?? Math.max(1, payload.pimpinanIds.length),
            vehicleId: chosenVehicleId,
            equipmentIds: [],
            driverId: chosenDriverId || undefined,
            status: 'DISETUJUI',
            catatanApproval: 'Disetujui otomatis terintegrasi dari form Rekam Agenda Pimpinan.',
            approvedBy: currentUser?.id,
            createdAt: now,
          });
          agendasToSave.push({
            id: i === 0 && payload.id ? payload.id : uid('agd'),
            batchId,
            tanggal: tgl,
            waktuMulai: payload.waktuMulai,
            waktuSelesai: payload.waktuSelesai,
            judul: payload.judul.trim(),
            kategoriId: payload.kategoriId,
            pimpinanIds: payload.pimpinanIds,
            unitId: payload.unitId,
            lokasi: payload.lokasi.trim(),
            tautanMeeting: payload.tautanMeeting.trim(),
            tautanMateri: payload.tautanMateri.trim(),
            prioritas: payload.prioritas,
            status: existingAgenda?.status ?? 'AKTIF',
            statusUsulanPimpinan: payload.statusUsulanPimpinan,
            catatanSekretaris: payload.catatanSekretaris.trim(),
            butuhMobilDinas: true,
            linkedLoanId: loanId,
            delegatedToUserId: i === 0 ? existingAgenda?.delegatedToUserId : undefined,
            delegatedToName: i === 0 ? existingAgenda?.delegatedToName : undefined,
            delegationNote: i === 0 ? existingAgenda?.delegationNote : undefined,
            notulensi: i === 0 ? existingAgenda?.notulensi : undefined,
            createdBy: existingAgenda?.createdBy ?? currentUser?.id ?? 'usr-sekkanwil',
            createdAt: existingAgenda?.createdAt ?? now,
            updatedAt: now,
          });
        });
      } else {
        let nextLinkedLoanId: string | undefined = existingAgenda?.linkedLoanId;
        if (!payload.butuhMobilDinas && hasActiveLinkedLoan && existingLinkedLoan) {
          loansToSave.push({ ...existingLinkedLoan, status: 'DIBATALKAN' });
          nextLinkedLoanId = undefined;
        } else if (payload.butuhMobilDinas && hasActiveLinkedLoan && existingLinkedLoan) {
          const targetVehicleId = payload.alokasiMobil?.vehicleId ?? existingLinkedLoan.vehicleId;
          const targetDriverId =
            payload.alokasiMobil !== undefined ? payload.alokasiMobil.driverId || undefined : existingLinkedLoan.driverId;
          const loanConflicts = detectLoanConflicts(
            {
              ignoreLoanId: existingLinkedLoan.id,
              dates: range.dates,
              waktuMulai: payload.waktuMulai,
              waktuSelesai: payload.waktuSelesai,
              vehicleId: targetVehicleId,
              driverId: targetDriverId,
              equipmentIds: existingLinkedLoan.equipmentIds ?? [],
            },
            data.loans,
            data.vehicles,
            data.equipment,
            data.drivers,
            data.availabilities
          );
          if (loanConflicts.length > 0) {
            return {
              ok: false,
              conflicts: loanConflicts,
              error: `Benturan alokasi kendaraan/pengemudi: ${loanConflicts[0].alasan}`,
            };
          }
          loansToSave.push({
            ...existingLinkedLoan,
            tanggal: range.dates[0],
            waktuMulai: payload.waktuMulai,
            waktuSelesai: payload.waktuSelesai,
            vehicleId: targetVehicleId,
            driverId: targetDriverId,
            tujuanDaerah: payload.alokasiMobil?.tujuanDaerah?.trim() || payload.lokasi,
            alasanPenggunaan:
              payload.alokasiMobil?.alasanPenggunaan?.trim() || existingLinkedLoan.alasanPenggunaan,
            jumlahPenumpang: payload.alokasiMobil?.jumlahPenumpang ?? existingLinkedLoan.jumlahPenumpang,
          });
        }
        range.dates.forEach((tgl, i) => {
          agendasToSave.push({
            id: i === 0 && payload.id ? payload.id : uid('agd'),
            batchId: existingAgenda?.batchId ?? batchId,
            tanggal: tgl,
            waktuMulai: payload.waktuMulai,
            waktuSelesai: payload.waktuSelesai,
            judul: payload.judul.trim(),
            kategoriId: payload.kategoriId,
            pimpinanIds: payload.pimpinanIds,
            unitId: payload.unitId,
            lokasi: payload.lokasi.trim(),
            tautanMeeting: payload.tautanMeeting.trim(),
            tautanMateri: payload.tautanMateri.trim(),
            prioritas: payload.prioritas,
            status: existingAgenda?.status ?? 'AKTIF',
            statusUsulanPimpinan: payload.statusUsulanPimpinan,
            catatanSekretaris: payload.catatanSekretaris.trim(),
            butuhMobilDinas: payload.butuhMobilDinas,
            linkedLoanId: nextLinkedLoanId,
            delegatedToUserId: i === 0 ? existingAgenda?.delegatedToUserId : undefined,
            delegatedToName: i === 0 ? existingAgenda?.delegatedToName : undefined,
            delegationNote: i === 0 ? existingAgenda?.delegationNote : undefined,
            notulensi: i === 0 ? existingAgenda?.notulensi : undefined,
            createdBy: existingAgenda?.createdBy ?? currentUser?.id ?? 'usr-sekkanwil',
            createdAt: existingAgenda?.createdAt ?? now,
            updatedAt: now,
          });
        });
      }

      await upsertManyEntities('agendas', agendasToSave);
      if (loansToSave.length > 0) {
        await upsertManyEntities('loans', loansToSave);
      }

      await writeAudit(
        payload.id ? 'UBAH_AGENDA' : 'REKAM_AGENDA',
        'Agendas',
        agendasToSave[0].id,
        `${agendasToSave.length} baris agenda "${payload.judul}" (${range.dates[0]} s.d. ${range.dates[range.dates.length - 1]})`,
        payload.alasanKoreksi || ''
      );

      if (payload.statusUsulanPimpinan === 'USULAN') {
        const involvesKanwil = payload.pimpinanIds.includes('unit-kanwil');
        const unitLeadersToNotify = data.users.filter(
          (u) =>
            u.status === 'AKTIF' &&
            u.role === 'KEPALA_BAGIAN' &&
            (u.unitId === payload.unitId || payload.pimpinanIds.includes(u.unitId))
        );
        if (involvesKanwil || unitLeadersToNotify.length === 0) {
          await createNotification({
            targetRole: 'SEKRETARIS_KANWIL',
            judul: 'Usulan Kehadiran Pimpinan Baru',
            pesan: `${currentUser?.nama ?? 'Unit'} mengusulkan kehadiran pimpinan untuk "${payload.judul}".`,
            tipe: 'AGENDA',
            targetTab: 'ruang-pimpinan',
            targetRecordId: agendasToSave[0].id,
          });
        }
        for (const kb of unitLeadersToNotify) {
          await createNotification({
            targetUserId: kb.id,
            judul: 'Usulan Kehadiran Pimpinan Bagian/Bidang',
            pesan: `${currentUser?.nama ?? 'Unit'} mengusulkan kehadiran pada "${payload.judul}".`,
            tipe: 'AGENDA',
            targetTab: 'ruang-pimpinan',
            targetRecordId: agendasToSave[0].id,
          });
        }
      }

      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }

      if (payload.statusUsulanPimpinan !== 'USULAN') {
        pushToast({
          title: payload.id ? 'Agenda Diperbarui' : 'Agenda Tersimpan',
          message:
            loansToSave.length > 0
              ? `${agendasToSave.length} agenda & alokasi mobil dinas otomatis disetujui.`
              : `${agendasToSave.length} jadwal agenda berhasil disimpan ke Google Sheets.`,
          variant: 'success',
        });
      }

      return { ok: true, createdIds: agendasToSave.map((a) => a.id) };
    },
    [createNotification, currentUser, data.agendas, data.availabilities, data.drivers, data.loans, data.units, data.users, data.vehicles, pushToast, refreshData, writeAudit]
  );

  const quickFlagAgenda = useCallback(
    async (agendaId: string, status: AgendaStatus, reason = '') => {
      const target = data.agendas.find((a) => a.id === agendaId);
      if (!target || !canQuickFlagAgenda(currentUser, target)) return;
      await upsertEntity('agendas', { ...target, status, updatedAt: nowWibIso() });
      await writeAudit('UBAH_STATUS_AGENDA', 'Agendas', agendaId, `Status agenda "${target.judul}" -> ${status}`, reason);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({
          title: 'Status Agenda Diperbarui',
          message: `"${target.judul}" ditandai sebagai ${status}.`,
          variant: 'success',
        });
      }
    },
    [currentUser, data.agendas, pushToast, refreshData, writeAudit]
  );

  const duplicateAgendaNextDay = useCallback(
    async (agendaId: string) => {
      const source = data.agendas.find((a) => a.id === agendaId);
      if (!source) return { ok: false, error: 'Agenda tidak ditemukan.' };
      if (!canModifyAgenda(currentUser, source)) {
        return { ok: false, error: 'Anda tidak memiliki izin menduplikasi agenda ini.' };
      }
      const nextDate = addDaysWib(source.tanggal, 1);
      const conflicts = detectAgendaConflicts(
        {
          dates: [nextDate],
          waktuMulai: source.waktuMulai,
          waktuSelesai: source.waktuSelesai,
          pimpinanIds: source.pimpinanIds,
          lokasi: source.lokasi,
        },
        data.agendas,
        data.units
      );
      if (conflicts.length > 0) {
        return { ok: false, error: `Duplikasi ke ${nextDate} bentrok dengan "${conflicts[0].konflikDengan}".`, conflicts };
      }

      const now = nowWibIso();
      const copy: Agenda = {
        ...source,
        id: uid('agd'),
        tanggal: nextDate,
        status: 'AKTIF',
        linkedLoanId: undefined,
        butuhMobilDinas: false,
        createdBy: currentUser?.id ?? source.createdBy,
        createdAt: now,
        updatedAt: now,
      };
      await upsertEntity('agendas', copy);
      await writeAudit('DUPLIKASI_AGENDA', 'Agendas', copy.id, `Duplikasi "${source.judul}" ke ${nextDate}`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Agenda Diduplikasi', message: `Salinan dibuat untuk tanggal ${nextDate}.`, variant: 'success' });
      return { ok: true };
    },
    [currentUser, data.agendas, data.units, pushToast, refreshData, writeAudit]
  );

  const deleteAgenda = useCallback(
    async (agendaId: string, reason = '') => {
      const target = data.agendas.find((a) => a.id === agendaId);
      if (!target || !canModifyAgenda(currentUser, target)) return;
      await deleteEntity('agendas', agendaId);
      if (target.linkedLoanId) {
        const linked = data.loans.find((l) => l.id === target.linkedLoanId);
        if (linked && (linked.status === 'MENUNGGU' || linked.status === 'DISETUJUI')) {
          await upsertEntity('loans', { ...linked, status: 'DIBATALKAN' });
        }
      }
      await writeAudit('HAPUS_AGENDA', 'Agendas', agendaId, `Menghapus agenda "${target.judul}"`, reason);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Agenda Dihapus', message: 'Catatan agenda telah dihapus dari sistem.', variant: 'info' });
      }
    },
    [currentUser, data.agendas, data.loans, pushToast, refreshData, writeAudit]
  );

  const decideLeaderProposal = useCallback(
    async (agendaId: string, decision: Exclude<LeaderProposalStatus, 'TIDAK_PERLU' | 'USULAN'>, note: string) => {
      const target = data.agendas.find((a) => a.id === agendaId);
      if (!target || !canApproveLeaderProposal(currentUser, target)) return;
      await upsertEntity('agendas', {
        ...target,
        statusUsulanPimpinan: decision,
        catatanSekretaris: note || target.catatanSekretaris,
        updatedAt: nowWibIso(),
      });
      await writeAudit('KEPUTUSAN_USULAN_PIMPINAN', 'Agendas', agendaId, `Usulan "${target.judul}" -> ${decision}`, note);
      await createNotification({
        targetUserId: target.createdBy,
        judul: `Usulan Kehadiran Pimpinan ${decision}`,
        pesan: `Agenda "${target.judul}": ${note || decision}`,
        tipe: 'AGENDA',
        targetTab: 'dashboard',
        targetRecordId: agendaId,
      });
      await refreshData();
    },
    [createNotification, currentUser, data.agendas, refreshData, writeAudit]
  );

  const delegateAgenda = useCallback(
    async (
      agendaId: string,
      payload: { delegatedToUserId?: string; delegatedToName: string; delegationNote: string }
    ) => {
      const target = data.agendas.find((a) => a.id === agendaId);
      if (!target || !canDelegateAgenda(currentUser, target)) return;
      const cleanName = payload.delegatedToName.trim();
      const updated: Agenda = {
        ...target,
        delegatedToUserId: cleanName ? payload.delegatedToUserId || undefined : undefined,
        delegatedToName: cleanName || undefined,
        delegationNote: cleanName ? payload.delegationNote.trim() : undefined,
        statusUsulanPimpinan:
          cleanName && target.statusUsulanPimpinan === 'USULAN' ? 'DISETUJUI' : target.statusUsulanPimpinan,
        updatedAt: nowWibIso(),
      };
      await upsertEntity('agendas', updated);
      await writeAudit(
        'DELEGASI_AGENDA',
        'Agendas',
        agendaId,
        cleanName
          ? `Kehadiran agenda "${target.judul}" diwakilkan kepada ${cleanName}`
          : `Penugasan perwakilan agenda "${target.judul}" dibatalkan.`,
        payload.delegationNote
      );
      if (cleanName && payload.delegatedToUserId) {
        const delegatorLabel =
          currentUser?.role === 'KEPALA_KANWIL'
            ? 'Kepala Kantor Wilayah'
            : currentUser?.role === 'SEKRETARIS_KANWIL'
            ? 'Sekretaris Kepala Kantor Wilayah'
            : currentUser?.nama || 'Pimpinan';
        const noteSuffix = payload.delegationNote.trim()
          ? ` Catatan: ${payload.delegationNote.trim()}`
          : '';
        await createNotification({
          targetUserId: payload.delegatedToUserId,
          judul: 'Delegasi Agenda Pimpinan',
          pesan: `${delegatorLabel} mendelegasikan agenda "${target.judul}" (${target.tanggal}, ${target.waktuMulai}–${target.waktuSelesai} WIB, lokasi: ${target.lokasi}) kepada Anda.${noteSuffix}`,
          tipe: 'AGENDA',
          targetTab: 'dashboard',
          targetRecordId: agendaId,
        });
      }
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({
          title: cleanName ? 'Agenda Berhasil Didelegasikan' : 'Delegasi Dibatalkan',
          message: cleanName
            ? `Agenda "${target.judul}" didelegasikan kepada ${cleanName}${payload.delegatedToUserId ? ' dan notifikasi dalam aplikasi telah dikirim.' : '.'}`
            : 'Penugasan perwakilan dihapus.',
          variant: 'success',
        });
      }
    },
    [createNotification, currentUser, data.agendas, pushToast, refreshData, writeAudit]
  );

  const saveAgendaMinutes = useCallback(
    async (agendaId: string, notulensi: string) => {
      const target = data.agendas.find((a) => a.id === agendaId);
      if (!target || !canEditMinutesOrActionItem(currentUser, target)) return;
      await upsertEntity('agendas', {
        ...target,
        notulensi: notulensi.trim(),
        updatedAt: nowWibIso(),
      });
      await writeAudit('SIMPAN_NOTULENSI', 'Agendas', agendaId, `Notulensi agenda "${target.judul}" diperbarui.`);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({
          title: 'Notulensi Tersimpan',
          message: `Catatan hasil rapat "${target.judul}" berhasil disimpan.`,
          variant: 'success',
        });
      }
    },
    [currentUser, data.agendas, pushToast, refreshData, writeAudit]
  );

  const saveActionItem = useCallback(
    async (payload: {
      id?: string;
      agendaId: string;
      judulTugas: string;
      picUserId?: string;
      picNama: string;
      unitId: string;
      tenggat: string;
      status: ActionItemStatus;
      catatan: string;
    }) => {
      const agenda = data.agendas.find((a) => a.id === payload.agendaId);
      const existing = payload.id ? data.actionItems.find((i) => i.id === payload.id) : undefined;
      if (existing) {
        const canFullEdit =
          agenda || currentUser?.role !== 'KEPALA_BAGIAN'
            ? canEditMinutesOrActionItem(currentUser, agenda)
            : isActionItemInUnitScope(currentUser, existing);
        const canStatusOnly = canUpdateActionItemStatus(currentUser, existing, agenda);
        if (!canFullEdit && !canStatusOnly) return;
      } else if (!agenda || !canEditMinutesOrActionItem(currentUser, agenda)) {
        return;
      }

      const now = nowWibIso();
      const record: ActionItem = {
        id: existing?.id ?? uid('act'),
        agendaId: payload.agendaId,
        judulTugas: payload.judulTugas.trim(),
        picUserId: payload.picUserId || undefined,
        picNama: payload.picNama.trim(),
        unitId: payload.unitId,
        tenggat: payload.tenggat,
        status: payload.status,
        catatan: payload.catatan.trim(),
        createdBy: existing?.createdBy ?? currentUser?.id ?? 'usr-kakanwil',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await upsertEntity('actionItems', record);
      await writeAudit(
        existing ? 'UBAH_TINDAK_LANJUT' : 'TAMBAH_TINDAK_LANJUT',
        'ActionItems',
        record.id,
        `Tindak lanjut "${record.judulTugas}" (${record.status}) · PIC: ${record.picNama}`
      );
      if (!existing && record.picUserId && record.picUserId !== currentUser?.id) {
        await createNotification({
          targetUserId: record.picUserId,
          judul: 'Tindak Lanjut Rapat Baru',
          pesan: `Anda ditunjuk sebagai PIC: "${record.judulTugas}" (tenggat ${record.tenggat}).`,
          tipe: 'AGENDA',
          targetTab: 'kalender',
          targetRecordId: record.agendaId,
        });
      }
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({
          title: existing ? 'Tindak Lanjut Diperbarui' : 'Tindak Lanjut Ditambahkan',
          message: `"${record.judulTugas}" (${record.status}).`,
          variant: 'success',
        });
      }
    },
    [createNotification, currentUser, data.actionItems, data.agendas, pushToast, refreshData, writeAudit]
  );

  const deleteActionItem = useCallback(
    async (actionItemId: string) => {
      const existing = data.actionItems.find((i) => i.id === actionItemId);
      if (!existing) return;
      const agenda = data.agendas.find((a) => a.id === existing.agendaId);
      const allowDelete =
        agenda || currentUser?.role !== 'KEPALA_BAGIAN'
          ? canEditMinutesOrActionItem(currentUser, agenda)
          : isActionItemInUnitScope(currentUser, existing);
      if (!allowDelete) return;
      await deleteEntity('actionItems', actionItemId);
      await writeAudit('HAPUS_TINDAK_LANJUT', 'ActionItems', actionItemId, `Menghapus tindak lanjut "${existing.judulTugas}"`);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Tindak Lanjut Dihapus', message: 'Item tindak lanjut telah dihapus.', variant: 'info' });
      }
    },
    [currentUser, data.actionItems, data.agendas, pushToast, refreshData, writeAudit]
  );

  // AVAILABILITY (DINAS LUAR / CUTI / DIKLAT / IZIN)
  const saveAvailability = useCallback(
    async (payload: SaveAvailabilityPayload): Promise<{ ok: boolean; error?: string }> => {
      if (!canSubmitAvailability(currentUser)) {
        return { ok: false, error: 'Silakan login untuk mencatat ketidakhadiran / dinas luar / cuti.' };
      }
      const existing = payload.id ? data.availabilities.find((a) => a.id === payload.id) : undefined;
      if (payload.id && (!existing || !canModifyAvailability(currentUser, existing))) {
        return { ok: false, error: 'Anda tidak memiliki izin mengubah catatan ini.' };
      }
      if (!payload.subjekNama.trim()) {
        return { ok: false, error: 'Pilih atau isi nama pejabat / pegawai / pengemudi.' };
      }
      if (!payload.tanggalMulai || !payload.tanggalSelesai) {
        return { ok: false, error: 'Tanggal mulai dan tanggal selesai wajib diisi.' };
      }
      if (payload.tanggalSelesai < payload.tanggalMulai) {
        return { ok: false, error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' };
      }
      if (!payload.sepanjangHari) {
        if (!payload.waktuMulai || !payload.waktuSelesai || payload.waktuSelesai <= payload.waktuMulai) {
          return { ok: false, error: 'Jam selesai harus lebih besar dari jam mulai.' };
        }
      }
      if (!payload.tujuanAtauKeterangan.trim()) {
        return { ok: false, error: 'Keterangan / tujuan wajib diisi.' };
      }

      const actor = currentUser!;
      const canDirectApprove =
        ['ADMIN', 'SEKRETARIS_KANWIL', 'KEPALA_KANWIL', 'PENGELOLA_DINAS_LUAR'].includes(actor.role) ||
        (actor.role === 'KEPALA_BAGIAN' && payload.unitId === actor.unitId) ||
        (payload.subjekTipe === 'PENGEMUDI' && canManageDrivers(actor)) ||
        (actor.role === 'SEKRETARIS_UNIT' && payload.subjekTipe === 'PIMPINAN' && payload.unitId === actor.unitId);

      const nextStatus: AvailabilityStatus = canDirectApprove
        ? payload.status ?? existing?.status ?? 'DISETUJUI'
        : 'MENUNGGU';

      const now = nowWibIso();
      const record: AvailabilityEntry = {
        id: existing?.id ?? uid('avl'),
        subjekTipe: payload.subjekTipe,
        userId: payload.userId || undefined,
        driverId: payload.driverId || undefined,
        subjekNama: payload.subjekNama.trim(),
        unitId: payload.unitId || 'unit-umum',
        jabatan: payload.jabatan.trim(),
        jenis: payload.jenis,
        tanggalMulai: payload.tanggalMulai,
        tanggalSelesai: payload.tanggalSelesai,
        sepanjangHari: payload.sepanjangHari,
        waktuMulai: payload.sepanjangHari ? undefined : payload.waktuMulai,
        waktuSelesai: payload.sepanjangHari ? undefined : payload.waktuSelesai,
        tujuanAtauKeterangan: payload.tujuanAtauKeterangan.trim(),
        nomorSuratTugas: payload.nomorSuratTugas?.trim() || undefined,
        penggantiNama: payload.penggantiNama?.trim() || undefined,
        status: nextStatus,
        catatanApproval:
          existing?.catatanApproval ??
          (nextStatus === 'DISETUJUI' && canDirectApprove ? `Dicatat langsung oleh ${actor.nama}.` : undefined),
        approvedBy: nextStatus === 'DISETUJUI' ? existing?.approvedBy ?? actor.id : existing?.approvedBy,
        createdBy: existing?.createdBy ?? actor.id,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await upsertEntity('availabilities', record);

      const today = todayWib();
      if (
        record.status === 'DISETUJUI' &&
        record.subjekTipe === 'PENGEMUDI' &&
        record.driverId &&
        today >= record.tanggalMulai &&
        today <= record.tanggalSelesai
      ) {
        const drv = data.drivers.find((d) => d.id === record.driverId);
        if (drv && drv.status !== 'LIBUR') {
          await upsertEntity('drivers', { ...drv, status: 'LIBUR' });
        }
      }

      const kindLabel = AVAILABILITY_KIND_LABELS[record.jenis] ?? record.jenis;
      await writeAudit(
        payload.id ? 'UBAH_KETERSEDIAAN' : 'REKAM_KETERSEDIAAN',
        'Availabilities',
        record.id,
        `${record.subjekNama} · ${kindLabel} (${record.tanggalMulai} s.d. ${record.tanggalSelesai}) [${record.status}]`
      );

      if (!payload.id && record.status === 'MENUNGGU') {
        if (record.subjekTipe === 'PENGEMUDI') {
          await createNotification({
            targetRole: 'PENGELOLA_ASET',
            judul: `Pengajuan ${kindLabel} Pengemudi`,
            pesan: `${record.subjekNama} mengajukan ${kindLabel.toLowerCase()} (${record.tanggalMulai} s.d. ${record.tanggalSelesai}).`,
            tipe: 'SISTEM',
            targetTab: 'dashboard',
            targetRecordId: record.id,
          });
        } else {
          const kabids = data.users.filter(
            (u) =>
              u.status === 'AKTIF' &&
              u.role === 'KEPALA_BAGIAN' &&
              u.unitId === record.unitId &&
              u.id !== actor.id
          );
          if (kabids.length > 0) {
            for (const kb of kabids) {
              await createNotification({
                targetUserId: kb.id,
                judul: `Pengajuan ${kindLabel} Pegawai`,
                pesan: `${record.subjekNama} mengajukan ${kindLabel.toLowerCase()} (${record.tanggalMulai} s.d. ${record.tanggalSelesai}).`,
                tipe: 'SISTEM',
                targetTab: 'dashboard',
                targetRecordId: record.id,
              });
            }
          } else {
            await createNotification({
              targetRole: 'SEKRETARIS_KANWIL',
              judul: `Pengajuan ${kindLabel} Baru`,
              pesan: `${record.subjekNama} mengajukan ${kindLabel.toLowerCase()} (${record.tanggalMulai} s.d. ${record.tanggalSelesai}).`,
              tipe: 'SISTEM',
              targetTab: 'dashboard',
              targetRecordId: record.id,
            });
          }
        }
        await createNotification({
          targetRole: 'PENGELOLA_DINAS_LUAR',
          judul: `Pengajuan ${kindLabel} Baru`,
          pesan: `${record.subjekNama} mengajukan ${kindLabel.toLowerCase()} (${record.tanggalMulai} s.d. ${record.tanggalSelesai}).`,
          tipe: 'SISTEM',
          targetTab: 'manajemen-kehadiran',
          targetRecordId: record.id,
        });
      }

      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }

      pushToast({
        title: payload.id ? 'Catatan Ketersediaan Diperbarui' : 'Catatan Ketersediaan Disimpan',
        message: `${record.subjekNama} · ${kindLabel} (${record.status === 'MENUNGGU' ? 'Menunggu Persetujuan' : 'Disetujui'}).`,
        variant: 'success',
      });
      return { ok: true };
    },
    [createNotification, currentUser, data.availabilities, data.drivers, data.users, pushToast, refreshData, writeAudit]
  );

  const decideAvailability = useCallback(
    async (id: string, decision: 'DISETUJUI' | 'DITOLAK', note = ''): Promise<{ ok: boolean; error?: string }> => {
      const target = data.availabilities.find((a) => a.id === id);
      if (!target) return { ok: false, error: 'Data tidak ditemukan.' };
      if (!canApproveAvailability(currentUser, target)) {
        return { ok: false, error: 'Anda tidak memiliki kewenangan memproses persetujuan ini.' };
      }

      const updated: AvailabilityEntry = {
        ...target,
        status: decision,
        catatanApproval: note.trim() || (decision === 'DISETUJUI' ? 'Disetujui.' : 'Ditolak.'),
        approvedBy: currentUser?.id,
        updatedAt: nowWibIso(),
      };
      await upsertEntity('availabilities', updated);

      const today = todayWib();
      if (
        decision === 'DISETUJUI' &&
        updated.subjekTipe === 'PENGEMUDI' &&
        updated.driverId &&
        today >= updated.tanggalMulai &&
        today <= updated.tanggalSelesai
      ) {
        const drv = data.drivers.find((d) => d.id === updated.driverId);
        if (drv && drv.status !== 'LIBUR') {
          await upsertEntity('drivers', { ...drv, status: 'LIBUR' });
        }
      }

      const kindLabel = AVAILABILITY_KIND_LABELS[updated.jenis] ?? updated.jenis;
      await writeAudit(
        'APPROVAL_KETERSEDIAAN',
        'Availabilities',
        id,
        `${updated.subjekNama} (${kindLabel}) -> ${decision}`,
        note
      );

      const notifyUserId = updated.userId || updated.createdBy;
      if (notifyUserId && notifyUserId !== currentUser?.id) {
        const notifyUserObj = data.users.find((u) => u.id === notifyUserId);
        const canOpenAttendance =
          notifyUserObj?.role === 'ADMIN' || notifyUserObj?.role === 'PENGELOLA_DINAS_LUAR';
        await createNotification({
          targetUserId: notifyUserId,
          judul: `Pengajuan ${kindLabel} ${decision === 'DISETUJUI' ? 'Disetujui' : 'Ditolak'}`,
          pesan: `${kindLabel} (${updated.tanggalMulai} s.d. ${updated.tanggalSelesai}): ${updated.catatanApproval}`,
          tipe: 'SISTEM',
          targetTab: canOpenAttendance ? 'manajemen-kehadiran' : 'dashboard',
          targetRecordId: id,
        });
      }

      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }

      pushToast({
        title: `Pengajuan ${decision === 'DISETUJUI' ? 'Disetujui' : 'Ditolak'}`,
        message: `${updated.subjekNama} · ${kindLabel}.`,
        variant: decision === 'DISETUJUI' ? 'success' : 'info',
      });
      return { ok: true };
    },
    [createNotification, currentUser, data.availabilities, data.drivers, pushToast, refreshData, writeAudit]
  );

  const deleteAvailability = useCallback(
    async (id: string) => {
      const target = data.availabilities.find((a) => a.id === id);
      if (!target || (!canModifyAvailability(currentUser, target) && !isAdmin(currentUser))) return;
      await deleteEntity('availabilities', id);
      await writeAudit(
        'HAPUS_KETERSEDIAAN',
        'Availabilities',
        id,
        `Menghapus catatan ${AVAILABILITY_KIND_LABELS[target.jenis] ?? target.jenis} atas nama ${target.subjekNama}`
      );
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({
          title: 'Catatan Dihapus',
          message: `Catatan ketersediaan ${target.subjekNama} telah dihapus.`,
          variant: 'info',
        });
      }
    },
    [currentUser, data.availabilities, pushToast, refreshData, writeAudit]
  );

  // LOANS
  const submitLoan = useCallback(
    async (payload: SaveLoanPayload) => {
      if (!canSubmitLoan(currentUser)) {
        return { ok: false, error: 'Peran Anda tidak diizinkan mengajukan peminjaman aset.' };
      }
      if (payload.waktuSelesai <= payload.waktuMulai) {
        return { ok: false, error: 'Jam selesai harus lebih besar dari jam mulai.' };
      }
      if (!payload.vehicleId && payload.equipmentIds.length === 0) {
        return { ok: false, error: 'Pilih minimal satu kendaraan atau peralatan elektronik.' };
      }

      const range = expandDateRange(payload.tanggalMulai, payload.tanggalSelesai ?? payload.tanggalMulai, 31);
      if (range.error) return { ok: false, error: range.error };

      const conflicts = detectLoanConflicts(
        {
          dates: range.dates,
          waktuMulai: payload.waktuMulai,
          waktuSelesai: payload.waktuSelesai,
          vehicleId: payload.vehicleId,
          equipmentIds: payload.equipmentIds,
        },
        data.loans,
        data.vehicles,
        data.equipment,
        data.drivers,
        data.availabilities
      );

      if (conflicts.length > 0) {
        return { ok: false, conflicts, error: 'Terdapat benturan jadwal peminjaman aset pada tanggal/jam tersebut.' };
      }

      const now = nowWibIso();
      const batchId = uid('lbatch');
      const createdLoans: Loan[] = range.dates.map((tgl) => ({
        id: uid('loan'),
        batchId,
        jenisPeminjaman: payload.jenisPeminjaman,
        tanggal: tgl,
        waktuMulai: payload.waktuMulai,
        waktuSelesai: payload.waktuSelesai,
        pemohonId: currentUser?.id ?? 'usr-pegawai',
        unitId: currentUser?.unitId ?? 'unit-umum',
        tujuanDaerah: payload.tujuanDaerah.trim(),
        alasanPenggunaan: payload.alasanPenggunaan.trim(),
        jumlahPenumpang: payload.jumlahPenumpang,
        vehicleId: payload.vehicleId || undefined,
        equipmentIds: payload.equipmentIds,
        usulanDriverId: payload.usulanDriverId || undefined,
        status: 'MENUNGGU',
        createdAt: now,
      }));

      await upsertManyEntities('loans', createdLoans);
      await writeAudit(
        'AJUKAN_PEMINJAMAN',
        'Loans',
        createdLoans[0].id,
        `${createdLoans.length} hari permohonan ${payload.jenisPeminjaman} ke ${payload.tujuanDaerah}`
      );
      await createNotification({
        targetRole: 'PENGELOLA_ASET',
        judul: 'Permohonan Peminjaman Baru',
        pesan: `${currentUser?.nama ?? 'Pegawai'} mengajukan peminjaman ${payload.jenisPeminjaman.toLowerCase()} ke ${payload.tujuanDaerah}.`,
        tipe: 'PEMINJAMAN',
        targetTab: 'peminjaman',
        targetRecordId: createdLoans[0].id,
      });

      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      return { ok: true, createdLoans };
    },
    [createNotification, currentUser, data.availabilities, data.drivers, data.equipment, data.loans, data.vehicles, refreshData, writeAudit]
  );

  const approveOrRejectLoan = useCallback(
    async (
      loanId: string,
      decision: 'DISETUJUI' | 'DITOLAK',
      updates: { vehicleId?: string; equipmentIds?: string[]; driverId?: string; catatanApproval: string }
    ) => {
      const target = data.loans.find((l) => l.id === loanId);
      if (!target) return { ok: false, error: 'Permohonan tidak ditemukan.' };
      if (!canApproveLoan(currentUser, target)) {
        return { ok: false, error: 'Anda tidak memiliki kewenangan untuk memproses permohonan ini.' };
      }

      const nextVehicleId = updates.vehicleId ?? target.vehicleId;
      const nextEqIds = updates.equipmentIds ?? target.equipmentIds;
      const nextDriverId = updates.driverId ?? target.driverId;

      if (decision === 'DISETUJUI') {
        const conflicts = detectLoanConflicts(
          {
            ignoreLoanId: loanId,
            dates: [target.tanggal],
            waktuMulai: target.waktuMulai,
            waktuSelesai: target.waktuSelesai,
            vehicleId: nextVehicleId,
            equipmentIds: nextEqIds,
            driverId: nextDriverId,
          },
          data.loans,
          data.vehicles,
          data.equipment,
          data.drivers,
          data.availabilities
        );
        if (conflicts.length > 0) {
          return { ok: false, conflicts, error: conflicts[0].alasan };
        }
      }

      const updated: Loan = {
        ...target,
        vehicleId: nextVehicleId,
        equipmentIds: nextEqIds,
        driverId: nextDriverId,
        status: decision,
        catatanApproval: updates.catatanApproval,
        approvedBy: currentUser?.id,
      };

      await upsertEntity('loans', updated);
      await writeAudit('APPROVAL_PEMINJAMAN', 'Loans', loanId, `Permohonan -> ${decision}`, updates.catatanApproval);
      await createNotification({
        targetUserId: target.pemohonId,
        judul: `Peminjaman ${decision}`,
        pesan: `Permohonan ke ${target.tujuanDaerah} (${target.tanggal}) telah ${decision.toLowerCase()}.`,
        tipe: 'PEMINJAMAN',
        targetTab: 'peminjaman',
        targetRecordId: loanId,
      });
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      return { ok: true };
    },
    [createNotification, currentUser, data.availabilities, data.drivers, data.equipment, data.loans, data.vehicles, refreshData, writeAudit]
  );

  const cancelLoan = useCallback(
    async (loanId: string) => {
      const target = data.loans.find((l) => l.id === loanId);
      if (!target || !canCancelOwnLoan(currentUser, target)) return;
      await upsertEntity('loans', { ...target, status: 'DIBATALKAN' });
      await writeAudit('BATAL_PEMINJAMAN', 'Loans', loanId, `Pemohon membatalkan permohonan ke ${target.tujuanDaerah}`);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Permohonan Dibatalkan', message: 'Status peminjaman diubah menjadi Dibatalkan.', variant: 'info' });
      }
    },
    [currentUser, data.loans, pushToast, refreshData, writeAudit]
  );

  const recordDriverStartTrip = useCallback(
    async (loanId: string, odometerAwal: number, kondisiAwal: string) => {
      if (!currentUser || (currentUser.role !== 'PENGEMUDI' && !canApproveVehicleLoan(currentUser) && !isAdmin(currentUser))) {
        return;
      }
      const target = data.loans.find((l) => l.id === loanId);
      if (!target) return;
      await upsertEntity('loans', { ...target, status: 'BERJALAN' });
      const handover: Handover = {
        id: uid('hnd'),
        loanId,
        driverId: target.driverId,
        odometerAwal,
        kondisiAwal,
        waktuSerah: nowWibIso(),
        petugasSerah: currentUser?.nama ?? 'Pengemudi',
      };
      await upsertEntity('handovers', handover);
      if (target.vehicleId) {
        const veh = data.vehicles.find((v) => v.id === target.vehicleId);
        if (veh && odometerAwal > (Number(veh.odometerSaatIni) || 0)) {
          await upsertEntity('vehicles', { ...veh, odometerSaatIni: odometerAwal });
        }
      }
      await writeAudit('MULAI_PERJALANAN', 'Handovers', handover.id, `Odometer awal ${odometerAwal} km (${kondisiAwal})`);
      const latestSnap = await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Perjalanan Dimulai', message: 'Odometer awal dan kondisi kendaraan tercatat.', variant: 'success' });
        void syncFleetComplianceNotifications(latestSnap, currentUser, true);
      }
    },
    [currentUser, data.loans, data.vehicles, pushToast, refreshData, syncFleetComplianceNotifications, writeAudit]
  );

  const recordDriverCompleteTrip = useCallback(
    async (loanId: string, odometerAkhir: number, kondisiAkhir: string, kendala: string, fotoFile?: File | null) => {
      if (!currentUser || (currentUser.role !== 'PENGEMUDI' && !canApproveVehicleLoan(currentUser) && !isAdmin(currentUser))) {
        return;
      }
      const target = data.loans.find((l) => l.id === loanId);
      if (!target) return;
      const existingHandover = data.handovers.find((h) => h.loanId === loanId);
      let buktiFotoUrl = existingHandover?.buktiFotoUrl ?? '';
      if (fotoFile) {
        const up = await uploadImageToDriveOrDataUrl(fotoFile, data.settings);
        buktiFotoUrl = up.url;
      }

      await upsertEntity('loans', { ...target, status: 'SELESAI' });
      const handover: Handover = {
        id: existingHandover?.id ?? uid('hnd'),
        loanId,
        driverId: target.driverId,
        odometerAwal: existingHandover?.odometerAwal,
        odometerAkhir,
        kondisiAwal: existingHandover?.kondisiAwal ?? 'Baik',
        kondisiAkhir,
        kendala,
        buktiFotoUrl,
        waktuSerah: existingHandover?.waktuSerah ?? nowWibIso(),
        waktuKembali: nowWibIso(),
        petugasSerah: existingHandover?.petugasSerah ?? 'TURT',
        petugasTerima: currentUser?.nama ?? 'Pengemudi',
      };
      await upsertEntity('handovers', handover);
      if (target.vehicleId) {
        const veh = data.vehicles.find((v) => v.id === target.vehicleId);
        if (veh && odometerAkhir > (Number(veh.odometerSaatIni) || 0)) {
          await upsertEntity('vehicles', { ...veh, odometerSaatIni: odometerAkhir });
        }
      }
      await writeAudit('SELESAI_PERJALANAN', 'Handovers', handover.id, `Odometer akhir ${odometerAkhir} km. Kendala: ${kendala || 'Tidak ada'}`);
      const latestSnap = await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Perjalanan Selesai', message: 'Dokumentasi pengembalian & odometer akhir tersimpan.', variant: 'success' });
        void syncFleetComplianceNotifications(latestSnap, currentUser, true);
      }
    },
    [currentUser, data.handovers, data.loans, data.settings, data.vehicles, pushToast, refreshData, syncFleetComplianceNotifications, writeAudit]
  );

  const recordEquipmentHandover = useCallback(
    async (loanId: string, mode: 'SERAH' | 'KEMBALI', kondisi: string, kendala = '') => {
      if (!canApproveEquipmentLoan(currentUser) && !isAdmin(currentUser)) return;
      const target = data.loans.find((l) => l.id === loanId);
      if (!target) return;
      const existing = data.handovers.find((h) => h.loanId === loanId);
      if (mode === 'SERAH') {
        await upsertEntity('loans', { ...target, status: 'BERJALAN' });
        await upsertEntity('handovers', {
          id: existing?.id ?? uid('hnd'),
          loanId,
          kondisiAwal: kondisi,
          waktuSerah: nowWibIso(),
          petugasSerah: currentUser?.nama ?? 'Pengelola Peralatan',
        });
      } else {
        await upsertEntity('loans', { ...target, status: 'SELESAI' });
        await upsertEntity('handovers', {
          id: existing?.id ?? uid('hnd'),
          loanId,
          kondisiAwal: existing?.kondisiAwal ?? 'Baik',
          kondisiAkhir: kondisi,
          kendala,
          waktuSerah: existing?.waktuSerah ?? nowWibIso(),
          waktuKembali: nowWibIso(),
          petugasSerah: existing?.petugasSerah ?? 'Pengelola Peralatan',
          petugasTerima: currentUser?.nama ?? 'Pengelola Peralatan',
        });
      }
      await writeAudit(`SERAH_TERIMA_${mode}`, 'Handovers', loanId, `Kondisi: ${kondisi}`);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Serah Terima Tercatat', message: `Status aset diperbarui (${mode}).`, variant: 'success' });
      }
    },
    [currentUser, data.handovers, data.loans, pushToast, refreshData, writeAudit]
  );

  const saveMaintenance = useCallback(
    async (record: SaveMaintenancePayload) => {
      if (!canManageVehicles(currentUser) && !canManageEquipment(currentUser)) return;
      const { newStnkJatuhTempo, ...rest } = record;
      const item: MaintenanceRecord = {
        ...rest,
        id: rest.id ?? uid('mnt'),
        dicatatOleh: currentUser?.nama ?? 'Pengelola Aset',
      };
      await upsertEntity('maintenance', item);

      if (item.asetTipe === 'KENDARAAN') {
        const veh = data.vehicles.find((v) => v.id === item.asetId);
        if (veh) {
          const updatedVeh: Vehicle = { ...veh };
          let changed = false;
          const odo = Number(item.odometerServis) || 0;
          if (odo > (Number(updatedVeh.odometerSaatIni) || 0)) {
            updatedVeh.odometerSaatIni = odo;
            changed = true;
          }
          if (item.jenisPemeliharaan === 'SERVIS_BERKALA' && item.status === 'SELESAI') {
            updatedVeh.lastServiceKm = odo > 0 ? odo : updatedVeh.odometerSaatIni || updatedVeh.lastServiceKm || 0;
            updatedVeh.lastServiceDate = item.tanggalSelesai || item.tanggalMulai || todayWib();
            updatedVeh.kondisi = 'BAIK';
            updatedVeh.statusOperasional = 'TERSEDIA';
            changed = true;
          } else if (item.jenisPemeliharaan === 'PAJAK_STNK' && newStnkJatuhTempo) {
            updatedVeh.stnkJatuhTempo = newStnkJatuhTempo;
            changed = true;
          } else if (item.status === 'PROSES') {
            updatedVeh.kondisi = 'PERAWATAN';
            updatedVeh.statusOperasional = 'MAINTENANCE';
            changed = true;
          } else if (item.status === 'SELESAI' && updatedVeh.statusOperasional === 'MAINTENANCE') {
            updatedVeh.kondisi = 'BAIK';
            updatedVeh.statusOperasional = 'TERSEDIA';
            changed = true;
          }
          if (changed) {
            await upsertEntity('vehicles', updatedVeh);
          }
        }
      } else if (item.asetTipe === 'PERALATAN') {
        const eq = data.equipment.find((e) => e.id === item.asetId);
        if (eq) {
          if (item.status === 'PROSES') {
            await upsertEntity('equipment', { ...eq, kondisi: 'PERAWATAN', statusOperasional: 'MAINTENANCE' });
          } else if (item.status === 'SELESAI' && eq.statusOperasional === 'MAINTENANCE') {
            await upsertEntity('equipment', { ...eq, kondisi: 'BAIK', statusOperasional: 'TERSEDIA' });
          }
        }
      }

      await writeAudit('CATAT_PEMELIHARAAN', 'Maintenance', item.id, `${item.asetTipe}: ${item.deskripsi}`);
      const latestSnap = await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Pemeliharaan Disimpan', message: 'Catatan & pembaruan status aset tersimpan.', variant: 'success' });
        void syncFleetComplianceNotifications(latestSnap, currentUser, true);
      }
    },
    [currentUser, data.equipment, data.vehicles, pushToast, refreshData, syncFleetComplianceNotifications, writeAudit]
  );

  const saveFuelLog = useCallback(
    async (payload: SaveFuelLogPayload): Promise<{ ok: boolean; error?: string }> => {
      if (!canRecordFuel(currentUser)) {
        const msg = 'Pengisian BBM hanya dapat dilakukan oleh Role Admin atau Pengelola Kendaraan & Peralatan.';
        pushToast({ title: 'Akses Ditolak', message: msg, variant: 'error' });
        return { ok: false, error: msg };
      }

      const vehicle = data.vehicles.find((v) => v.id === payload.vehicleId);
      if (!vehicle) {
        return { ok: false, error: 'Kendaraan dinas wajib dipilih.' };
      }
      if (!payload.tanggal || !payload.jam) {
        return { ok: false, error: 'Tanggal dan jam pengisian BBM wajib diisi.' };
      }
      if (!Number.isFinite(payload.odometerKm) || payload.odometerKm < 0) {
        return { ok: false, error: 'Angka odometer (km) tidak valid.' };
      }
      if (!Number.isFinite(payload.liter) || payload.liter <= 0) {
        return { ok: false, error: 'Jumlah pengisian BBM (liter) harus lebih dari 0.' };
      }
      if (!Number.isFinite(payload.nominalBiaya) || payload.nominalBiaya <= 0) {
        return { ok: false, error: 'Nominal biaya pengisian BBM (Rp) harus lebih dari 0.' };
      }
      const spbuClean = payload.spbu.trim();
      if (!spbuClean) {
        return { ok: false, error: 'Nama/lokasi SPBU wajib diisi.' };
      }

      let buktiFotoUrl = '';
      if (payload.fotoFile) {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(payload.fotoFile.type)) {
          return { ok: false, error: 'Format foto struk/BBM harus JPG, PNG, atau WebP.' };
        }
        if (payload.fotoFile.size > 5 * 1024 * 1024) {
          return { ok: false, error: 'Ukuran foto struk/BBM maksimal 5 MB.' };
        }
        const uploadRes = await uploadImageToDriveOrDataUrl(payload.fotoFile, data.settings);
        buktiFotoUrl = uploadRes.url;
      }

      const item: FuelLog = {
        id: uid('bbm'),
        vehicleId: vehicle.id,
        tanggal: payload.tanggal,
        jam: payload.jam,
        odometerKm: Math.round(payload.odometerKm),
        jenisBbm: payload.jenisBbm,
        liter: Number(payload.liter.toFixed(2)),
        nominalBiaya: Math.round(payload.nominalBiaya),
        spbu: spbuClean,
        driverId: payload.driverId || undefined,
        catatan: payload.catatan.trim(),
        buktiFotoUrl: buktiFotoUrl || undefined,
        dicatatOlehId: currentUser!.id,
        dicatatOlehNama: currentUser!.nama,
        createdAt: nowWibIso(),
      };

      await upsertEntity('fuelLogs', item);
      if (item.odometerKm > (Number(vehicle.odometerSaatIni) || 0)) {
        await upsertEntity('vehicles', { ...vehicle, odometerSaatIni: item.odometerKm });
      }
      await writeAudit(
        'CATAT_BBM',
        'FuelLogs',
        item.id,
        `${vehicle.nama} (${vehicle.nopol}) · ${item.jenisBbm} ${item.liter} L · Rp ${item.nominalBiaya.toLocaleString('id-ID')}`
      );
      const latestSnap = await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({
        title: 'Pengisian BBM Tercatat',
        message: `${vehicle.nama} (${vehicle.nopol}) · ${item.liter} liter berhasil disimpan.`,
        variant: 'success',
      });
      void syncFleetComplianceNotifications(latestSnap, currentUser, true);
      return { ok: true };
    },
    [currentUser, data.settings, data.vehicles, pushToast, refreshData, syncFleetComplianceNotifications, writeAudit]
  );

  const deleteFuelLog = useCallback(
    async (id: string) => {
      if (!canRecordFuel(currentUser)) {
        pushToast({
          title: 'Akses Ditolak',
          message: 'Hanya Admin atau Pengelola Kendaraan & Peralatan yang dapat menghapus catatan BBM.',
          variant: 'error',
        });
        return;
      }
      await deleteEntity('fuelLogs', id);
      await writeAudit('HAPUS_BBM', 'FuelLogs', id, 'Menghapus catatan pengisian BBM kendaraan dinas');
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Catatan BBM Dihapus', message: 'Data pengisian BBM telah dihapus.', variant: 'info' });
      }
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  // PENGELOLAAN KEUANGAN (TRIWULANAN AKUMULATIF)
  const saveBudgetPlan = useCallback(
    async (plan: Omit<BudgetPlan, 'id' | 'updatedBy' | 'updatedAt'> & { id?: string }) => {
      if (!currentUser || !canManageFinance(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Admin atau Pengelola Keuangan.' };
      }
      const item: BudgetPlan = {
        ...plan,
        id: plan.id ?? uid('bpl'),
        updatedBy: currentUser.nama,
        updatedAt: nowWibIso(),
      };
      await upsertEntity('budgetPlans', item);
      await writeAudit(
        plan.id ? 'UBAH_RENCANA_ANGGARAN' : 'TAMBAH_RENCANA_ANGGARAN',
        'BudgetPlans',
        item.id,
        `TA ${item.tahunAnggaran} · ${item.namaProgram} (Pagu Rp ${item.paguTotal.toLocaleString('id-ID')})`
      );
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({
        title: 'Rencana Anggaran Tersimpan',
        message: `${item.namaProgram} (TA ${item.tahunAnggaran}) berhasil disimpan.`,
        variant: 'success',
      });
      return { ok: true };
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const deleteBudgetPlan = useCallback(
    async (id: string) => {
      if (!currentUser || !canManageFinance(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Admin atau Pengelola Keuangan.' };
      }
      const target = data.budgetPlans.find((b) => b.id === id);
      await deleteEntity('budgetPlans', id);
      await writeAudit('HAPUS_RENCANA_ANGGARAN', 'BudgetPlans', id, target?.namaProgram || id);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Rencana Anggaran Dihapus', message: target?.namaProgram || 'Item dihapus.', variant: 'info' });
      return { ok: true };
    },
    [currentUser, data.budgetPlans, pushToast, refreshData, writeAudit]
  );

  const saveBudgetRealization = useCallback(
    async (realization: Omit<BudgetRealization, 'id' | 'dicatatOleh' | 'createdAt'> & { id?: string }) => {
      if (!currentUser || !canManageFinance(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Admin atau Pengelola Keuangan.' };
      }
      const existing = realization.id ? data.budgetRealizations.find((r) => r.id === realization.id) : undefined;
      const item: BudgetRealization = {
        ...realization,
        id: realization.id ?? uid('bre'),
        dicatatOleh: existing?.dicatatOleh || currentUser.nama,
        createdAt: existing?.createdAt || nowWibIso(),
      };
      await upsertEntity('budgetRealizations', item);
      await writeAudit(
        realization.id ? 'UBAH_REALISASI_ANGGARAN' : 'CATAT_REALISASI_ANGGARAN',
        'BudgetRealizations',
        item.id,
        `TW ${item.triwulan} TA ${item.tahunAnggaran} · Rp ${item.nominal.toLocaleString('id-ID')} (${item.uraian})`
      );
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({
        title: 'Realisasi Belanja Tercatat',
        message: `TW ${item.triwulan} · Rp ${item.nominal.toLocaleString('id-ID')} disimpan.`,
        variant: 'success',
      });
      return { ok: true };
    },
    [currentUser, data.budgetRealizations, pushToast, refreshData, writeAudit]
  );

  const deleteBudgetRealization = useCallback(
    async (id: string) => {
      if (!currentUser || !canManageFinance(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Admin atau Pengelola Keuangan.' };
      }
      const target = data.budgetRealizations.find((r) => r.id === id);
      await deleteEntity('budgetRealizations', id);
      await writeAudit('HAPUS_REALISASI_ANGGARAN', 'BudgetRealizations', id, target?.uraian || id);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Realisasi Belanja Dihapus', message: target?.uraian || 'Data dihapus.', variant: 'info' });
      return { ok: true };
    },
    [currentUser, data.budgetRealizations, pushToast, refreshData, writeAudit]
  );

  // ATK & PERSEDIAAN
  const saveAtkItem = useCallback(
    async (item: Omit<AtkItem, 'id' | 'updatedAt'> & { id?: string }) => {
      if (!currentUser || !canManageAtk(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Admin atau Pengelola Aset (Kewenangan ATK).' };
      }
      const saved: AtkItem = {
        ...item,
        id: item.id ?? uid('atk'),
        updatedAt: nowWibIso(),
      };
      await upsertEntity('atkItems', saved);
      await writeAudit(item.id ? 'UBAH_ATK' : 'TAMBAH_ATK', 'AtkItems', saved.id, `${saved.kode} - ${saved.nama} (Stok: ${saved.stokTersedia} ${saved.satuan})`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Data Barang ATK Tersimpan', message: `${saved.nama} · Stok ${saved.stokTersedia} ${saved.satuan}`, variant: 'success' });
      return { ok: true };
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const deleteAtkItem = useCallback(
    async (id: string) => {
      if (!currentUser || !canManageAtk(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Pengelola ATK.' };
      }
      const target = data.atkItems.find((i) => i.id === id);
      await deleteEntity('atkItems', id);
      await writeAudit('HAPUS_ATK', 'AtkItems', id, target?.nama || id);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Barang ATK Dihapus', message: target?.nama || 'Item ATK dihapus.', variant: 'info' });
      return { ok: true };
    },
    [currentUser, data.atkItems, pushToast, refreshData, writeAudit]
  );

  const submitAtkRequest = useCallback(
    async (payload: { tanggal: string; items: AtkRequestLine[]; keperluan: string }) => {
      if (!currentUser || !canAccessAtkOrResidence(currentUser)) {
        return { ok: false, error: 'Akun ini tidak memiliki akses pengajuan permintaan ATK.' };
      }
      const validItems = payload.items.filter((l) => l.itemId && l.jumlahDiminta > 0);
      if (validItems.length === 0) {
        return { ok: false, error: 'Pilih minimal 1 item ATK dengan jumlah > 0.' };
      }
      const nowIso = nowWibIso();
      const reqItem: AtkRequest = {
        id: uid('atkr'),
        pemohonId: currentUser.id,
        unitId: currentUser.unitId,
        tanggal: payload.tanggal || todayWib(),
        items: validItems,
        keperluan: payload.keperluan.trim() || 'Kebutuhan operasional unit kerja',
        status: 'MENUNGGU',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const notif: AppNotification = {
        id: uid('ntf'),
        targetRole: 'PENGELOLA_ASET',
        judul: 'Permintaan ATK Baru',
        pesan: `${currentUser.nama} mengajukan ${validItems.length} jenis ATK (${reqItem.keperluan}).`,
        tipe: 'ATK_RUMDIN',
        targetTab: 'atk-rumah-dinas',
        targetRecordId: reqItem.id,
        isRead: false,
        createdAt: nowIso,
      };
      await upsertEntity('atkRequests', reqItem);
      await upsertEntity('notifications', notif);
      await writeAudit('AJUKAN_ATK', 'AtkRequests', reqItem.id, `${validItems.length} item ATK diajukan oleh ${currentUser.nama}`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Permintaan ATK Terkirim', message: 'Menunggu persetujuan & penyiapan oleh Pengelola Aset.', variant: 'success' });
      return { ok: true };
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const decideAtkRequest = useCallback(
    async (
      requestId: string,
      decision: Extract<AtkRequestStatus, 'DISETUJUI' | 'SELESAI' | 'DITOLAK'>,
      options?: { catatanApproval?: string; approvedQuantities?: Record<string, number> }
    ) => {
      if (!currentUser || !canManageAtk(currentUser)) {
        return { ok: false, error: 'Khusus Admin atau Pengelola Aset dengan kewenangan ATK.' };
      }
      const target = data.atkRequests.find((r) => r.id === requestId);
      if (!target) return { ok: false, error: 'Permintaan ATK tidak ditemukan.' };

      const nowIso = nowWibIso();
      const updatedItems: AtkRequestLine[] = target.items.map((line) => {
        const overrideQty = options?.approvedQuantities?.[line.itemId];
        const qty =
          overrideQty !== undefined && Number.isFinite(overrideQty) && overrideQty >= 0
            ? overrideQty
            : line.jumlahDisetujui ?? line.jumlahDiminta;
        return { ...line, jumlahDisetujui: qty };
      });

      const updatedReq: AtkRequest = {
        ...target,
        items: updatedItems,
        status: decision,
        catatanApproval: options?.catatanApproval?.trim() || target.catatanApproval,
        approvedBy: target.approvedBy || currentUser.nama,
        diserahkanOleh: decision === 'SELESAI' ? currentUser.nama : target.diserahkanOleh,
        waktuSerah: decision === 'SELESAI' ? nowIso : target.waktuSerah,
        updatedAt: nowIso,
      };

      const itemUpdates: AtkItem[] = [];
      if (decision === 'SELESAI' && target.status !== 'SELESAI') {
        for (const line of updatedItems) {
          const qtyToDeduct = line.jumlahDisetujui ?? line.jumlahDiminta;
          if (qtyToDeduct <= 0) continue;
          const inv = data.atkItems.find((i) => i.id === line.itemId);
          if (inv) {
            itemUpdates.push({
              ...inv,
              stokTersedia: Math.max(0, inv.stokTersedia - qtyToDeduct),
              updatedAt: nowIso,
            });
          }
        }
      }

      if (itemUpdates.length > 0) {
        await upsertManyEntities('atkItems', itemUpdates);
      }
      await upsertEntity('atkRequests', updatedReq);

      const notif: AppNotification = {
        id: uid('ntf'),
        targetUserId: target.pemohonId,
        judul:
          decision === 'SELESAI'
            ? 'ATK Diserahkan / Selesai'
            : decision === 'DISETUJUI'
              ? 'Permintaan ATK Disetujui'
              : 'Permintaan ATK Ditolak',
        pesan:
          decision === 'SELESAI'
            ? `Permintaan ATK (${target.keperluan}) telah diserahkan oleh ${currentUser.nama}.`
            : decision === 'DISETUJUI'
              ? `Permintaan ATK Anda disetujui dan siap diambil di bagian TURT.`
              : `Permintaan ATK Anda ditolak${options?.catatanApproval ? `: ${options.catatanApproval}` : '.'}`,
        tipe: 'ATK_RUMDIN',
        targetTab: 'atk-rumah-dinas',
        targetRecordId: target.id,
        isRead: false,
        createdAt: nowIso,
      };
      await upsertEntity('notifications', notif);
      await writeAudit(`ATK_${decision}`, 'AtkRequests', target.id, `${target.keperluan} -> ${decision}`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({
        title: `Permintaan ATK ${decision}`,
        message: decision === 'SELESAI' ? 'Stok gudang ATK otomatis diperbarui.' : 'Status permintaan ATK diperbarui.',
        variant: decision === 'DITOLAK' ? 'warning' : 'success',
      });
      return { ok: true };
    },
    [currentUser, data.atkItems, data.atkRequests, pushToast, refreshData, writeAudit]
  );

  const cancelAtkRequest = useCallback(
    async (requestId: string) => {
      if (!currentUser) return;
      const target = data.atkRequests.find((r) => r.id === requestId);
      if (!target) return;
      if (target.pemohonId !== currentUser.id && !canManageAtk(currentUser)) return;
      const updated: AtkRequest = { ...target, status: 'DIBATALKAN', updatedAt: nowWibIso() };
      await upsertEntity('atkRequests', updated);
      await writeAudit('BATAL_ATK', 'AtkRequests', target.id, target.keperluan);
      await refreshData();
      pushToast({ title: 'Permintaan ATK Dibatalkan', message: target.keperluan, variant: 'info' });
    },
    [currentUser, data.atkRequests, pushToast, refreshData, writeAudit]
  );

  // RUMAH DINAS
  const saveOfficialResidence = useCallback(
    async (residence: Omit<OfficialResidence, 'id' | 'updatedAt'> & { id?: string }) => {
      if (!currentUser || !canManageResidence(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Admin atau Pengelola Aset (Kewenangan Rumah Dinas).' };
      }
      const saved: OfficialResidence = {
        ...residence,
        id: residence.id ?? uid('rmd'),
        updatedAt: nowWibIso(),
      };
      await upsertEntity('officialResidences', saved);
      await writeAudit(
        residence.id ? 'UBAH_RUMAH_DINAS' : 'TAMBAH_RUMAH_DINAS',
        'OfficialResidences',
        saved.id,
        `${saved.kode} - ${saved.namaUnit} (${saved.status})`
      );
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Data Rumah Dinas Tersimpan', message: `${saved.kode} · ${saved.namaUnit}`, variant: 'success' });
      return { ok: true };
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const deleteOfficialResidence = useCallback(
    async (id: string) => {
      if (!currentUser || !canManageResidence(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Pengelola Rumah Dinas.' };
      }
      const target = data.officialResidences.find((r) => r.id === id);
      await deleteEntity('officialResidences', id);
      await writeAudit('HAPUS_RUMAH_DINAS', 'OfficialResidences', id, target?.namaUnit || id);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Unit Rumah Dinas Dihapus', message: target?.namaUnit || 'Data dihapus.', variant: 'info' });
      return { ok: true };
    },
    [currentUser, data.officialResidences, pushToast, refreshData, writeAudit]
  );

  const submitResidenceRequest = useCallback(
    async (payload: {
      jenis: ResidenceRequestType;
      residenceId?: string;
      tanggalPengajuan: string;
      alasanAtauKeluhan: string;
      estimasiBiaya?: number;
    }) => {
      if (!currentUser || !canAccessAtkOrResidence(currentUser)) {
        return { ok: false, error: 'Akun ini tidak memiliki akses pengajuan Rumah Dinas.' };
      }
      const nowIso = nowWibIso();
      const item: ResidenceRequest = {
        id: uid('rmdr'),
        jenis: payload.jenis,
        residenceId: payload.residenceId || undefined,
        pemohonId: currentUser.id,
        unitId: currentUser.unitId,
        tanggalPengajuan: payload.tanggalPengajuan || todayWib(),
        alasanAtauKeluhan: payload.alasanAtauKeluhan.trim() || '-',
        estimasiBiaya: payload.estimasiBiaya,
        status: 'MENUNGGU',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const unitInfo = item.residenceId
        ? data.officialResidences.find((r) => r.id === item.residenceId)?.namaUnit || ''
        : '';
      const notif: AppNotification = {
        id: uid('ntf'),
        targetRole: 'PENGELOLA_ASET',
        judul: `Permohonan Rumah Dinas (${item.jenis})`,
        pesan: `${currentUser.nama} mengajukan ${item.jenis.toLowerCase()} ${unitInfo ? `untuk ${unitInfo}` : ''}: ${item.alasanAtauKeluhan}`,
        tipe: 'ATK_RUMDIN',
        targetTab: 'atk-rumah-dinas',
        targetRecordId: item.id,
        isRead: false,
        createdAt: nowIso,
      };
      await upsertEntity('residenceRequests', item);
      await upsertEntity('notifications', notif);
      await writeAudit('AJUKAN_RUMAH_DINAS', 'ResidenceRequests', item.id, `${item.jenis}: ${item.alasanAtauKeluhan}`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Permohonan Rumah Dinas Terkirim', message: 'Menunggu tindak lanjut Pengelola Aset.', variant: 'success' });
      return { ok: true };
    },
    [currentUser, data.officialResidences, pushToast, refreshData, writeAudit]
  );

  const decideResidenceRequest = useCallback(
    async (
      requestId: string,
      decision: Extract<ResidenceRequestStatus, 'DISETUJUI' | 'PROSES' | 'SELESAI' | 'DITOLAK'>,
      options?: { residenceId?: string; catatanApproval?: string }
    ) => {
      if (!currentUser || !canManageResidence(currentUser)) {
        return { ok: false, error: 'Khusus Admin atau Pengelola Aset dengan kewenangan Rumah Dinas.' };
      }
      const target = data.residenceRequests.find((r) => r.id === requestId);
      if (!target) return { ok: false, error: 'Permohonan rumah dinas tidak ditemukan.' };

      const nowIso = nowWibIso();
      const targetResId = options?.residenceId || target.residenceId;
      const updatedReq: ResidenceRequest = {
        ...target,
        residenceId: targetResId,
        status: decision,
        catatanApproval: options?.catatanApproval?.trim() || target.catatanApproval,
        approvedBy: currentUser.nama,
        updatedAt: nowIso,
      };

      const residence = targetResId ? data.officialResidences.find((r) => r.id === targetResId) : undefined;
      const applicant = data.users.find((u) => u.id === target.pemohonId);
      let updatedResidence: OfficialResidence | null = null;

      if (residence && decision !== 'DITOLAK') {
        if (target.jenis === 'PENEMPATAN' && (decision === 'DISETUJUI' || decision === 'SELESAI')) {
          updatedResidence = {
            ...residence,
            status: 'DIHUNI',
            penghuniUserId: target.pemohonId,
            penghuniNama: applicant?.nama || residence.penghuniNama || 'Penghuni',
            tanggalMulaiHuni: todayWib(),
            updatedAt: nowIso,
          };
        } else if (target.jenis === 'PERBAIKAN') {
          if (decision === 'PROSES') {
            updatedResidence = { ...residence, status: 'PERBAIKAN', kondisi: 'PERAWATAN', updatedAt: nowIso };
          } else if (decision === 'SELESAI') {
            updatedResidence = {
              ...residence,
              status: residence.penghuniUserId ? 'DIHUNI' : 'TERSEDIA',
              kondisi: 'BAIK',
              updatedAt: nowIso,
            };
          }
        } else if (target.jenis === 'PENGEMBALIAN' && (decision === 'DISETUJUI' || decision === 'SELESAI')) {
          updatedResidence = {
            ...residence,
            status: 'TERSEDIA',
            penghuniUserId: undefined,
            penghuniNama: undefined,
            tanggalMulaiHuni: undefined,
            updatedAt: nowIso,
          };
        }
      }

      if (updatedResidence) {
        await upsertEntity('officialResidences', updatedResidence);
      }
      await upsertEntity('residenceRequests', updatedReq);

      const notif: AppNotification = {
        id: uid('ntf'),
        targetUserId: target.pemohonId,
        judul: `Permohonan Rumah Dinas ${decision}`,
        pesan: `Permohonan ${target.jenis.toLowerCase()} Anda${residence ? ` (${residence.namaUnit})` : ''} berstatus ${decision}.`,
        tipe: 'ATK_RUMDIN',
        targetTab: 'atk-rumah-dinas',
        targetRecordId: target.id,
        isRead: false,
        createdAt: nowIso,
      };
      await upsertEntity('notifications', notif);
      await writeAudit(`RUMDIN_${decision}`, 'ResidenceRequests', target.id, `${target.jenis} -> ${decision}`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({
        title: `Permohonan Rumah Dinas ${decision}`,
        message: updatedResidence ? `Status hunian ${updatedResidence.kode} ikut diperbarui.` : 'Status permohonan diperbarui.',
        variant: decision === 'DITOLAK' ? 'warning' : 'success',
      });
      return { ok: true };
    },
    [currentUser, data.officialResidences, data.residenceRequests, data.users, pushToast, refreshData, writeAudit]
  );

  const cancelResidenceRequest = useCallback(
    async (requestId: string) => {
      if (!currentUser) return;
      const target = data.residenceRequests.find((r) => r.id === requestId);
      if (!target) return;
      if (target.pemohonId !== currentUser.id && !canManageResidence(currentUser)) return;
      const updated: ResidenceRequest = { ...target, status: 'DIBATALKAN', updatedAt: nowWibIso() };
      await upsertEntity('residenceRequests', updated);
      await writeAudit('BATAL_RUMAH_DINAS', 'ResidenceRequests', target.id, target.alasanAtauKeluhan);
      await refreshData();
      pushToast({ title: 'Permohonan Rumah Dinas Dibatalkan', message: target.alasanAtauKeluhan, variant: 'info' });
    },
    [currentUser, data.residenceRequests, pushToast, refreshData, writeAudit]
  );

  // MASTER DATA & ADMIN
  const saveVehicle = useCallback(
    async (vehicle: Omit<Vehicle, 'id'> & { id?: string }) => {
      if (!canManageVehicles(currentUser)) return;
      const item: Vehicle = { ...vehicle, id: vehicle.id ?? uid('veh') };
      await upsertEntity('vehicles', item);
      await writeAudit(vehicle.id ? 'UBAH_KENDARAAN' : 'TAMBAH_KENDARAAN', 'Vehicles', item.id, `${item.nama} (${item.nopol})`);
      const latestSnap = await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Data Kendaraan Tersimpan', message: `${item.nama} (${item.nopol})`, variant: 'success' });
        void syncFleetComplianceNotifications(latestSnap, currentUser, true);
      }
    },
    [currentUser, pushToast, refreshData, syncFleetComplianceNotifications, writeAudit]
  );

  const deleteVehicle = useCallback(
    async (id: string) => {
      if (!canManageVehicles(currentUser)) return;
      await deleteEntity('vehicles', id);
      await writeAudit('HAPUS_KENDARAAN', 'Vehicles', id, 'Menghapus data kendaraan dinas');
      await refreshData();
    },
    [currentUser, refreshData, writeAudit]
  );

  const saveEquipment = useCallback(
    async (eq: Omit<Equipment, 'id'> & { id?: string }) => {
      if (!canManageEquipment(currentUser)) return;
      const item: Equipment = { ...eq, id: eq.id ?? uid('eq') };
      await upsertEntity('equipment', item);
      await writeAudit(eq.id ? 'UBAH_PERALATAN' : 'TAMBAH_PERALATAN', 'Equipment', item.id, `${item.nama} (${item.kode})`);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Peralatan Tersimpan', message: `${item.nama} (${item.kode})`, variant: 'success' });
      }
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const deleteEquipment = useCallback(
    async (id: string) => {
      if (!canManageEquipment(currentUser)) return;
      await deleteEntity('equipment', id);
      await writeAudit('HAPUS_PERALATAN', 'Equipment', id, 'Menghapus data peralatan elektronik');
      await refreshData();
    },
    [currentUser, refreshData, writeAudit]
  );

  const saveDriver = useCallback(
    async (driver: Omit<Driver, 'id'> & { id?: string }) => {
      if (!canManageDrivers(currentUser)) return;
      const item: Driver = { ...driver, id: driver.id ?? uid('drv') };
      await upsertEntity('drivers', item);
      await writeAudit(driver.id ? 'UBAH_DRIVER' : 'TAMBAH_DRIVER', 'Drivers', item.id, `${item.nama} (${item.noHp})`);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Data Pengemudi Tersimpan', message: `${item.nama} berhasil disimpan.`, variant: 'success' });
      }
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const deleteDriver = useCallback(
    async (id: string) => {
      if (!canManageDrivers(currentUser)) return;
      await deleteEntity('drivers', id);
      await writeAudit('HAPUS_DRIVER', 'Drivers', id, 'Menghapus data pengemudi');
      await refreshData();
    },
    [currentUser, refreshData, writeAudit]
  );

  const updateUserAdmin = useCallback(
    async (
      userId: string,
      patch: { role?: UserRole; unitId?: string; kewenanganAset?: AssetAuthority; status?: UserStatus; alasan?: string }
    ) => {
      if (!isAdmin(currentUser)) return;
      const target = data.users.find((u) => u.id === userId);
      if (!target) return;
      const updated: User = {
        ...target,
        role: patch.role ?? target.role,
        unitId: patch.unitId ?? target.unitId,
        kewenanganAset: patch.kewenanganAset ?? target.kewenanganAset,
        status: patch.status ?? target.status,
      };
      await upsertEntity('users', updated);
      await writeAudit(
        'KELOLA_USER',
        'Users',
        userId,
        `${updated.nama}: role=${updated.role}, kewenangan=${updated.kewenanganAset}, status=${updated.status}`,
        patch.alasan || ''
      );
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Akun Pengguna Diperbarui', message: `${updated.nama} (${updated.status})`, variant: 'success' });
      }
    },
    [currentUser, data.users, pushToast, refreshData, writeAudit]
  );

  const adminCreateUser = useCallback(
    async (input: {
      nama: string;
      username: string;
      email: string;
      unitId: string;
      role: UserRole;
      kewenanganAset: AssetAuthority;
      jabatan: string;
      noHp: string;
      status: UserStatus;
      password: string;
      fotoFile?: File | null;
    }) => {
      if (!isAdmin(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Hanya Administrator yang dapat menambah pengguna.' };
      }
      const cleanNama = input.nama.trim();
      const cleanUser = input.username.trim().toLowerCase();
      const cleanEmail = input.email.trim().toLowerCase();
      if (!cleanNama || !cleanUser || !cleanEmail || input.password.length < 6) {
        return { ok: false, error: 'Lengkapi nama, username, email, dan password minimal 6 karakter.' };
      }
      if (data.users.some((u) => u.username.toLowerCase() === cleanUser || u.email.toLowerCase() === cleanEmail)) {
        return { ok: false, error: 'Username atau email sudah digunakan akun lain.' };
      }

      let fotoUrl = '';
      if (input.fotoFile) {
        if (!input.fotoFile.type.startsWith('image/')) {
          return { ok: false, error: 'File foto harus berupa gambar (JPG, PNG, WebP).' };
        }
        if (input.fotoFile.size > 5 * 1024 * 1024) {
          return { ok: false, error: 'Ukuran foto maksimal 5 MB.' };
        }
        const uploaded = await uploadImageToDriveOrDataUrl(input.fotoFile, data.settings, {
          maxDim: 640,
          quality: 0.84,
        });
        fotoUrl = uploaded.url;
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(input.password, salt);
      const newUser: User = {
        id: uid('usr'),
        username: cleanUser,
        nama: cleanNama,
        email: cleanEmail,
        passwordHash,
        salt,
        role: input.role,
        unitId: input.unitId || 'unit-umum',
        kewenanganAset: input.role === 'PENGELOLA_ASET' ? input.kewenanganAset : 'NONE',
        jabatan: input.jabatan.trim() || 'Pegawai',
        noHp: input.noHp.trim(),
        fotoUrl,
        status: input.status || 'AKTIF',
        createdAt: nowWibIso(),
      };

      await upsertEntity('users', newUser);
      await writeAudit('TAMBAH_USER', 'Users', newUser.id, `Menambahkan akun ${newUser.nama} (@${newUser.username}) sebagai ${newUser.role}`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Pengguna Baru Direkam', message: `${newUser.nama} berhasil ditambahkan.`, variant: 'success' });
      return { ok: true };
    },
    [currentUser, data.settings, data.users, pushToast, refreshData, writeAudit]
  );

  const adminUpdateUserProfile = useCallback(
    async (
      userId: string,
      input: {
        nama: string;
        username: string;
        email: string;
        unitId: string;
        role: UserRole;
        kewenanganAset: AssetAuthority;
        jabatan: string;
        noHp: string;
        status: UserStatus;
        newPassword?: string;
        fotoFile?: File | null;
        removePhoto?: boolean;
      }
    ) => {
      if (!currentUser || !isAdmin(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Hanya Administrator yang dapat mengubah data pengguna.' };
      }
      const target = data.users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'Akun pengguna tidak ditemukan.' };
      }

      const cleanNama = input.nama.trim();
      const cleanUser = input.username.trim().toLowerCase();
      const cleanEmail = input.email.trim().toLowerCase();
      if (!cleanNama || !cleanUser || !cleanEmail) {
        return { ok: false, error: 'Nama, username, dan email wajib diisi.' };
      }
      if (
        data.users.some(
          (u) => u.id !== userId && (u.username.toLowerCase() === cleanUser || u.email.toLowerCase() === cleanEmail)
        )
      ) {
        return { ok: false, error: 'Username atau email sudah digunakan akun lain.' };
      }
      if (input.newPassword && input.newPassword.length < 6) {
        return { ok: false, error: 'Password baru minimal 6 karakter.' };
      }

      if (userId === currentUser.id && (input.role !== 'ADMIN' || input.status !== 'AKTIF')) {
        return { ok: false, error: 'Tidak dapat menurunkan role atau menonaktifkan akun Admin yang sedang login.' };
      }

      let fotoUrl = input.removePhoto ? '' : target.fotoUrl;
      if (input.fotoFile) {
        if (!input.fotoFile.type.startsWith('image/')) {
          return { ok: false, error: 'File foto harus berupa gambar (JPG, PNG, WebP).' };
        }
        if (input.fotoFile.size > 5 * 1024 * 1024) {
          return { ok: false, error: 'Ukuran foto maksimal 5 MB.' };
        }
        const uploaded = await uploadImageToDriveOrDataUrl(input.fotoFile, data.settings, {
          maxDim: 640,
          quality: 0.84,
        });
        fotoUrl = uploaded.url;
      }

      let salt = target.salt;
      let passwordHash = target.passwordHash;
      if (input.newPassword && input.newPassword.trim()) {
        salt = generateSalt();
        passwordHash = await hashPassword(input.newPassword, salt);
      }

      const updated: User = {
        ...target,
        nama: cleanNama,
        username: cleanUser,
        email: cleanEmail,
        unitId: input.unitId || target.unitId,
        role: input.role,
        kewenanganAset: input.role === 'PENGELOLA_ASET' ? input.kewenanganAset : 'NONE',
        jabatan: input.jabatan.trim() || 'Pegawai',
        noHp: input.noHp.trim(),
        status: input.status,
        fotoUrl,
        salt,
        passwordHash,
      };

      await upsertEntity('users', updated);
      await writeAudit('UBAH_USER', 'Users', updated.id, `Memperbarui data akun ${updated.nama} (@${updated.username}, role=${updated.role})`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Data Pengguna Diperbarui', message: `${updated.nama} berhasil disimpan.`, variant: 'success' });
      return { ok: true };
    },
    [currentUser, data.settings, data.users, pushToast, refreshData, writeAudit]
  );

  const deleteUserAdmin = useCallback(
    async (userId: string) => {
      if (!currentUser || !isAdmin(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Hanya Administrator yang dapat menghapus pengguna.' };
      }
      if (userId === currentUser.id) {
        return { ok: false, error: 'Tidak dapat menghapus akun Anda sendiri yang sedang login.' };
      }
      const target = data.users.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'Akun pengguna tidak ditemukan.' };
      }
      const remainingActiveAdmins = data.users.filter(
        (u) => u.id !== userId && u.role === 'ADMIN' && u.status === 'AKTIF'
      );
      if (target.role === 'ADMIN' && remainingActiveAdmins.length === 0) {
        return { ok: false, error: 'Minimal harus terdapat satu akun Administrator aktif.' };
      }

      await deleteEntity('users', userId);
      await writeAudit('HAPUS_USER', 'Users', userId, `Menghapus akun ${target.nama} (@${target.username})`);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Pengguna Dihapus', message: `Akun ${target.nama} berhasil dihapus.`, variant: 'info' });
      return { ok: true };
    },
    [currentUser, data.users, pushToast, refreshData, writeAudit]
  );

  const saveUnit = useCallback(
    async (unit: Omit<Unit, 'id'> & { id?: string }) => {
      if (!isAdmin(currentUser)) return;
      const item: Unit = { ...unit, id: unit.id ?? uid('unit') };
      await upsertEntity('units', item);
      await writeAudit(unit.id ? 'UBAH_UNIT' : 'TAMBAH_UNIT', 'Units', item.id, `${item.kode} - ${item.nama}`);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Unit Organisasi Tersimpan', message: item.nama, variant: 'success' });
      }
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const deleteUnit = useCallback(
    async (id: string) => {
      if (!isAdmin(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Administrator.' };
      }
      if (data.units.length <= 1) {
        return { ok: false, error: 'Minimal harus tersisa satu unit organisasi.' };
      }
      const target = data.units.find((u) => u.id === id);
      await deleteEntity('units', id);
      await writeAudit('HAPUS_UNIT', 'Units', id, target ? `${target.kode} - ${target.nama}` : id);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Unit Organisasi Dihapus', message: target?.nama || 'Unit dihapus.', variant: 'info' });
      return { ok: true };
    },
    [currentUser, data.units, pushToast, refreshData, writeAudit]
  );

  const saveCategory = useCallback(
    async (category: Omit<Category, 'id'> & { id?: string }) => {
      if (!isAdmin(currentUser)) return;
      const item: Category = { ...category, id: category.id ?? uid('cat') };
      await upsertEntity('categories', item);
      await writeAudit(category.id ? 'UBAH_KATEGORI' : 'TAMBAH_KATEGORI', 'Categories', item.id, item.nama);
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Kategori Kegiatan Tersimpan', message: item.nama, variant: 'success' });
      }
    },
    [currentUser, pushToast, refreshData, writeAudit]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (!isAdmin(currentUser)) {
        return { ok: false, error: 'Akses ditolak. Khusus Administrator.' };
      }
      if (data.categories.length <= 1) {
        return { ok: false, error: 'Minimal harus tersisa satu kategori kegiatan.' };
      }
      const target = data.categories.find((c) => c.id === id);
      await deleteEntity('categories', id);
      await writeAudit('HAPUS_KATEGORI', 'Categories', id, target?.nama || id);
      await refreshData();
      if (lastMutationErrorRef.current) {
        return { ok: false, error: lastMutationErrorRef.current };
      }
      pushToast({ title: 'Kategori Dihapus', message: target?.nama || 'Kategori kegiatan dihapus.', variant: 'info' });
      return { ok: true };
    },
    [currentUser, data.categories, pushToast, refreshData, writeAudit]
  );

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      if (!isAdmin(currentUser)) return;
      const next: AppSettings = { ...data.settings, ...patch, gasWebAppUrl: '' };
      await saveAppSettings(next);
      await enqueueSettingsSync(next);
      await writeAudit('UBAH_PENGATURAN', 'Settings', 'app_settings', 'Konfigurasi sistem diperbarui ke Google Sheets.');
      await refreshData();
      if (!lastMutationErrorRef.current) {
        pushToast({ title: 'Pengaturan Disimpan', message: 'Konfigurasi NAYAKA diperbarui langsung ke Google Sheets.', variant: 'success' });
      }
    },
    [currentUser, data.settings, pushToast, refreshData, writeAudit]
  );

  const saveServerGasConfig = useCallback(
    async (
      gasWebAppUrl: string,
      adminCredentials?: { adminUsername?: string; adminPassword?: string }
    ) => {
      if (!isAdmin(currentUser)) {
        return { ok: false, error: 'Khusus Administrator yang dapat mengatur koneksi GAS.' };
      }
      if (!gasStatus.backendAvailable && adminCredentials?.adminPassword && currentUser?.salt && currentUser?.passwordHash) {
        const validLocal = await verifyPassword(
          adminCredentials.adminPassword,
          currentUser.salt,
          currentUser.passwordHash
        );
        if (!validLocal) {
          return { ok: false, error: 'Password Administrator tidak sesuai.', requireAdminPassword: true };
        }
      }
      const res = await saveServerGasUrl(gasWebAppUrl, authTokenRef.current, adminCredentials);
      if (res.ok) {
        if (res.token) {
          persistAuthToken(res.token);
          setServerAuthActive(true);
        } else if (!res.staticFallback) {
          setServerAuthActive(true);
        }
        await refreshGasStatus();
        await syncNow('pull', { silent: true, forcePull: true });
        pushToast({
          title: res.staticFallback ? 'Koneksi GAS Langsung Aktif' : 'URL GAS Tersimpan di Server',
          message: res.message || 'Seluruh browser & HP PWA kini otomatis terhubung ke Google Sheets.',
          variant: 'success',
        });
      }
      return res;
    },
    [currentUser, gasStatus.backendAvailable, persistAuthToken, pushToast, refreshGasStatus, syncNow]
  );

  const clearServerGasConfig = useCallback(async () => {
    if (!isAdmin(currentUser)) {
      return { ok: false, error: 'Khusus Administrator.' };
    }
    const res = await clearServerGasUrl(authTokenRef.current);
    if (res.authRequired) {
      persistAuthToken(null);
      setServerAuthActive(false);
      openReauthModal(
        'Verifikasi password Administrator diperlukan untuk memutus koneksi GAS di server.',
        undefined
      );
      return res;
    }
    if (res.ok) {
      await refreshGasStatus();
      pushToast({
        title: 'Koneksi GAS Server Dihapus',
        message: res.message || 'Konfigurasi GAS dihapus dari server.',
        variant: 'info',
      });
    }
    return res;
  }, [currentUser, openReauthModal, persistAuthToken, pushToast, refreshGasStatus]);

  const testServerGasConfig = useCallback(async () => {
    if (!isAdmin(currentUser)) {
      return { ok: false, error: 'Khusus Administrator.' };
    }
    if (gasStatus.backendAvailable && !serverAuthActive && !authTokenRef.current) {
      openReauthModal(
        'Verifikasi password Administrator diperlukan untuk menguji koneksi GAS dari panel ini.',
        'test-gas'
      );
      return {
        ok: false,
        authRequired: true,
        error: 'Verifikasi sesi Administrator diperlukan.',
      };
    }
    const res = await testServerGasConnection(authTokenRef.current);
    if (res.authRequired) {
      persistAuthToken(null);
      setServerAuthActive(false);
      openReauthModal(
        'Sesi login server kedaluwarsa atau belum aktif. Masukkan password Administrator untuk melanjutkan uji koneksi GAS.',
        'test-gas'
      );
      return res;
    }
    if (res.ok) {
      await syncNow('pull', { silent: true, forcePull: true });
      pushToast({
        title: 'Koneksi GAS Terverifikasi',
        message: res.message || 'Data Google Sheets berhasil ditarik.',
        variant: 'success',
      });
    } else {
      pushToast({
        title: 'Uji Koneksi GAS Gagal',
        message: res.error || 'Periksa URL Web App GAS & izin akses Anyone.',
        variant: 'warning',
      });
    }
    return res;
  }, [currentUser, gasStatus.backendAvailable, openReauthModal, persistAuthToken, pushToast, serverAuthActive, syncNow]);

  const completeServerReauth = useCallback(
    async (password: string) => {
      if (!currentUser || isGuest(currentUser)) {
        return { ok: false, error: 'Tidak ada akun aktif untuk diverifikasi.' };
      }
      const res = await performLogin(currentUser.username, password, {
        preserveMenu: true,
        quietToast: true,
        requireServer: true,
      });
      if (!res.ok) {
        return res;
      }
      const pending = pendingReauthActionRef.current;
      pendingReauthActionRef.current = null;
      setReauthModalOpen(false);
      setReauthReason('');

      if (pending === 'sync') {
        void syncNow('pull', { forcePull: true });
      } else if (pending === 'test-gas') {
        void testServerGasConfig();
      } else {
        pushToast({
          title: 'Sesi Server Aktif',
          message: 'Verifikasi berhasil. Silakan ulangi penyimpanan perubahan Anda ke Google Sheets.',
          variant: 'success',
        });
      }
      return { ok: true };
    },
    [currentUser, performLogin, pushToast, syncNow, testServerGasConfig]
  );

  const exportBackupData = useCallback(
    async (
      format: BackupFormat,
      selectedSheets?: string[]
    ): Promise<{
      ok: boolean;
      filename?: string;
      totalSheets?: number;
      totalRows?: number;
      error?: string;
    }> => {
      if (!isAdmin(currentUser)) {
        return { ok: false, error: 'Khusus Administrator yang dapat mengekspor backup data.' };
      }

      let sheetsMap: BackupSheetsMap | null = null;
      let sourceLabel = gasStatus.configured ? 'Google Sheets (GAS)' : 'Server Bersama NAYAKA';

      if (gasStatus.backendAvailable) {
        const srvRes = await fetchAdminBackupSnapshot(authTokenRef.current);
        if (srvRes.authRequired) {
          persistAuthToken(null);
          setServerAuthActive(false);
          openReauthModal(
            srvRes.error || 'Masukkan password Administrator untuk mengekspor cadangan lengkap beserta akun.',
            undefined
          );
          return { ok: false, error: srvRes.error };
        }
        if (srvRes.ok && srvRes.sheets) {
          sheetsMap = srvRes.sheets;
        } else if (!srvRes.staticFallback) {
          return { ok: false, error: srvRes.error || 'Gagal mengambil data backup dari server.' };
        }
      }

      if (!sheetsMap) {
        sheetsMap = snapshotToSheetsMap(dataRef.current);
        sourceLabel = gasStatus.configured ? 'Google Sheets (Statis)' : 'Memori Aplikasi';
      }

      const exportedAt = nowWibIso();
      const metadata = {
        exportedAt,
        exportedBy: currentUser?.nama || currentUser?.username || 'Administrator',
        sourceLabel,
      };

      const result =
        format === 'EXCEL'
          ? exportBackupExcel(sheetsMap, metadata, selectedSheets)
          : format === 'CSV'
          ? exportBackupCsv(sheetsMap, metadata, selectedSheets)
          : exportBackupJson(sheetsMap, metadata, selectedSheets);

      try {
        localStorage.setItem(
          'nayaka_last_backup_info',
          JSON.stringify({
            exportedAt,
            format,
            filename: result.filename,
            totalSheets: result.totalSheets,
            totalRows: result.totalRows,
          })
        );
      } catch {
        // abaikan
      }

      await writeAudit(
        'EKSPOR_BACKUP',
        'Database',
        format,
        `Ekspor ${format}: ${result.totalSheets} tabel, ${result.totalRows} baris (${result.filename}).`
      );
      await refreshData();

      pushToast({
        title: `Backup ${format} Berhasil Diunduh`,
        message: `${result.filename} (${result.totalRows} baris pada ${result.totalSheets} tabel).`,
        variant: 'success',
      });

      return { ok: true, ...result };
    },
    [
      currentUser,
      gasStatus.backendAvailable,
      gasStatus.configured,
      openReauthModal,
      persistAuthToken,
      pushToast,
      refreshData,
      writeAudit,
    ]
  );

  const restoreBackupData = useCallback(
    async (
      sheets: BackupSheetsMap,
      mode: RestoreMode,
      selectedSheets?: string[]
    ): Promise<{
      ok: boolean;
      message?: string;
      error?: string;
      totalRecords?: number;
      restoredSheets?: string[];
    }> => {
      if (!isAdmin(currentUser)) {
        return { ok: false, error: 'Khusus Administrator yang dapat memulihkan backup data.' };
      }

      setIsSyncing(true);
      try {
        const res = await restoreBackupSnapshot({ sheets, mode, selectedSheets }, authTokenRef.current);
        if (res.authRequired) {
          persistAuthToken(null);
          setServerAuthActive(false);
          openReauthModal(
            res.error || 'Masukkan password Administrator untuk memulihkan backup ke server & Google Sheets.',
            undefined
          );
          return { ok: false, error: res.error };
        }
        if (!res.ok) {
          pushToast({
            title: 'Pemulihan Backup Gagal',
            message: res.error || 'Terjadi kesalahan saat memulihkan data backup.',
            variant: 'error',
          });
          return { ok: false, error: res.error };
        }

        const syncedAt = res.lastSyncedAt || nowWibIso();
        if (res.data) {
          const nextSnap = normalizeRemoteSnapshot(res.data, dataRef.current.settings, syncedAt);
          lastPullAtRef.current = Date.now();
          if (res.version) serverVersionRef.current = res.version;
          setGasStatus((prev) => ({
            ...prev,
            version: res.version ?? prev.version,
            lastSyncedAt: syncedAt,
            lastError: null,
            hasSharedData: true,
          }));
          applySnapshotAndSyncUser(nextSnap);
        } else if (res.localOnly) {
          const targetSet = new Set(
            selectedSheets && selectedSheets.length > 0 ? selectedSheets : Object.keys(sheets)
          );
          const currentAsMap = snapshotToSheetsMap(dataRef.current);
          const mergedMap: BackupSheetsMap = { ...currentAsMap };
          for (const sheetName of targetSet) {
            if (!sheets[sheetName]) continue;
            if (mode === 'REPLACE') {
              mergedMap[sheetName] = sheets[sheetName];
            } else {
              const keyField = sheetName === 'Settings' ? 'key' : 'id';
              const byKey = new Map(
                (mergedMap[sheetName] || []).map((r) => [String(r[keyField] ?? ''), r])
              );
              for (const rec of sheets[sheetName]) {
                const k = String(rec[keyField] ?? '');
                if (k) byKey.set(k, { ...(byKey.get(k) || {}), ...rec });
              }
              mergedMap[sheetName] = Array.from(byKey.values());
            }
          }
          const nextSnap = normalizeRemoteSnapshot(mergedMap, dataRef.current.settings, syncedAt);
          applySnapshotAndSyncUser(nextSnap);
        }

        pushToast({
          title: 'Pemulihan Data Berhasil',
          message:
            res.message ||
            `${res.totalRecords ?? 0} baris pada ${res.restoredSheets?.length ?? 0} tabel berhasil dipulihkan.`,
          variant: 'success',
        });

        return {
          ok: true,
          message: res.message,
          totalRecords: res.totalRecords,
          restoredSheets: res.restoredSheets,
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [applySnapshotAndSyncUser, currentUser, openReauthModal, persistAuthToken, pushToast]
  );

  const resetDemoData = useCallback(async () => {
    if (!isAdmin(currentUser)) return;
    if (gasStatus.configured || gasStatus.backendAvailable) {
      await syncNow('pull', { forcePull: true });
      return;
    }
    const fresh = await loadSeedDataset();
    lastPullAtRef.current = 0;
    dataRef.current = fresh;
    setData(fresh);
    const admin = fresh.users.find((u) => u.role === 'ADMIN') ?? fresh.users[0] ?? null;
    setCurrentUser(admin);
    try {
      if (admin) localStorage.setItem(SESSION_KEY, admin.id);
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    pushToast({ title: 'Data Direset', message: 'Seluruh data dikembalikan ke kondisi awal demo.', variant: 'info' });
  }, [currentUser, gasStatus.backendAvailable, gasStatus.configured, pushToast, syncNow]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      const target = data.notifications.find((n) => n.id === id);
      if (!target) return;
      await upsertEntity('notifications', { ...target, isRead: true });
      await refreshData();
    },
    [data.notifications, refreshData]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unread = data.notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    await upsertManyEntities(
      'notifications',
      unread.map((n) => ({ ...n, isRead: true }))
    );
    await refreshData();
  }, [data.notifications, refreshData]);

  const unreadNotificationsCount = useMemo(() => {
    if (!currentUser || isGuest(currentUser)) return 0;
    return data.notifications.filter(
      (n) =>
        !n.isRead &&
        (n.targetUserId === currentUser.id ||
          n.targetRole === currentUser.role ||
          n.targetRole === 'ALL' ||
          currentUser.role === 'ADMIN')
    ).length;
  }, [currentUser, data.notifications]);

  const value: NayakaContextValue = {
    isBooting,
    isDark,
    toggleTheme,
    currentUser,
    activeMenu,
    setActiveMenu: navigateMenu,
    globalSearch,
    setGlobalSearch,
    data,
    toasts,
    dismissToast,
    pushToast,
    isSyncing,
    gasStatus,
    serverAuthActive,
    refreshGasStatus,
    saveServerGasConfig,
    clearServerGasConfig,
    testServerGasConfig,
    syncNow,
    reauthModalOpen,
    reauthReason,
    openReauthModal,
    closeReauthModal,
    completeServerReauth,
    login,
    enterAsGuest,
    logout,
    registerUser,
    requestPasswordReset,
    confirmPasswordReset,
    updateOwnProfilePhoto,
    changeOwnPassword,
    saveAgenda,
    quickFlagAgenda,
    duplicateAgendaNextDay,
    deleteAgenda,
    decideLeaderProposal,
    delegateAgenda,
    saveAgendaMinutes,
    saveActionItem,
    deleteActionItem,
    saveAvailability,
    decideAvailability,
    deleteAvailability,
    submitLoan,
    approveOrRejectLoan,
    cancelLoan,
    recordDriverStartTrip,
    recordDriverCompleteTrip,
    recordEquipmentHandover,
    saveMaintenance,
    saveFuelLog,
    deleteFuelLog,
    saveBudgetPlan,
    deleteBudgetPlan,
    saveBudgetRealization,
    deleteBudgetRealization,
    saveAtkItem,
    deleteAtkItem,
    submitAtkRequest,
    decideAtkRequest,
    cancelAtkRequest,
    saveOfficialResidence,
    deleteOfficialResidence,
    submitResidenceRequest,
    decideResidenceRequest,
    cancelResidenceRequest,
    saveVehicle,
    deleteVehicle,
    saveEquipment,
    deleteEquipment,
    saveDriver,
    deleteDriver,
    updateUserAdmin,
    adminCreateUser,
    adminUpdateUserProfile,
    deleteUserAdmin,
    saveUnit,
    deleteUnit,
    saveCategory,
    deleteCategory,
    updateSettings,
    exportBackupData,
    restoreBackupData,
    resetDemoData,
    markNotificationRead,
    markAllNotificationsRead,
    unreadNotificationsCount,
  };

  return <NayakaContext.Provider value={value}>{children}</NayakaContext.Provider>;
};

export function useNayaka() {
  const ctx = useContext(NayakaContext);
  if (!ctx) throw new Error('useNayaka harus digunakan di dalam NayakaProvider');
  return ctx;
}
