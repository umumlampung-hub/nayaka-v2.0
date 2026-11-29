import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IS_VERCEL = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.VERCEL_URL
);

const DATA_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'nayaka-data')
  : path.resolve(__dirname, '.nayaka-data');
const GAS_CONFIG_PATH = path.resolve(DATA_DIR, 'gas-config.json');
const SHARED_STATE_PATH = path.resolve(DATA_DIR, 'shared-state.json');

const SESSION_COOKIE_NAME = 'nayaka_sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
const GAS_PULL_CACHE_TTL_MS = IS_VERCEL ? 10 * 1000 : 15 * 1000;
const LOGIN_CACHE_FRESH_MS = 60 * 1000;
const GAS_FETCH_TIMEOUT_MS = 15 * 1000;

function createGasAbortSignal(): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(GAS_FETCH_TIMEOUT_MS);
  }
  return undefined;
}

function resolveSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret) return envSecret;

  // Pada serverless (Vercel), beberapa instance harus memvalidasi token yang sama secara konsisten
  const envGas = (process.env.GAS_WEB_APP_URL || '').trim();
  if (envGas) {
    return crypto.createHmac('sha256', envGas).update('nayaka-session-key-v1').digest('hex');
  }

  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();

const ALLOWED_SHEETS = new Set([
  'Users',
  'Units',
  'Categories',
  'Agendas',
  'Vehicles',
  'Equipment',
  'Drivers',
  'Loans',
  'Handovers',
  'Maintenance',
  'FuelLogs',
  'ActionItems',
  'Availabilities',
  'BudgetPlans',
  'BudgetRealizations',
  'AtkItems',
  'AtkRequests',
  'OfficialResidences',
  'ResidenceRequests',
  'Notifications',
  'AuditLog',
  'Settings',
]);

interface GasConfigFile {
  gasWebAppUrl: string;
  updatedAt: string;
  updatedBy: string;
}

interface StoredUserRecord {
  id: string;
  username: string;
  nama: string;
  email: string;
  passwordHash: string;
  salt: string;
  role: string;
  unitId: string;
  kewenanganAset: string;
  jabatan: string;
  noHp: string;
  fotoUrl: string;
  status: string;
  resetCode?: string;
  createdAt: string;
}

interface SharedState {
  version: number;
  updatedAt: string;
  lastGasSyncAt: string | null;
  hasRemoteOrClientData: boolean;
  sheets: Record<string, Array<Record<string, unknown>>>;
}

interface AuthSessionPayload {
  uid: string;
  username: string;
  role: string;
  nama: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthSessionPayload;
  authViaCookie?: boolean;
}

const sseClients = new Set<Response>();
let lastGasPullEpochMs = 0;
let lastGasError: string | null = null;
let gasPullPromise: Promise<{ ok: boolean; error?: string }> | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sha256Password(password: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}::${password}`, 'utf8').digest('hex');
}

function verifyPasswordHash(password: string, salt: string, expectedHash: string): boolean {
  if (!salt || !expectedHash) return false;
  const actual = sha256Password(password, salt);
  const aBuf = Buffer.from(actual, 'utf8');
  const bBuf = Buffer.from(expectedHash, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function buildSeedUsersForServer(): StoredUserRecord[] {
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = sha256Password('Nayaka2027!', salt);
  const nowIso = new Date().toISOString();
  const base = [
    { id: 'usr-admin', username: 'admin', nama: 'Budi Santoso', email: 'admin.lampung@djpb.kemenkeu.go.id', role: 'ADMIN', unitId: 'unit-umum', kewenanganAset: 'NONE', jabatan: 'Kepala Bagian Umum / Administrator', noHp: '6281270001001', status: 'AKTIF' },
    { id: 'usr-sekkanwil', username: 'sekretaris.kanwil', nama: 'Nadia Kusuma', email: 'sekretaris.kanwil@djpb.kemenkeu.go.id', role: 'SEKRETARIS_KANWIL', unitId: 'unit-kanwil', kewenanganAset: 'NONE', jabatan: 'Sekretaris Kepala Kantor Wilayah', noHp: '6281270001002', status: 'AKTIF' },
    { id: 'usr-sekunit-ppa1', username: 'sekretaris.ppa1', nama: 'Rina Marlina', email: 'sekretaris.ppa1@djpb.kemenkeu.go.id', role: 'SEKRETARIS_UNIT', unitId: 'unit-ppa1', kewenanganAset: 'NONE', jabatan: 'Sekretaris Bidang PPA I', noHp: '6281270001003', status: 'AKTIF' },
    { id: 'usr-pengelola-all', username: 'pengelola.aset', nama: 'Dimas Pratama', email: 'turt.lampung@djpb.kemenkeu.go.id', role: 'PENGELOLA_ASET', unitId: 'unit-umum', kewenanganAset: 'SEMUA', jabatan: 'Pengelola Kendaraan, Peralatan, ATK & Rumah Dinas TURT', noHp: '6281270001234', status: 'AKTIF' },
    { id: 'usr-pengelola-mobil', username: 'pengelola.kendaraan', nama: 'Arif Kurniawan', email: 'armada.lampung@djpb.kemenkeu.go.id', role: 'PENGELOLA_ASET', unitId: 'unit-umum', kewenanganAset: 'KENDARAAN', jabatan: 'Petugas Pengelola Kendaraan Dinas', noHp: '6281270001005', status: 'AKTIF' },
    { id: 'usr-pengelola-alat', username: 'pengelola.peralatan', nama: 'Sari Wulandari', email: 'bmn.lampung@djpb.kemenkeu.go.id', role: 'PENGELOLA_ASET', unitId: 'unit-umum', kewenanganAset: 'PERALATAN', jabatan: 'Petugas Pengelola Peralatan Elektronik', noHp: '6281270001006', status: 'AKTIF' },
    { id: 'usr-kakanwil', username: 'kepala.kanwil', nama: 'Drs. Agung Suryadi, M.M.', email: 'kakanwil.lampung@djpb.kemenkeu.go.id', role: 'KEPALA_KANWIL', unitId: 'unit-kanwil', kewenanganAset: 'NONE', jabatan: 'Kepala Kantor Wilayah DJPb Provinsi Lampung', noHp: '6281270001007', status: 'AKTIF' },
    { id: 'usr-kabid-ppa1', username: 'kepala.ppa1', nama: 'Ratna Dewi Lestari, S.E., M.Si.', email: 'kabid.ppa1@djpb.kemenkeu.go.id', role: 'KEPALA_BAGIAN', unitId: 'unit-ppa1', kewenanganAset: 'NONE', jabatan: 'Kepala Bidang PPA I', noHp: '6281270001011', status: 'AKTIF' },
    { id: 'usr-pegawai', username: 'pegawai.skki', nama: 'Wahyu Ramadhan', email: 'wahyu.ramadhan@djpb.kemenkeu.go.id', role: 'PEGAWAI', unitId: 'unit-skki', kewenanganAset: 'NONE', jabatan: 'Pelaksana Bidang SKKI', noHp: '6281270001008', status: 'AKTIF' },
    { id: 'usr-driver1', username: 'driver.slamet', nama: 'Slamet Riyadi', email: 'slamet.driver@djpb.kemenkeu.go.id', role: 'PENGEMUDI', unitId: 'unit-umum', kewenanganAset: 'NONE', jabatan: 'Pengemudi Kendaraan Dinas', noHp: '6281270001009', status: 'AKTIF' },
    { id: 'usr-pengelola-dl', username: 'pengelola.dinasluar', nama: 'Hendra Wijaya', email: 'kepegawaian.lampung@djpb.kemenkeu.go.id', role: 'PENGELOLA_DINAS_LUAR', unitId: 'unit-umum', kewenanganAset: 'NONE', jabatan: 'Pengelola Dinas Luar & Cuti', noHp: '6281270001012', status: 'AKTIF' },
    { id: 'usr-pengelola-keuangan', username: 'pengelola.keuangan', nama: 'Dewi Anggraini', email: 'keuangan.lampung@djpb.kemenkeu.go.id', role: 'PENGELOLA_KEUANGAN', unitId: 'unit-umum', kewenanganAset: 'NONE', jabatan: 'Pengelola Keuangan / PPK & Bendahara', noHp: '6281270001013', status: 'AKTIF' },
    { id: 'usr-pending', username: 'reza.papk', nama: 'Reza Pahlevi', email: 'reza.pahlevi@djpb.kemenkeu.go.id', role: 'PEGAWAI', unitId: 'unit-papk', kewenanganAset: 'NONE', jabatan: 'Analis Pelaporan PAPK', noHp: '6281270001010', status: 'PENDING' },
  ];
  return base.map((u) => ({
    ...u,
    passwordHash,
    salt,
    fotoUrl: '',
    createdAt: nowIso,
  }));
}

function createEmptySheets(): Record<string, Array<Record<string, unknown>>> {
  const sheets: Record<string, Array<Record<string, unknown>>> = {};
  for (const name of ALLOWED_SHEETS) {
    sheets[name] = [];
  }
  return sheets;
}

function loadSharedState(): SharedState {
  try {
    ensureDataDir();
    if (fs.existsSync(SHARED_STATE_PATH)) {
      const raw = fs.readFileSync(SHARED_STATE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<SharedState>;
      const sheets = createEmptySheets();
      if (parsed.sheets && typeof parsed.sheets === 'object') {
        for (const name of ALLOWED_SHEETS) {
          const rows = parsed.sheets[name];
          if (Array.isArray(rows)) {
            sheets[name] = rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object');
          }
        }
      }
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        lastGasSyncAt: typeof parsed.lastGasSyncAt === 'string' ? parsed.lastGasSyncAt : null,
        hasRemoteOrClientData: Boolean(parsed.hasRemoteOrClientData),
        sheets,
      };
    }
  } catch {
    // fallback ke state baru
  }
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    lastGasSyncAt: null,
    hasRemoteOrClientData: false,
    sheets: createEmptySheets(),
  };
}

const sharedState: SharedState = loadSharedState();
if (sharedState.hasRemoteOrClientData && sharedState.lastGasSyncAt) {
  const parsedSyncMs = Date.parse(sharedState.lastGasSyncAt);
  if (!Number.isNaN(parsedSyncMs) && parsedSyncMs <= Date.now()) {
    lastGasPullEpochMs = parsedSyncMs;
  }
}
const serverSeedUsers = buildSeedUsersForServer();

function persistSharedState(): void {
  try {
    ensureDataDir();
    const tmp = `${SHARED_STATE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(sharedState), 'utf8');
    fs.renameSync(tmp, SHARED_STATE_PATH);
  } catch {
    // abaikan error disk sementara; state tetap aktif di memori
  }
}

export function validateGasWebAppUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'script.google.com' && host !== 'script.googleusercontent.com') {
      return null;
    }
    if (!parsed.pathname.includes('/macros/') || !parsed.pathname.includes('/s/')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function readServerGasConfigFile(): GasConfigFile | null {
  try {
    if (!fs.existsSync(GAS_CONFIG_PATH)) return null;
    const raw = fs.readFileSync(GAS_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<GasConfigFile>;
    const valid = validateGasWebAppUrl(parsed.gasWebAppUrl);
    if (!valid) return null;
    return {
      gasWebAppUrl: valid,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : 'admin',
    };
  } catch {
    return null;
  }
}

export function resolveEffectiveGasConfig(): {
  url: string | null;
  source: 'env' | 'server' | 'none';
  lockedByEnv: boolean;
} {
  const envUrl = validateGasWebAppUrl(process.env.GAS_WEB_APP_URL);
  if (envUrl) {
    return { url: envUrl, source: 'env', lockedByEnv: true };
  }
  const fileConfig = readServerGasConfigFile();
  if (fileConfig) {
    return { url: fileConfig.gasWebAppUrl, source: 'server', lockedByEnv: false };
  }
  return { url: null, source: 'none', lockedByEnv: false };
}

function maskGasUrl(url: string | null): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const tail = segments[segments.length - 1] || 'exec';
    const deployId = segments.length >= 3 ? segments[2] : '';
    const hint = deployId.length > 6 ? `••••${deployId.slice(-4)}` : '••••';
    return `${parsed.origin}/macros/s/${hint}/${tail}`;
  } catch {
    return 'https://script.google.com/macros/s/••••/exec';
  }
}

function signSessionToken(payload: AuthSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string | undefined | null): AuthSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const aBuf = Buffer.from(sig, 'utf8');
  const bBuf = Buffer.from(expectedSig, 'utf8');
  if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthSessionPayload;
    if (!parsed || !parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const chunk of header.split(';')) {
    const idx = chunk.indexOf('=');
    if (idx <= 0) continue;
    const key = chunk.slice(0, idx).trim();
    const val = chunk.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = req.get('x-forwarded-proto');
  if (xfProto && xfProto.toLowerCase().includes('https')) return true;
  return req.secure;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    'SameSite=None',
    'Partitioned',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'SameSite=None',
    'Partitioned',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function attachAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified) {
      req.authUser = verified;
      req.authViaCookie = false;
      next();
      return;
    }
  }
  const cookies = parseCookies(req);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const verified = verifySessionToken(cookieToken);
    if (verified) {
      req.authUser = verified;
      req.authViaCookie = true;
    }
  }
  next();
}

function verifyCsrfIfCookieAuth(req: AuthenticatedRequest): boolean {
  if (!req.authViaCookie) return true;
  if (req.get('x-requested-with') === 'NAYAKA') return true;
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role === 'TAMU') {
    res.status(401).json({ ok: false, error: 'Autentikasi diperlukan. Silakan login terlebih dahulu.' });
    return;
  }
  if (!verifyCsrfIfCookieAuth(req)) {
    res.status(403).json({ ok: false, error: 'Validasi asal permintaan (CSRF) gagal.' });
    return;
  }
  next();
}

function mapRowToStoredUser(row: Record<string, unknown>, seedMatch?: StoredUserRecord): StoredUserRecord {
  const rowHash = row.passwordHash !== undefined && row.passwordHash !== null ? String(row.passwordHash) : '';
  const rowSalt = row.salt !== undefined && row.salt !== null ? String(row.salt) : '';
  return {
    id: String(row.id),
    username: String(row.username ?? seedMatch?.username ?? ''),
    nama: String(row.nama ?? seedMatch?.nama ?? 'Pengguna'),
    email: String(row.email ?? seedMatch?.email ?? ''),
    passwordHash: rowHash || seedMatch?.passwordHash || '',
    salt: rowSalt || seedMatch?.salt || '',
    role: String(row.role ?? seedMatch?.role ?? 'PEGAWAI'),
    unitId: String(row.unitId ?? seedMatch?.unitId ?? 'unit-umum'),
    kewenanganAset: String(row.kewenanganAset ?? seedMatch?.kewenanganAset ?? 'NONE'),
    jabatan: String(row.jabatan ?? seedMatch?.jabatan ?? 'Pegawai'),
    noHp: String(row.noHp ?? seedMatch?.noHp ?? ''),
    fotoUrl: String(row.fotoUrl ?? seedMatch?.fotoUrl ?? ''),
    status: String(row.status ?? seedMatch?.status ?? 'AKTIF'),
    resetCode: row.resetCode !== undefined && row.resetCode !== null ? String(row.resetCode) : seedMatch?.resetCode,
    createdAt: String(row.createdAt ?? seedMatch?.createdAt ?? new Date().toISOString()),
  };
}

function getEffectiveServerUsers(): StoredUserRecord[] {
  const stored = sharedState.sheets.Users as unknown as Array<Record<string, unknown>>;
  if (!stored || stored.length === 0) {
    return [...serverSeedUsers];
  }

  const seedById = new Map(serverSeedUsers.map((u) => [u.id, u]));
  const result: StoredUserRecord[] = [];
  for (const row of stored) {
    if (!row || !row.id) continue;
    const id = String(row.id);
    result.push(mapRowToStoredUser(row, seedById.get(id)));
  }

  if (result.length === 0) {
    return [...serverSeedUsers];
  }

  // Jaring pengaman: pastikan selalu ada minimal 1 akun Administrator aktif jika sheet belum punya admin
  const hasActiveAdmin = result.some((u) => u.role === 'ADMIN' && u.status === 'AKTIF');
  if (!hasActiveAdmin) {
    const defaultAdmin = serverSeedUsers.find((u) => u.role === 'ADMIN');
    if (defaultAdmin && !result.some((u) => u.id === defaultAdmin.id || u.username === defaultAdmin.username)) {
      result.unshift(defaultAdmin);
    }
  }
  return result;
}

function sanitizeUserForClient(user: Record<string, unknown>): Record<string, unknown> {
  return {
    ...user,
    passwordHash: '',
    salt: '',
    resetCode: '',
  };
}

function sanitizeSettingsRows(rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  return rows.filter((r) => String(r.key || '') !== 'gasWebAppUrl');
}

function sanitizeSheetsForClient(
  sheets: Record<string, Array<Record<string, unknown>>>
): Record<string, Array<Record<string, unknown>>> {
  const out: Record<string, Array<Record<string, unknown>>> = {};
  for (const name of ALLOWED_SHEETS) {
    const rows = sheets[name] || [];
    if (name === 'Users') {
      const effectiveUsers = rows.length > 0 ? rows : (getEffectiveServerUsers() as unknown as Array<Record<string, unknown>>);
      out[name] = effectiveUsers.map(sanitizeUserForClient);
    } else if (name === 'Settings') {
      out[name] = sanitizeSettingsRows(rows);
    } else {
      out[name] = rows;
    }
  }
  return out;
}

function broadcastSseUpdate(reason: string): void {
  if (IS_VERCEL || sseClients.size === 0) return;
  const payload = JSON.stringify({
    type: 'sync-update',
    reason,
    version: sharedState.version,
    updatedAt: sharedState.updatedAt,
    gasConfigured: Boolean(resolveEffectiveGasConfig().url),
    lastGasSyncAt: sharedState.lastGasSyncAt,
  });
  for (const client of sseClients) {
    try {
      client.write(`event: sync\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

function upsertRecordInSharedState(sheet: string, rawRecord: Record<string, unknown>): Record<string, unknown> {
  if (!ALLOWED_SHEETS.has(sheet)) {
    throw new Error(`Sheet tidak dikenal: ${sheet}`);
  }
  const rows = sharedState.sheets[sheet] || [];
  const keyField = sheet === 'Settings' ? 'key' : 'id';
  const keyVal = String(rawRecord[keyField] ?? '');
  if (!keyVal) return rawRecord;

  if (sheet === 'Settings' && keyVal === 'gasWebAppUrl') {
    return rawRecord;
  }

  const recordToStore = { ...rawRecord };
  if (sheet === 'Users') {
    const existing = rows.find((r) => String(r.id) === keyVal) as Record<string, unknown> | undefined;
    const seedMatch = serverSeedUsers.find((u) => u.id === keyVal);
    if (!recordToStore.passwordHash) {
      recordToStore.passwordHash = existing?.passwordHash || seedMatch?.passwordHash || '';
    }
    if (!recordToStore.salt) {
      recordToStore.salt = existing?.salt || seedMatch?.salt || '';
    }
    if (recordToStore.resetCode === undefined && existing?.resetCode !== undefined) {
      recordToStore.resetCode = existing.resetCode;
    }
  }

  const idx = rows.findIndex((r) => String(r[keyField]) === keyVal);
  if (idx >= 0) {
    rows[idx] = recordToStore;
  } else {
    rows.push(recordToStore);
  }
  sharedState.sheets[sheet] = rows;
  sharedState.hasRemoteOrClientData = true;
  return recordToStore;
}

function deleteRecordInSharedState(sheet: string, idVal: string): void {
  if (!ALLOWED_SHEETS.has(sheet)) return;
  const keyField = sheet === 'Settings' ? 'key' : 'id';
  sharedState.sheets[sheet] = (sharedState.sheets[sheet] || []).filter(
    (r) => String(r[keyField]) !== String(idVal)
  );
}

async function safeReadJson<T>(resp: globalThis.Response): Promise<{ ok: boolean; data: T | null; error?: string }> {
  const raw = await resp.text();
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return {
      ok: false,
      data: null,
      error: `Google Apps Script mengembalikan halaman non-JSON (HTTP ${resp.status}). Pastikan Web App GAS di-deploy ulang dengan akses "Siapa saja / Anyone".`,
    };
  }
  try {
    return { ok: true, data: JSON.parse(trimmed) as T };
  } catch {
    return {
      ok: false,
      data: null,
      error: `Respons GAS bukan JSON yang valid (HTTP ${resp.status}).`,
    };
  }
}

export async function pullFromGasToServerCache(force = false): Promise<{ ok: boolean; error?: string }> {
  const cfg = resolveEffectiveGasConfig();
  if (!cfg.url) {
    return { ok: false, error: 'URL GAS belum dikonfigurasi di server.' };
  }

  const gasUrl = cfg.url;

  const ageMs = Date.now() - lastGasPullEpochMs;
  if (!force && lastGasPullEpochMs > 0 && ageMs < GAS_PULL_CACHE_TTL_MS && sharedState.hasRemoteOrClientData) {
    return { ok: true };
  }

  if (gasPullPromise) {
    return gasPullPromise;
  }

  gasPullPromise = (async () => {
    try {
      const target = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}action=getAll`;
      const resp = await fetch(target, {
        method: 'GET',
        redirect: 'follow',
        signal: createGasAbortSignal(),
      });
      if (!resp.ok) {
        const msg = `GAS merespons HTTP ${resp.status}`;
        lastGasError = msg;
        return { ok: false, error: msg };
      }
      const parsed = await safeReadJson<{
        ok?: boolean;
        error?: string;
        data?: Record<string, unknown[]>;
      }>(resp);
      if (!parsed.ok || !parsed.data) {
        const msg = parsed.error || 'Respons Google Sheets tidak valid.';
        lastGasError = msg;
        return { ok: false, error: msg };
      }
      const json = parsed.data;
      if (!json.ok || !json.data || typeof json.data !== 'object') {
        const msg = json?.error || 'Respons Google Sheets tidak valid.';
        lastGasError = msg;
        return { ok: false, error: msg };
      }

      const nextSheets = createEmptySheets();
      for (const name of ALLOWED_SHEETS) {
        const incomingRows = json.data[name];
        if (Array.isArray(incomingRows) && incomingRows.length > 0) {
          const cleanRows = incomingRows.filter(
            (r): r is Record<string, unknown> => !!r && typeof r === 'object'
          );
          nextSheets[name] = name === 'Settings' ? sanitizeSettingsRows(cleanRows) : cleanRows;
        }
      }

      const prevJson = JSON.stringify(sharedState.sheets);
      const nextJson = JSON.stringify(nextSheets);
      const changed = prevJson !== nextJson;

      sharedState.sheets = nextSheets;
      sharedState.hasRemoteOrClientData = true;
      sharedState.lastGasSyncAt = new Date().toISOString();
      if (changed) {
        sharedState.version += 1;
        sharedState.updatedAt = new Date().toISOString();
      }
      lastGasPullEpochMs = Date.now();
      lastGasError = null;
      persistSharedState();

      if (changed) {
        broadcastSseUpdate('gas-pull');
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Koneksi GAS gagal.';
      lastGasError = msg;
      return { ok: false, error: msg };
    } finally {
      gasPullPromise = null;
    }
  })();

  return gasPullPromise;
}

async function forwardBatchToGas(
  operations: Array<{ type: 'upsert' | 'delete'; sheet: string; record?: Record<string, unknown>; id?: string }>
): Promise<{ ok: boolean; processed?: number; error?: string }> {
  const cfg = resolveEffectiveGasConfig();
  if (!cfg.url) {
    return { ok: true, processed: operations.length };
  }

  const resp = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    signal: createGasAbortSignal(),
    body: JSON.stringify({ action: 'syncBatch', operations }),
  });

  if (!resp.ok) {
    return { ok: false, error: `GAS merespons HTTP ${resp.status}` };
  }
  const parsed = await safeReadJson<{ ok?: boolean; processed?: number; error?: string }>(resp);
  if (!parsed.ok || !parsed.data) {
    const errMsg = parsed.error || 'Respons GAS bukan JSON yang valid.';
    lastGasError = errMsg;
    return { ok: false, error: errMsg };
  }
  const json = parsed.data;
  if (json && json.ok) {
    sharedState.lastGasSyncAt = new Date().toISOString();
    lastGasPullEpochMs = Date.now();
    lastGasError = null;
    return { ok: true, processed: json.processed ?? operations.length };
  }
  const errMsg = json?.error || 'Gagal memproses sinkronisasi di GAS.';
  lastGasError = errMsg;
  return { ok: false, error: errMsg };
}

async function forwardReplaceAllToGas(
  sheets: Record<string, Array<Record<string, unknown>>>,
  previousSheets: Record<string, Array<Record<string, unknown>>>
): Promise<{ ok: boolean; error?: string }> {
  const cfg = resolveEffectiveGasConfig();
  if (!cfg.url) {
    return { ok: true };
  }

  const resp = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    signal: createGasAbortSignal(),
    body: JSON.stringify({ action: 'replaceAll', sheets }),
  });

  if (!resp.ok) {
    return { ok: false, error: `GAS merespons HTTP ${resp.status}` };
  }
  const parsed = await safeReadJson<{ ok?: boolean; error?: string }>(resp);
  if (!parsed.ok || !parsed.data) {
    const errMsg = parsed.error || 'Respons GAS bukan JSON yang valid.';
    lastGasError = errMsg;
    return { ok: false, error: errMsg };
  }

  if (parsed.data.ok) {
    sharedState.lastGasSyncAt = new Date().toISOString();
    lastGasPullEpochMs = Date.now();
    lastGasError = null;
    return { ok: true };
  }

  // Kompatibilitas mundur jika deployment GAS masih versi lama yang belum punya action 'replaceAll'
  if (String(parsed.data.error || '').toLowerCase().includes('aksi tidak dikenali')) {
    const ops: Array<{ type: 'upsert' | 'delete'; sheet: string; record?: Record<string, unknown>; id?: string }> = [];
    for (const [sheetName, nextRows] of Object.entries(sheets)) {
      const keyField = sheetName === 'Settings' ? 'key' : 'id';
      const nextKeys = new Set(nextRows.map((r) => String(r[keyField] ?? '')).filter(Boolean));
      const oldRows = previousSheets[sheetName] || [];
      for (const oldRow of oldRows) {
        const oldKey = String(oldRow[keyField] ?? '');
        if (oldKey && !nextKeys.has(oldKey)) {
          ops.push({ type: 'delete', sheet: sheetName, id: oldKey });
        }
      }
      for (const rec of nextRows) {
        ops.push({ type: 'upsert', sheet: sheetName, record: rec });
      }
    }
    const chunkSize = 80;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const batchRes = await forwardBatchToGas(ops.slice(i, i + chunkSize));
      if (!batchRes.ok) {
        return { ok: false, error: batchRes.error };
      }
    }
    return { ok: true };
  }

  const errMsg = parsed.data.error || 'Gagal memulihkan snapshot ke GAS.';
  lastGasError = errMsg;
  return { ok: false, error: errMsg };
}

export function createNayakaApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(attachAuth);

  // --- COMBINED BOOTSTRAP ROUTE (1 request untuk StartScreen & App boot) ---
  app.get('/api/bootstrap', async (req: AuthenticatedRequest, res: Response) => {
    const force = req.query.force === '1' || req.query.force === 'true';
    const cfg = resolveEffectiveGasConfig();

    let pullError: string | undefined;
    if (cfg.url) {
      if (force || !sharedState.hasRemoteOrClientData) {
        const pullRes = await pullFromGasToServerCache(force);
        if (!pullRes.ok) {
          pullError = pullRes.error;
        }
      }
    }

    let authResult: {
      authenticated: boolean;
      token?: string;
      user?: Record<string, unknown>;
    } = { authenticated: false };

    if (req.authUser) {
      let users = getEffectiveServerUsers();
      let matched = users.find((u) => u.id === req.authUser?.uid && u.status === 'AKTIF');
      if (!matched && cfg.url && sharedState.hasRemoteOrClientData) {
        await pullFromGasToServerCache(true);
        users = getEffectiveServerUsers();
        matched = users.find((u) => u.id === req.authUser?.uid && u.status === 'AKTIF');
      }
      if (!matched) {
        clearSessionCookie(req, res);
      } else {
        const freshToken = signSessionToken({
          uid: matched.id,
          username: matched.username,
          role: matched.role,
          nama: matched.nama,
          exp: Date.now() + SESSION_TTL_MS,
        });
        authResult = {
          authenticated: true,
          token: freshToken,
          user: sanitizeUserForClient(matched as unknown as Record<string, unknown>),
        };
      }
    }

    const cacheAgeMs = lastGasPullEpochMs > 0 ? Date.now() - lastGasPullEpochMs : Infinity;
    const stale = Boolean(cfg.url) && sharedState.hasRemoteOrClientData && cacheAgeMs >= 5000;
    const hasData = sharedState.hasRemoteOrClientData || Boolean(cfg.url);

    if (stale && !IS_VERCEL) {
      void pullFromGasToServerCache(true);
    }

    res.json({
      ok: true,
      stale,
      status: {
        configured: Boolean(cfg.url),
        source: cfg.source,
        lockedByEnv: cfg.lockedByEnv,
        maskedUrl: maskGasUrl(cfg.url),
        lastSyncedAt: sharedState.lastGasSyncAt,
        lastError: lastGasError,
        version: sharedState.version,
        updatedAt: sharedState.updatedAt,
        hasSharedData: hasData,
      },
      auth: authResult,
      snapshot: {
        ok: !pullError || sharedState.hasRemoteOrClientData,
        error: pullError,
        version: sharedState.version,
        updatedAt: sharedState.updatedAt,
        gasConfigured: Boolean(cfg.url),
        lastGasSyncAt: sharedState.lastGasSyncAt,
        hasData,
        data: hasData ? sanitizeSheetsForClient(sharedState.sheets) : null,
      },
    });
  });

  // --- AUTH ROUTES ---
  app.get('/api/auth/me', async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser) {
      res.json({ ok: true, authenticated: false });
      return;
    }
    const cfg = resolveEffectiveGasConfig();
    const cacheAgeMs = lastGasPullEpochMs > 0 ? Date.now() - lastGasPullEpochMs : Infinity;
    let users = getEffectiveServerUsers();
    let matched =
      sharedState.hasRemoteOrClientData && cacheAgeMs < GAS_PULL_CACHE_TTL_MS
        ? users.find((u) => u.id === req.authUser?.uid && u.status === 'AKTIF')
        : undefined;

    if (!matched && cfg.url) {
      await pullFromGasToServerCache(true);
      users = getEffectiveServerUsers();
      matched = users.find((u) => u.id === req.authUser?.uid && u.status === 'AKTIF');
    } else if (!matched) {
      matched = users.find((u) => u.id === req.authUser?.uid && u.status === 'AKTIF');
    }

    if (!matched) {
      clearSessionCookie(req, res);
      res.json({ ok: true, authenticated: false });
      return;
    }
    const freshToken = signSessionToken({
      uid: matched.id,
      username: matched.username,
      role: matched.role,
      nama: matched.nama,
      exp: Date.now() + SESSION_TTL_MS,
    });
    res.json({
      ok: true,
      authenticated: true,
      token: freshToken,
      user: sanitizeUserForClient(matched as unknown as Record<string, unknown>),
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const usernameOrEmail = String(req.body?.usernameOrEmail ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!usernameOrEmail || !password) {
      res.status(400).json({ ok: false, error: 'Username/email dan password wajib diisi.' });
      return;
    }

    const cfg = resolveEffectiveGasConfig();
    const cacheAgeMs = lastGasPullEpochMs > 0 ? Date.now() - lastGasPullEpochMs : Infinity;
    const canUseWarmCache =
      sharedState.hasRemoteOrClientData && cacheAgeMs < LOGIN_CACHE_FRESH_MS;

    let users = getEffectiveServerUsers();
    let user = canUseWarmCache
      ? users.find(
          (u) => u.username.toLowerCase() === usernameOrEmail || u.email.toLowerCase() === usernameOrEmail
        )
      : undefined;

    const fastHitValid =
      Boolean(user) &&
      user?.status === 'AKTIF' &&
      verifyPasswordHash(password, user.salt, user.passwordHash);

    if (!fastHitValid && cfg.url) {
      await pullFromGasToServerCache(true);
      users = getEffectiveServerUsers();
      user = users.find(
        (u) => u.username.toLowerCase() === usernameOrEmail || u.email.toLowerCase() === usernameOrEmail
      );
    } else if (!user) {
      user = users.find(
        (u) => u.username.toLowerCase() === usernameOrEmail || u.email.toLowerCase() === usernameOrEmail
      );
    }

    if (!user) {
      res.status(401).json({ ok: false, error: 'Akun tidak ditemukan.' });
      return;
    }
    if (user.status === 'PENDING') {
      res.status(403).json({ ok: false, error: 'Akun Anda masih menunggu persetujuan Administrator.' });
      return;
    }
    if (user.status === 'NONAKTIF') {
      res.status(403).json({ ok: false, error: 'Akun Anda dinonaktifkan. Hubungi Administrator.' });
      return;
    }
    if (!verifyPasswordHash(password, user.salt, user.passwordHash)) {
      res.status(401).json({ ok: false, error: 'Password tidak sesuai.' });
      return;
    }

    const payload: AuthSessionPayload = {
      uid: user.id,
      username: user.username,
      role: user.role,
      nama: user.nama,
      exp: Date.now() + SESSION_TTL_MS,
    };
    const token = signSessionToken(payload);
    setSessionCookie(req, res, token);
    res.json({
      ok: true,
      token,
      user: sanitizeUserForClient(user as unknown as Record<string, unknown>),
    });
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    if (!currentPassword || newPassword.length < 6) {
      res.status(400).json({ ok: false, error: 'Password saat ini wajib diisi dan password baru minimal 6 karakter.' });
      return;
    }

    if (resolveEffectiveGasConfig().url) {
      await pullFromGasToServerCache(false);
    }

    const users = getEffectiveServerUsers();
    const target = users.find((u) => u.id === req.authUser?.uid && u.status === 'AKTIF');
    if (!target) {
      res.status(404).json({ ok: false, error: 'Akun aktif tidak ditemukan.' });
      return;
    }
    if (!verifyPasswordHash(currentPassword, target.salt, target.passwordHash)) {
      res.status(400).json({ ok: false, error: 'Password saat ini tidak sesuai.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = sha256Password(newPassword, salt);
    const updated = { ...target, salt, passwordHash } as unknown as Record<string, unknown>;

    const cfg = resolveEffectiveGasConfig();
    if (cfg.url) {
      const gasRes = await forwardBatchToGas([{ type: 'upsert', sheet: 'Users', record: updated }]);
      if (!gasRes.ok) {
        res.status(502).json({ ok: false, error: gasRes.error || 'Gagal memperbarui password ke Google Sheets.' });
        return;
      }
    }

    upsertRecordInSharedState('Users', updated);
    sharedState.version += 1;
    sharedState.updatedAt = new Date().toISOString();
    persistSharedState();
    broadcastSseUpdate('password-changed');

    res.json({
      ok: true,
      user: sanitizeUserForClient(updated),
      data: sanitizeSheetsForClient(sharedState.sheets),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // --- GAS VAULT & SYNC ROUTES ---
  app.get('/api/gas/status', async (_req: Request, res: Response) => {
    const cfg = resolveEffectiveGasConfig();
    if (cfg.url && !sharedState.hasRemoteOrClientData) {
      await pullFromGasToServerCache(false);
    }
    res.json({
      ok: true,
      configured: Boolean(cfg.url),
      source: cfg.source,
      lockedByEnv: cfg.lockedByEnv,
      maskedUrl: maskGasUrl(cfg.url),
      lastSyncedAt: sharedState.lastGasSyncAt,
      lastError: lastGasError,
      version: sharedState.version,
      updatedAt: sharedState.updatedAt,
      hasSharedData: sharedState.hasRemoteOrClientData || Boolean(cfg.url),
    });
  });

  app.post('/api/gas/config', async (req: AuthenticatedRequest, res: Response) => {
    if (resolveEffectiveGasConfig().url && !sharedState.hasRemoteOrClientData) {
      await pullFromGasToServerCache(false);
    }

    let isVerifiedAdmin = req.authUser?.role === 'ADMIN';
    if (isVerifiedAdmin && req.authViaCookie && !verifyCsrfIfCookieAuth(req)) {
      res.status(403).json({ ok: false, error: 'Validasi asal permintaan (CSRF) gagal.' });
      return;
    }

    let adminUsername = req.authUser?.username || 'admin';
    let issuedToken: string | undefined;
    if (!isVerifiedAdmin) {
      const adminPassword = String(req.body?.adminPassword ?? '');
      const adminIdentifier = String(req.body?.adminUsername ?? 'admin').trim().toLowerCase();
      if (!adminPassword) {
        res.status(401).json({
          ok: false,
          requireAdminPassword: true,
          error: 'Masukkan password Administrator untuk menyimpan URL GAS ke server.',
        });
        return;
      }
      const users = getEffectiveServerUsers();
      const adminAcc = users.find(
        (u) =>
          u.role === 'ADMIN' &&
          u.status === 'AKTIF' &&
          (u.username.toLowerCase() === adminIdentifier || u.email.toLowerCase() === adminIdentifier)
      );
      if (!adminAcc || !verifyPasswordHash(adminPassword, adminAcc.salt, adminAcc.passwordHash)) {
        res.status(401).json({
          ok: false,
          requireAdminPassword: true,
          error: 'Password Administrator tidak sesuai.',
        });
        return;
      }
      isVerifiedAdmin = true;
      adminUsername = adminAcc.username;
      const payload: AuthSessionPayload = {
        uid: adminAcc.id,
        username: adminAcc.username,
        role: adminAcc.role,
        nama: adminAcc.nama,
        exp: Date.now() + SESSION_TTL_MS,
      };
      issuedToken = signSessionToken(payload);
      setSessionCookie(req, res, issuedToken);
    }

    const currentCfg = resolveEffectiveGasConfig();
    if (currentCfg.lockedByEnv) {
      res.status(409).json({
        ok: false,
        error: 'URL GAS dikunci oleh environment variable server (GAS_WEB_APP_URL). Ubah melalui pengaturan Environment/Secrets hosting.',
      });
      return;
    }

    const validUrl = validateGasWebAppUrl(req.body?.gasWebAppUrl);
    if (!validUrl) {
      res.status(400).json({
        ok: false,
        error: 'URL GAS tidak valid. Harus HTTPS berdomain script.google.com/macros/s/.../exec',
      });
      return;
    }

    ensureDataDir();
    const configPayload: GasConfigFile = {
      gasWebAppUrl: validUrl,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUsername,
    };
    const tmp = `${GAS_CONFIG_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(configPayload, null, 2), 'utf8');
    fs.renameSync(tmp, GAS_CONFIG_PATH);

    lastGasPullEpochMs = 0;
    const pullResult = await pullFromGasToServerCache(true);
    sharedState.version += 1;
    sharedState.updatedAt = new Date().toISOString();
    persistSharedState();
    broadcastSseUpdate('gas-config-updated');

    res.json({
      ok: true,
      token: issuedToken,
      pullOk: pullResult.ok,
      message: pullResult.ok
        ? 'URL GAS tersimpan aman di server dan seluruh data berhasil disinkronkan. Browser & HP PWA kini otomatis terhubung.'
        : `URL GAS tersimpan di server, namun tarik data awal terkendala: ${pullResult.error}`,
      status: {
        configured: true,
        source: 'server',
        lockedByEnv: false,
        maskedUrl: maskGasUrl(validUrl),
        lastSyncedAt: sharedState.lastGasSyncAt,
        lastError: lastGasError,
        version: sharedState.version,
        updatedAt: sharedState.updatedAt,
      },
    });
  });

  app.delete('/api/gas/config', async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser || req.authUser.role !== 'ADMIN') {
      res.status(401).json({ ok: false, error: 'Khusus Administrator yang terautentikasi.' });
      return;
    }
    if (!verifyCsrfIfCookieAuth(req)) {
      res.status(403).json({ ok: false, error: 'Validasi CSRF gagal.' });
      return;
    }
    const currentCfg = resolveEffectiveGasConfig();
    if (currentCfg.lockedByEnv) {
      res.status(409).json({
        ok: false,
        error: 'URL GAS diatur melalui environment variable (GAS_WEB_APP_URL) dan tidak dapat dihapus dari UI.',
      });
      return;
    }
    try {
      if (fs.existsSync(GAS_CONFIG_PATH)) {
        fs.unlinkSync(GAS_CONFIG_PATH);
      }
      lastGasPullEpochMs = 0;
      lastGasError = null;
      sharedState.version += 1;
      sharedState.updatedAt = new Date().toISOString();
      persistSharedState();
      broadcastSseUpdate('gas-config-cleared');
      res.json({ ok: true, message: 'URL GAS di server berhasil dihapus.' });
    } catch {
      res.status(500).json({ ok: false, error: 'Gagal menghapus berkas konfigurasi GAS server.' });
    }
  });

  app.post('/api/gas/test', async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser || req.authUser.role !== 'ADMIN') {
      res.status(401).json({ ok: false, error: 'Khusus Administrator yang terautentikasi.' });
      return;
    }
    if (!verifyCsrfIfCookieAuth(req)) {
      res.status(403).json({ ok: false, error: 'Validasi CSRF gagal.' });
      return;
    }
    const cfg = resolveEffectiveGasConfig();
    if (!cfg.url) {
      res.status(400).json({ ok: false, error: 'URL GAS belum dikonfigurasi di server.' });
      return;
    }
    const result = await pullFromGasToServerCache(true);
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error || 'Uji koneksi GAS gagal.' });
      return;
    }
    res.json({
      ok: true,
      message: 'Koneksi ke Google Apps Script & Google Sheets berhasil terverifikasi.',
      lastSyncedAt: sharedState.lastGasSyncAt,
      version: sharedState.version,
    });
  });

  // --- ADMIN BACKUP & RESTORE ROUTES ---
  app.get('/api/admin/backup', async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser || req.authUser.role !== 'ADMIN') {
      res.status(401).json({ ok: false, error: 'Khusus Administrator yang terautentikasi.' });
      return;
    }
    if (!verifyCsrfIfCookieAuth(req)) {
      res.status(403).json({ ok: false, error: 'Validasi CSRF gagal.' });
      return;
    }
    const cfg = resolveEffectiveGasConfig();
    if (cfg.url) {
      await pullFromGasToServerCache(true);
    }

    const fullSheets: Record<string, Array<Record<string, unknown>>> = {};
    for (const name of ALLOWED_SHEETS) {
      if (name === 'Users') {
        const rows = sharedState.sheets.Users || [];
        fullSheets.Users =
          rows.length > 0 ? rows : (getEffectiveServerUsers() as unknown as Array<Record<string, unknown>>);
      } else if (name === 'Settings') {
        fullSheets.Settings = sanitizeSettingsRows(sharedState.sheets.Settings || []);
      } else {
        fullSheets[name] = sharedState.sheets[name] || [];
      }
    }

    res.json({
      ok: true,
      exportedAt: new Date().toISOString(),
      exportedBy: req.authUser.nama || req.authUser.username,
      version: sharedState.version,
      lastSyncedAt: sharedState.lastGasSyncAt,
      sheets: fullSheets,
    });
  });

  app.post('/api/admin/restore', async (req: AuthenticatedRequest, res: Response) => {
    if (!req.authUser || req.authUser.role !== 'ADMIN') {
      res.status(401).json({ ok: false, error: 'Khusus Administrator yang terautentikasi.' });
      return;
    }
    if (!verifyCsrfIfCookieAuth(req)) {
      res.status(403).json({ ok: false, error: 'Validasi CSRF gagal.' });
      return;
    }

    const mode: 'MERGE' | 'REPLACE' = req.body?.mode === 'REPLACE' ? 'REPLACE' : 'MERGE';
    const rawSheets = req.body?.sheets;
    if (!rawSheets || typeof rawSheets !== 'object') {
      res.status(400).json({ ok: false, error: 'Payload data backup tidak valid.' });
      return;
    }

    const requestedSelection = Array.isArray(req.body?.selectedSheets)
      ? new Set((req.body.selectedSheets as unknown[]).map((s) => String(s)))
      : null;

    const cfg = resolveEffectiveGasConfig();
    if (cfg.url) {
      await pullFromGasToServerCache(true);
    }

    const prevSheetsBackup = JSON.parse(JSON.stringify(sharedState.sheets)) as Record<
      string,
      Array<Record<string, unknown>>
    >;
    const prevHasData = sharedState.hasRemoteOrClientData;

    const existingUsers = getEffectiveServerUsers();
    const existingUsersById = new Map(existingUsers.map((u) => [u.id, u]));
    const seedUsersById = new Map(serverSeedUsers.map((u) => [u.id, u]));
    const fallbackAdmin = existingUsers.find((u) => u.role === 'ADMIN' && u.status === 'AKTIF') || serverSeedUsers[0];

    const normalizedIncoming: Record<string, Array<Record<string, unknown>>> = {};
    const restoredSheets: string[] = [];
    let totalRecords = 0;

    for (const sheetName of ALLOWED_SHEETS) {
      if (requestedSelection && !requestedSelection.has(sheetName)) continue;
      const incomingRows = (rawSheets as Record<string, unknown>)[sheetName];
      if (!Array.isArray(incomingRows)) continue;

      const keyField = sheetName === 'Settings' ? 'key' : 'id';
      const cleanedRows: Array<Record<string, unknown>> = [];

      for (const item of incomingRows) {
        if (!item || typeof item !== 'object') continue;
        const rec = { ...(item as Record<string, unknown>) };
        const keyVal = String(rec[keyField] ?? '').trim();
        if (!keyVal) continue;
        if (sheetName === 'Settings' && keyVal === 'gasWebAppUrl') continue;

        if (sheetName === 'Users') {
          const existing = existingUsersById.get(keyVal) || seedUsersById.get(keyVal);
          if (!rec.passwordHash || !rec.salt) {
            if (existing?.passwordHash && existing?.salt) {
              rec.passwordHash = existing.passwordHash;
              rec.salt = existing.salt;
            } else {
              const salt = crypto.randomBytes(16).toString('hex');
              rec.salt = salt;
              rec.passwordHash = sha256Password('Nayaka2027!', salt);
            }
          }
        }
        cleanedRows.push(rec);
      }

      if (sheetName === 'Users' && mode === 'REPLACE') {
        const hasActiveAdmin = cleanedRows.some((u) => u.role === 'ADMIN' && u.status === 'AKTIF');
        if (!hasActiveAdmin && fallbackAdmin) {
          cleanedRows.unshift(fallbackAdmin as unknown as Record<string, unknown>);
        }
      }

      normalizedIncoming[sheetName] = cleanedRows;
      restoredSheets.push(sheetName);
      totalRecords += cleanedRows.length;
    }

    if (restoredSheets.length === 0) {
      res.status(400).json({ ok: false, error: 'Tidak ada tabel NAYAKA yang valid untuk dipulihkan.' });
      return;
    }

    const auditEntry: Record<string, unknown> = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      userId: req.authUser.uid,
      userNama: req.authUser.nama || req.authUser.username,
      role: req.authUser.role,
      aksi: 'RESTORE_BACKUP',
      entitas: 'Database',
      recordId: mode,
      detailPerubahan: `Pemulihan backup (${mode}): ${restoredSheets.length} tabel, ${totalRecords} baris (${restoredSheets.join(', ')}).`,
    };

    try {
      if (mode === 'REPLACE') {
        for (const sheetName of restoredSheets) {
          sharedState.sheets[sheetName] = normalizedIncoming[sheetName];
        }
        upsertRecordInSharedState('AuditLog', auditEntry);
        sharedState.hasRemoteOrClientData = true;

        if (cfg.url) {
          const gasPayload: Record<string, Array<Record<string, unknown>>> = { ...normalizedIncoming };
          if (!gasPayload.AuditLog) {
            gasPayload.AuditLog = sharedState.sheets.AuditLog || [];
          }
          const gasRes = await forwardReplaceAllToGas(gasPayload, prevSheetsBackup);
          if (!gasRes.ok) {
            sharedState.sheets = prevSheetsBackup;
            sharedState.hasRemoteOrClientData = prevHasData;
            res.status(502).json({
              ok: false,
              error: gasRes.error || 'Gagal menyinkronkan pemulihan data ke Google Sheets.',
            });
            return;
          }
        }
      } else {
        const ops: Array<{ type: 'upsert'; sheet: string; record: Record<string, unknown> }> = [];
        for (const sheetName of restoredSheets) {
          for (const rec of normalizedIncoming[sheetName]) {
            const stored = upsertRecordInSharedState(sheetName, rec);
            ops.push({ type: 'upsert', sheet: sheetName, record: stored });
          }
        }
        const storedAudit = upsertRecordInSharedState('AuditLog', auditEntry);
        ops.push({ type: 'upsert', sheet: 'AuditLog', record: storedAudit });

        if (cfg.url && ops.length > 0) {
          const chunkSize = 80;
          for (let i = 0; i < ops.length; i += chunkSize) {
            const gasRes = await forwardBatchToGas(ops.slice(i, i + chunkSize));
            if (!gasRes.ok) {
              sharedState.sheets = prevSheetsBackup;
              sharedState.hasRemoteOrClientData = prevHasData;
              res.status(502).json({
                ok: false,
                error: gasRes.error || 'Gagal menyinkronkan pemulihan data ke Google Sheets.',
              });
              return;
            }
          }
        }
      }
    } catch (err) {
      sharedState.sheets = prevSheetsBackup;
      sharedState.hasRemoteOrClientData = prevHasData;
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Terjadi kegagalan saat memulihkan backup.',
      });
      return;
    }

    sharedState.version += 1;
    sharedState.updatedAt = new Date().toISOString();
    persistSharedState();
    broadcastSseUpdate('backup-restored');

    res.json({
      ok: true,
      mode,
      restoredSheets,
      totalRecords,
      version: sharedState.version,
      lastSyncedAt: sharedState.lastGasSyncAt,
      data: sanitizeSheetsForClient(sharedState.sheets),
      message: `Pemulihan (${mode === 'REPLACE' ? 'Pulihkan Penuh' : 'Gabung & Perbarui'}) berhasil: ${totalRecords} baris pada ${restoredSheets.length} tabel.`,
    });
  });

  app.post('/api/gas/upload', async (req: Request, res: Response) => {
    const filename = String(req.body?.filename ?? 'nayaka.jpg').slice(0, 120);
    const mimeType = String(req.body?.mimeType ?? 'image/jpeg');
    const base64Data = String(req.body?.base64Data ?? '');

    if (!mimeType.startsWith('image/') || !base64Data || base64Data.length > 8 * 1024 * 1024) {
      res.status(400).json({ ok: false, error: 'File gambar tidak valid atau melebihi batas ukuran.' });
      return;
    }

    const cfg = resolveEffectiveGasConfig();
    if (!cfg.url) {
      res.json({ ok: false, storedInDrive: false, message: 'GAS belum terkonfigurasi.' });
      return;
    }

    try {
      const resp = await fetch(cfg.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'uploadDriveFile',
          filename,
          mimeType,
          base64Data,
        }),
      });
      const parsed = await safeReadJson<{ ok?: boolean; url?: string }>(resp);
      const json = parsed.data;
      if (json && json.ok && json.url) {
        res.json({ ok: true, url: String(json.url), storedInDrive: true });
        return;
      }
      res.json({ ok: false, storedInDrive: false });
    } catch {
      res.json({ ok: false, storedInDrive: false });
    }
  });

  // --- SYNC HUB ROUTES ---
  app.get('/api/sync/version', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      version: sharedState.version,
      updatedAt: sharedState.updatedAt,
      gasConfigured: Boolean(resolveEffectiveGasConfig().url),
      lastGasSyncAt: sharedState.lastGasSyncAt,
      hasData: sharedState.hasRemoteOrClientData,
    });
  });

  app.get('/api/sync/snapshot', async (req: Request, res: Response) => {
    const force = req.query.force === '1' || req.query.force === 'true';
    const cfg = resolveEffectiveGasConfig();
    if (cfg.url) {
      const pullRes = await pullFromGasToServerCache(force);
      if (!pullRes.ok && !sharedState.hasRemoteOrClientData) {
        res.status(502).json({
          ok: false,
          gasConfigured: true,
          error: pullRes.error || 'Gagal menarik data langsung dari Google Apps Script.',
        });
        return;
      }
    }

    res.json({
      ok: true,
      version: sharedState.version,
      updatedAt: sharedState.updatedAt,
      gasConfigured: Boolean(cfg.url),
      lastGasSyncAt: sharedState.lastGasSyncAt,
      hasData: sharedState.hasRemoteOrClientData || Boolean(cfg.url),
      data:
        sharedState.hasRemoteOrClientData || Boolean(cfg.url)
          ? sanitizeSheetsForClient(sharedState.sheets)
          : null,
    });
  });

  app.post('/api/sync/bootstrap', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (sharedState.hasRemoteOrClientData || resolveEffectiveGasConfig().url) {
      res.json({ ok: true, skipped: true, version: sharedState.version });
      return;
    }
    const sheets = req.body?.sheets;
    if (!sheets || typeof sheets !== 'object') {
      res.status(400).json({ ok: false, error: 'Payload bootstrap tidak valid.' });
      return;
    }
    for (const [sheetName, rows] of Object.entries(sheets as Record<string, unknown>)) {
      if (!ALLOWED_SHEETS.has(sheetName) || !Array.isArray(rows)) continue;
      for (const row of rows) {
        if (row && typeof row === 'object') {
          upsertRecordInSharedState(sheetName, row as Record<string, unknown>);
        }
      }
    }
    sharedState.hasRemoteOrClientData = true;
    sharedState.version += 1;
    sharedState.updatedAt = new Date().toISOString();
    persistSharedState();
    broadcastSseUpdate('bootstrap');
    res.json({ ok: true, version: sharedState.version });
  });

  app.post('/api/sync/push', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const cfg = resolveEffectiveGasConfig();
    const rawOps = req.body?.operations;
    if (!Array.isArray(rawOps) || rawOps.length === 0) {
      res.json({
        ok: true,
        processed: 0,
        version: sharedState.version,
        gasSynced: Boolean(cfg.url),
        lastSyncedAt: sharedState.lastGasSyncAt,
        message: 'Semua data sudah tersinkronisasi.',
      });
      return;
    }

    const touchesUsers = rawOps.some(
      (item) => item && typeof item === 'object' && String((item as Record<string, unknown>).sheet ?? '') === 'Users'
    );
    if (cfg.url && (IS_VERCEL || !sharedState.hasRemoteOrClientData || touchesUsers)) {
      await pullFromGasToServerCache(true);
    }

    // Snapshot sementara agar bila penerusan ke GAS gagal, sharedState tidak tercemar data belum tersimpan
    const prevSheetsBackup = JSON.stringify(sharedState.sheets);
    const prevHasData = sharedState.hasRemoteOrClientData;

    const sanitizedOps: Array<{
      type: 'upsert' | 'delete';
      sheet: string;
      record?: Record<string, unknown>;
      id?: string;
    }> = [];

    for (const item of rawOps) {
      if (!item || typeof item !== 'object') continue;
      const sheet = String((item as Record<string, unknown>).sheet ?? '');
      if (!ALLOWED_SHEETS.has(sheet)) continue;

      const opType = (item as Record<string, unknown>).type;
      if (opType === 'upsert') {
        const rec = (item as Record<string, unknown>).record;
        if (!rec || typeof rec !== 'object') continue;
        const recObj = rec as Record<string, unknown>;
        if (sheet === 'Settings' && String(recObj.key ?? '') === 'gasWebAppUrl') continue;
        const storedRecord = upsertRecordInSharedState(sheet, recObj);
        sanitizedOps.push({ type: 'upsert', sheet, record: storedRecord });
      } else if (opType === 'delete') {
        const id = String((item as Record<string, unknown>).id ?? '');
        if (!id) continue;
        deleteRecordInSharedState(sheet, id);
        sanitizedOps.push({ type: 'delete', sheet, id });
      }
    }

    if (sanitizedOps.length === 0) {
      res.json({
        ok: true,
        processed: 0,
        version: sharedState.version,
        gasSynced: Boolean(cfg.url),
        lastSyncedAt: sharedState.lastGasSyncAt,
      });
      return;
    }

    if (cfg.url) {
      try {
        const gasRes = await forwardBatchToGas(sanitizedOps);
        if (!gasRes.ok) {
          sharedState.sheets = JSON.parse(prevSheetsBackup) as Record<string, Array<Record<string, unknown>>>;
          sharedState.hasRemoteOrClientData = prevHasData;
          res.status(502).json({
            ok: false,
            error: gasRes.error || 'Gagal menyimpan perubahan ke Google Sheets.',
            version: sharedState.version,
          });
          return;
        }
      } catch (err) {
        sharedState.sheets = JSON.parse(prevSheetsBackup) as Record<string, Array<Record<string, unknown>>>;
        sharedState.hasRemoteOrClientData = prevHasData;
        const msg = err instanceof Error ? err.message : 'Koneksi GAS gagal.';
        lastGasError = msg;
        res.status(502).json({ ok: false, error: `Koneksi GAS gagal: ${msg}`, version: sharedState.version });
        return;
      }
    }

    sharedState.version += 1;
    sharedState.updatedAt = new Date().toISOString();
    persistSharedState();
    broadcastSseUpdate('client-push');

    res.json({
      ok: true,
      processed: sanitizedOps.length,
      version: sharedState.version,
      gasSynced: Boolean(cfg.url),
      lastSyncedAt: sharedState.lastGasSyncAt,
      data: sanitizeSheetsForClient(sharedState.sheets),
      message: cfg.url
        ? `${sanitizedOps.length} perubahan berhasil disimpan langsung ke Google Sheets.`
        : `${sanitizedOps.length} perubahan berhasil disimpan ke server bersama.`,
    });
  });

  // Endpoint publik khusus registrasi & reset password agar tetap tersinkron ke server & GAS
  app.post('/api/public/user-onboarding', async (req: Request, res: Response) => {
    if (resolveEffectiveGasConfig().url) {
      await pullFromGasToServerCache(true);
    }

    const action = String(req.body?.action ?? '');
    if (action === 'register') {
      const rec = req.body?.record;
      if (!rec || typeof rec !== 'object') {
        res.status(400).json({ ok: false, error: 'Data pendaftaran tidak valid.' });
        return;
      }
      const userRec = { ...(rec as Record<string, unknown>), role: 'PEGAWAI', status: 'PENDING', kewenanganAset: 'NONE' };
      const stored = upsertRecordInSharedState('Users', userRec);
      sharedState.version += 1;
      sharedState.updatedAt = new Date().toISOString();
      persistSharedState();

      const ops: Array<{ type: 'upsert'; sheet: string; record: Record<string, unknown> }> = [
        { type: 'upsert', sheet: 'Users', record: stored },
      ];
      if (req.body?.notification && typeof req.body.notification === 'object') {
        const storedNotif = upsertRecordInSharedState('Notifications', req.body.notification as Record<string, unknown>);
        ops.push({ type: 'upsert', sheet: 'Notifications', record: storedNotif });
      }
      if (resolveEffectiveGasConfig().url) {
        try {
          await forwardBatchToGas(ops);
        } catch {
          // Data tetap aman di sharedState server
        }
      }
      persistSharedState();
      broadcastSseUpdate('user-register');
      res.json({ ok: true, version: sharedState.version });
      return;
    }

    if (action === 'reset-request') {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const users = getEffectiveServerUsers();
      const target = users.find((u) => u.email.toLowerCase() === email);
      if (!target) {
        res.status(404).json({ ok: false, error: 'Email tidak ditemukan dalam database pengguna.' });
        return;
      }
      const code = String(100000 + (crypto.randomBytes(4).readUInt32BE(0) % 900000));
      const updated = { ...target, resetCode: code };
      const stored = upsertRecordInSharedState('Users', updated as unknown as Record<string, unknown>);
      sharedState.version += 1;
      sharedState.updatedAt = new Date().toISOString();
      if (resolveEffectiveGasConfig().url) {
        try {
          await forwardBatchToGas([{ type: 'upsert', sheet: 'Users', record: stored }]);
        } catch {
          // ignore
        }
      }
      persistSharedState();
      res.json({ ok: true, code });
      return;
    }

    if (action === 'reset-confirm') {
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const code = String(req.body?.code ?? '').trim();
      const newPassword = String(req.body?.newPassword ?? '');
      if (newPassword.length < 6) {
        res.status(400).json({ ok: false, error: 'Password baru minimal 6 karakter.' });
        return;
      }
      const users = getEffectiveServerUsers();
      const target = users.find((u) => u.email.toLowerCase() === email);
      if (!target || !target.resetCode || target.resetCode !== code) {
        res.status(400).json({ ok: false, error: 'Kode rahasia tidak cocok atau kedaluwarsa.' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = sha256Password(newPassword, salt);
      const updated = { ...target, salt, passwordHash, resetCode: '' };
      const stored = upsertRecordInSharedState('Users', updated as unknown as Record<string, unknown>);
      sharedState.version += 1;
      sharedState.updatedAt = new Date().toISOString();
      if (resolveEffectiveGasConfig().url) {
        try {
          await forwardBatchToGas([{ type: 'upsert', sheet: 'Users', record: stored }]);
        } catch {
          // ignore
        }
      }
      persistSharedState();
      broadcastSseUpdate('password-reset');
      res.json({ ok: true });
      return;
    }

    res.status(400).json({ ok: false, error: 'Aksi tidak dikenali.' });
  });

  // Server-Sent Events (SSE) untuk sinkronisasi realtime antar-browser & HP PWA
  app.get('/api/sync/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const initialPayload = JSON.stringify({
      type: 'connected',
      sseUnsupported: IS_VERCEL,
      version: sharedState.version,
      updatedAt: sharedState.updatedAt,
      gasConfigured: Boolean(resolveEffectiveGasConfig().url),
      lastGasSyncAt: sharedState.lastGasSyncAt,
    });
    if (IS_VERCEL) {
      res.write(`retry: 30000\nevent: sync\ndata: ${initialPayload}\n\n`);
      res.end();
      return;
    }

    res.write(`event: sync\ndata: ${initialPayload}\n\n`);

    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  return app;
}
