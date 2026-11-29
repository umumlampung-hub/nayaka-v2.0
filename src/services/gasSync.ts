import { AppSettings } from '../types/nayaka';
import { compressImageToDataUrl, normalizeImageUrl } from '../utils/imageUtils';
import {
  clearStaticGasUrl,
  loadStaticGasUrl,
  saveStaticGasUrl,
  SnapshotOperation,
} from './db';

export interface GasSyncResult {
  ok: boolean;
  message: string;
  pushedCount?: number;
  version?: number;
  gasConfigured?: boolean;
  lastSyncedAt?: string | null;
  authRequired?: boolean;
  staticFallback?: boolean;
  data?: Partial<Record<string, unknown[]>> | null;
}

export interface ServerGasStatus {
  backendAvailable: boolean;
  configured: boolean;
  source: 'env' | 'server' | 'static' | 'none';
  lockedByEnv: boolean;
  maskedUrl: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  version: number;
  updatedAt: string;
  hasSharedData: boolean;
}

export async function safeParseJsonResponse<T = Record<string, unknown>>(
  resp: Response
): Promise<{ isJson: boolean; data: T | null; rawText: string }> {
  let rawText = '';
  try {
    rawText = await resp.text();
  } catch {
    return { isJson: false, data: null, rawText: '' };
  }
  const trimmed = rawText.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return { isJson: false, data: null, rawText };
  }
  try {
    return { isJson: true, data: JSON.parse(trimmed) as T, rawText };
  } catch {
    return { isJson: false, data: null, rawText };
  }
}

export function validateClientGasUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const allowedHosts = new Set(['script.google.com', 'script.googleusercontent.com']);
    if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) {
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

function maskGasUrlClient(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    const parts = parsed.pathname.split('/').filter(Boolean);
    const execId = parts[2] || '';
    const suffix = execId.length > 8 ? `••••${execId.slice(-6)}` : '••••';
    return `${parsed.origin}/macros/s/${suffix}/exec`;
  } catch {
    return 'https://script.google.com/macros/s/••••/exec';
  }
}

function buildAuthHeaders(authToken: string | null, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'NAYAKA',
    ...(extra || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  return headers;
}

async function pullDirectFromGasUrl(
  gasUrl: string
): Promise<{ ok: boolean; error?: string; lastSyncedAt?: string; data?: Partial<Record<string, unknown[]>> }> {
  try {
    const target = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}action=getAll`;
    const resp = await fetch(target, { method: 'GET', redirect: 'follow' });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      error?: string;
      data?: Partial<Record<string, unknown[]>>;
    }>(resp);
    if (!resp.ok || !parsed.isJson || !parsed.data?.ok || !parsed.data.data) {
      return {
        ok: false,
        error:
          parsed.data?.error ||
          (!parsed.isJson
            ? `Google Apps Script mengembalikan halaman non-JSON (HTTP ${resp.status}). Pastikan Web App di-deploy dengan akses "Siapa saja / Anyone".`
            : `GAS merespons HTTP ${resp.status}`),
      };
    }
    return {
      ok: true,
      lastSyncedAt: new Date().toISOString(),
      data: parsed.data.data,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.',
    };
  }
}

async function pushDirectToGasUrl(
  gasUrl: string,
  operations: SnapshotOperation[]
): Promise<GasSyncResult> {
  const filteredOps = operations.filter(
    (op) => !(op.sheet === 'Settings' && String(op.record?.key ?? '') === 'gasWebAppUrl')
  );
  if (filteredOps.length === 0) {
    return { ok: true, message: 'Semua data sudah tersinkronisasi.', pushedCount: 0, staticFallback: true };
  }

  try {
    const resp = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({ action: 'syncBatch', operations: filteredOps }),
    });
    const parsed = await safeParseJsonResponse<{ ok?: boolean; processed?: number; error?: string }>(resp);
    if (!resp.ok || !parsed.isJson || !parsed.data?.ok) {
      return {
        ok: false,
        staticFallback: true,
        message:
          parsed.data?.error ||
          (!parsed.isJson
            ? `Google Apps Script mengembalikan respons non-JSON (HTTP ${resp.status}). Pastikan akses Web App "Anyone / Siapa saja".`
            : `GAS merespons HTTP ${resp.status}`),
      };
    }
    return {
      ok: true,
      staticFallback: true,
      pushedCount: parsed.data.processed ?? filteredOps.length,
      gasConfigured: true,
      lastSyncedAt: new Date().toISOString(),
      message: `${parsed.data.processed ?? filteredOps.length} perubahan berhasil disimpan ke Google Sheets.`,
    };
  } catch (err) {
    return {
      ok: false,
      staticFallback: true,
      message: `Gagal menghubungi Google Apps Script: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}

export interface ServerBootstrapResult {
  backendAvailable: boolean;
  stale: boolean;
  status: ServerGasStatus;
  auth: {
    authenticated: boolean;
    token?: string;
    user?: Record<string, unknown>;
  };
  snapshot: GasSyncResult;
}

export async function fetchServerBootstrap(authToken: string | null): Promise<ServerBootstrapResult | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const resp = await fetch('/api/bootstrap', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(authToken),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      stale?: boolean;
      status?: {
        configured?: boolean;
        source?: 'env' | 'server' | 'none';
        lockedByEnv?: boolean;
        maskedUrl?: string;
        lastSyncedAt?: string | null;
        lastError?: string | null;
        version?: number;
        updatedAt?: string;
        hasSharedData?: boolean;
      };
      auth?: {
        authenticated?: boolean;
        token?: string;
        user?: Record<string, unknown>;
      };
      snapshot?: {
        ok?: boolean;
        error?: string;
        version?: number;
        updatedAt?: string;
        gasConfigured?: boolean;
        lastGasSyncAt?: string | null;
        hasData?: boolean;
        data?: Partial<Record<string, unknown[]>> | null;
      };
    }>(resp);

    if (!resp.ok || !parsed.isJson || !parsed.data?.ok) {
      const staticUrl = loadStaticGasUrl();
      return {
        backendAvailable: false,
        stale: false,
        status: {
          backendAvailable: false,
          configured: Boolean(staticUrl),
          source: staticUrl ? 'static' : 'none',
          lockedByEnv: false,
          maskedUrl: staticUrl ? maskGasUrlClient(staticUrl) : '',
          lastSyncedAt: null,
          lastError: null,
          version: 1,
          updatedAt: '',
          hasSharedData: false,
        },
        auth: { authenticated: false },
        snapshot: {
          ok: false,
          staticFallback: true,
          message: 'Server API tidak tersedia pada mode preview statis ini.',
        },
      };
    }

    clearStaticGasUrl();
    const json = parsed.data;
    const rawStatus = json.status || {};
    const rawSnap = json.snapshot || {};

    return {
      backendAvailable: true,
      stale: Boolean(json.stale),
      status: {
        backendAvailable: true,
        configured: Boolean(rawStatus.configured),
        source: rawStatus.source || 'none',
        lockedByEnv: Boolean(rawStatus.lockedByEnv),
        maskedUrl: String(rawStatus.maskedUrl || ''),
        lastSyncedAt: rawStatus.lastSyncedAt || null,
        lastError: rawStatus.lastError || null,
        version: Number(rawStatus.version || 1),
        updatedAt: String(rawStatus.updatedAt || ''),
        hasSharedData: Boolean(rawStatus.hasSharedData),
      },
      auth: {
        authenticated: Boolean(json.auth?.authenticated),
        token: json.auth?.token,
        user: json.auth?.user,
      },
      snapshot: {
        ok: Boolean(rawSnap.ok),
        version: Number(rawSnap.version || rawStatus.version || 1),
        gasConfigured: Boolean(rawSnap.gasConfigured ?? rawStatus.configured),
        lastSyncedAt: rawSnap.lastGasSyncAt || rawStatus.lastSyncedAt || null,
        data: rawSnap.hasData && rawSnap.data ? rawSnap.data : null,
        message:
          rawSnap.error ||
          (rawSnap.gasConfigured
            ? 'Data terbaru berhasil dimuat dari Google Sheets (GAS).'
            : 'Data berhasil dimuat dari server bersama.'),
      },
    };
  } catch {
    return null;
  }
}

export async function fetchServerGasStatus(): Promise<ServerGasStatus | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const resp = await fetch('/api/gas/status', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(null),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      configured?: boolean;
      source?: 'env' | 'server' | 'none';
      lockedByEnv?: boolean;
      maskedUrl?: string;
      lastSyncedAt?: string | null;
      lastError?: string | null;
      version?: number;
      updatedAt?: string;
      hasSharedData?: boolean;
    }>(resp);

    if (!resp.ok || !parsed.isJson || !parsed.data?.ok) {
      const staticUrl = loadStaticGasUrl();
      return {
        backendAvailable: false,
        configured: Boolean(staticUrl),
        source: staticUrl ? 'static' : 'none',
        lockedByEnv: false,
        maskedUrl: staticUrl ? maskGasUrlClient(staticUrl) : '',
        lastSyncedAt: null,
        lastError: null,
        version: 1,
        updatedAt: '',
        hasSharedData: false,
      };
    }

    // Backend server aktif: hapus fallback URL statis jika ada agar sumber tetap terpusat di server
    clearStaticGasUrl();

    const json = parsed.data;
    return {
      backendAvailable: true,
      configured: Boolean(json.configured),
      source: json.source || 'none',
      lockedByEnv: Boolean(json.lockedByEnv),
      maskedUrl: String(json.maskedUrl || ''),
      lastSyncedAt: json.lastSyncedAt || null,
      lastError: json.lastError || null,
      version: Number(json.version || 1),
      updatedAt: String(json.updatedAt || ''),
      hasSharedData: Boolean(json.hasSharedData),
    };
  } catch {
    return null;
  }
}

export async function saveServerGasUrl(
  gasWebAppUrl: string,
  authToken: string | null,
  adminCredentials?: { adminUsername?: string; adminPassword?: string }
): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
  requireAdminPassword?: boolean;
  status?: ServerGasStatus;
  token?: string;
  staticFallback?: boolean;
}> {
  const validClientUrl = validateClientGasUrl(gasWebAppUrl);
  if (!validClientUrl) {
    return {
      ok: false,
      error: 'URL GAS tidak valid. Harus HTTPS berdomain script.google.com/macros/s/.../exec',
    };
  }

  try {
    const resp = await fetch('/api/gas/config', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        gasWebAppUrl: validClientUrl,
        ...(adminCredentials || {}),
      }),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      token?: string;
      message?: string;
      error?: string;
      requireAdminPassword?: boolean;
      status?: Omit<ServerGasStatus, 'backendAvailable'>;
    }>(resp);

    // Jika host ini statis tanpa backend /api/*, gunakan koneksi GAS langsung
    if (!parsed.isJson) {
      const pullRes = await pullDirectFromGasUrl(validClientUrl);
      if (!pullRes.ok) {
        return {
          ok: false,
          staticFallback: true,
          error: pullRes.error || 'Gagal menguji koneksi ke URL Google Apps Script.',
        };
      }
      saveStaticGasUrl(validClientUrl);
      return {
        ok: true,
        staticFallback: true,
        message: 'Mode preview statis: URL GAS terhubung langsung & data Google Sheets berhasil ditarik.',
        status: {
          backendAvailable: false,
          configured: true,
          source: 'static',
          lockedByEnv: false,
          maskedUrl: maskGasUrlClient(validClientUrl),
          lastSyncedAt: pullRes.lastSyncedAt || null,
          lastError: null,
          version: 1,
          updatedAt: new Date().toISOString(),
          hasSharedData: true,
        },
      };
    }

    const json = parsed.data;
    if (!resp.ok || !json?.ok) {
      return {
        ok: false,
        error: json?.error || `Gagal menyimpan URL GAS (HTTP ${resp.status})`,
        requireAdminPassword: Boolean(json?.requireAdminPassword),
      };
    }
    return {
      ok: true,
      token: json.token,
      message: json.message,
      status: json.status
        ? { ...json.status, backendAvailable: true, hasSharedData: true }
        : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Koneksi ke server gagal.',
    };
  }
}

export async function clearServerGasUrl(
  authToken: string | null
): Promise<{ ok: boolean; message?: string; error?: string; authRequired?: boolean }> {
  try {
    const resp = await fetch('/api/gas/config', {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(authToken),
    });
    const parsed = await safeParseJsonResponse<{ ok?: boolean; message?: string; error?: string }>(resp);
    if (!parsed.isJson) {
      clearStaticGasUrl();
      return { ok: true, message: 'Koneksi GAS langsung pada preview statis diputuskan.' };
    }
    const json = parsed.data;
    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        authRequired: true,
        error: json?.error || 'Verifikasi sesi Administrator diperlukan.',
      };
    }
    if (!resp.ok || !json?.ok) {
      return { ok: false, error: json?.error || `Gagal menghapus URL GAS (HTTP ${resp.status})` };
    }
    return { ok: true, message: json.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Koneksi ke server gagal.' };
  }
}

export async function testServerGasConnection(
  authToken: string | null
): Promise<{ ok: boolean; message?: string; error?: string; authRequired?: boolean }> {
  try {
    const resp = await fetch('/api/gas/test', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(authToken),
    });
    const parsed = await safeParseJsonResponse<{ ok?: boolean; message?: string; error?: string }>(resp);
    if (!parsed.isJson) {
      const staticUrl = loadStaticGasUrl();
      if (!staticUrl) {
        return {
          ok: false,
          error: 'URL GAS belum diatur pada mode preview statis ini.',
        };
      }
      const pullRes = await pullDirectFromGasUrl(staticUrl);
      if (!pullRes.ok) {
        return { ok: false, error: pullRes.error || 'Uji koneksi GAS gagal.' };
      }
      return {
        ok: true,
        message: 'Koneksi langsung ke Google Apps Script & Google Sheets berhasil terverifikasi.',
      };
    }
    const json = parsed.data;
    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        authRequired: true,
        error: json?.error || 'Verifikasi sesi Administrator diperlukan untuk menguji koneksi GAS.',
      };
    }
    if (!resp.ok || !json?.ok) {
      return { ok: false, error: json?.error || `Uji koneksi GAS gagal (HTTP ${resp.status})` };
    }
    return { ok: true, message: json.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Koneksi ke server gagal.' };
  }
}

export async function commitOperationsToGas(
  operations: SnapshotOperation[],
  authToken: string | null = null
): Promise<GasSyncResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      message: 'Perangkat sedang offline. Sambungkan internet untuk menyimpan data langsung ke Google Sheets.',
    };
  }
  if (operations.length === 0) {
    return { ok: true, message: 'Tidak ada perubahan untuk dikirim.', pushedCount: 0 };
  }

  try {
    const response = await fetch('/api/sync/push', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ operations }),
    });

    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      message?: string;
      error?: string;
      processed?: number;
      version?: number;
      gasSynced?: boolean;
      lastSyncedAt?: string | null;
      data?: Partial<Record<string, unknown[]>>;
    }>(response);

    if (!parsed.isJson) {
      const staticUrl = loadStaticGasUrl();
      if (!staticUrl) {
        return {
          ok: false,
          staticFallback: true,
          message:
            'Server API tidak tersedia pada mode preview statis ini. Tempel URL Web App GAS di menu Pengaturan & Panduan (Konfigurasi Admin).',
        };
      }
      return pushDirectToGasUrl(staticUrl, operations);
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        authRequired: true,
        message: 'Sesi login server kedaluwarsa. Masukkan password akun Anda untuk melanjutkan penyimpanan ke Google Sheets.',
      };
    }

    const json = parsed.data;
    if (!response.ok || !json?.ok) {
      return { ok: false, message: json?.error || `Server merespons status HTTP ${response.status}` };
    }

    return {
      ok: true,
      message: json.message || `${json.processed ?? operations.length} perubahan berhasil disimpan.`,
      pushedCount: json.processed ?? operations.length,
      version: json.version,
      gasConfigured: json.gasSynced,
      lastSyncedAt: json.lastSyncedAt || null,
      data: json.data ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Koneksi penyimpanan ke server/GAS gagal: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}

export async function pullSnapshotFromGas(
  options?: { force?: boolean }
): Promise<GasSyncResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, message: 'Perangkat sedang offline. Sambungkan internet untuk memuat data terbaru dari Google Sheets.' };
  }

  try {
    const qs = options?.force ? '?force=1' : '';
    const response = await fetch(`/api/sync/snapshot${qs}`, {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(null),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      error?: string;
      hasData?: boolean;
      data?: Partial<Record<string, unknown[]>>;
      version?: number;
      gasConfigured?: boolean;
      lastGasSyncAt?: string | null;
    }>(response);

    if (!parsed.isJson) {
      const staticUrl = loadStaticGasUrl();
      if (!staticUrl) {
        return {
          ok: false,
          staticFallback: true,
          message: 'Server API tidak tersedia pada mode preview statis ini.',
        };
      }
      const pullRes = await pullDirectFromGasUrl(staticUrl);
      if (!pullRes.ok) {
        return { ok: false, staticFallback: true, message: pullRes.error || 'Gagal menarik data GAS.' };
      }
      return {
        ok: true,
        staticFallback: true,
        gasConfigured: true,
        lastSyncedAt: pullRes.lastSyncedAt || new Date().toISOString(),
        data: pullRes.data ?? null,
        message: 'Data terbaru berhasil ditarik langsung dari Google Sheets.',
      };
    }

    if (!response.ok) {
      return { ok: false, message: parsed.data?.error || `Gagal mengambil data server (HTTP ${response.status})` };
    }
    const json = parsed.data;
    if (json && json.ok) {
      return {
        ok: true,
        version: Number(json.version || 1),
        gasConfigured: Boolean(json.gasConfigured),
        lastSyncedAt: json.lastGasSyncAt || null,
        data: json.hasData && json.data ? json.data : null,
        message: json.gasConfigured
          ? 'Data terbaru berhasil dimuat langsung dari Google Sheets (GAS).'
          : 'Data terbaru berhasil dimuat dari server bersama.',
      };
    }
    return { ok: false, message: json?.error || 'Respons server sinkronisasi tidak valid.' };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal menarik data dari Google Sheets: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}

export async function changeServerPassword(
  currentPassword: string,
  newPassword: string,
  authToken: string | null
): Promise<{
  ok: boolean;
  error?: string;
  authRequired?: boolean;
  user?: Record<string, unknown>;
  data?: Partial<Record<string, unknown[]>>;
}> {
  try {
    const resp = await fetch('/api/auth/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      error?: string;
      user?: Record<string, unknown>;
      data?: Partial<Record<string, unknown[]>>;
    }>(resp);

    if (!parsed.isJson) {
      return { ok: false, error: 'Endpoint ubah password server tidak tersedia pada mode statis ini.' };
    }
    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, authRequired: true, error: parsed.data?.error || 'Sesi login kedaluwarsa.' };
    }
    if (!resp.ok || !parsed.data?.ok) {
      return { ok: false, error: parsed.data?.error || 'Gagal memperbarui password.' };
    }
    return {
      ok: true,
      user: parsed.data.user,
      data: parsed.data.data,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Gagal menghubungi server.' };
  }
}

export async function uploadImageToDriveOrDataUrl(
  file: File,
  _settings: AppSettings,
  options?: { maxDim?: number; quality?: number }
): Promise<{ url: string; storedInDrive: boolean }> {
  const compressed = await compressImageToDataUrl(file, options);
  const uploadFilename =
    compressed.mimeType === 'image/jpeg' && !/\.jpe?g$/i.test(file.name)
      ? `${file.name.replace(/\.[^.]+$/, '') || 'nayaka'}.jpg`
      : file.name;

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const resp = await fetch('/api/gas/upload', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(null, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          filename: uploadFilename,
          mimeType: compressed.mimeType,
          base64Data: compressed.dataUrl,
        }),
      });
      const parsed = await safeParseJsonResponse<{ ok?: boolean; url?: string }>(resp);
      if (parsed.isJson && parsed.data?.ok && parsed.data.url) {
        return { url: normalizeImageUrl(String(parsed.data.url)), storedInDrive: true };
      }
      if (!parsed.isJson) {
        const staticUrl = loadStaticGasUrl();
        if (staticUrl) {
          const directResp = await fetch(staticUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            redirect: 'follow',
            body: JSON.stringify({
              action: 'uploadDriveFile',
              filename: uploadFilename,
              mimeType: compressed.mimeType,
              base64Data: compressed.dataUrl,
            }),
          });
          const directParsed = await safeParseJsonResponse<{ ok?: boolean; url?: string }>(directResp);
          if (directParsed.isJson && directParsed.data?.ok && directParsed.data.url) {
            return { url: normalizeImageUrl(String(directParsed.data.url)), storedInDrive: true };
          }
        }
      }
    } catch {
      // Fallback ke data URL terkompresi agar tetap terkirim ke Google Sheets
    }
  }
  return { url: compressed.compactDataUrl, storedInDrive: false };
}

export async function fetchAdminBackupSnapshot(authToken: string | null): Promise<{
  ok: boolean;
  staticFallback?: boolean;
  authRequired?: boolean;
  error?: string;
  exportedAt?: string;
  exportedBy?: string;
  sheets?: Record<string, Array<Record<string, unknown>>>;
}> {
  try {
    const resp = await fetch('/api/admin/backup', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(authToken),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      error?: string;
      exportedAt?: string;
      exportedBy?: string;
      sheets?: Record<string, Array<Record<string, unknown>>>;
    }>(resp);

    if (!parsed.isJson) {
      return { ok: false, staticFallback: true };
    }
    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        authRequired: true,
        error: parsed.data?.error || 'Verifikasi sesi Administrator diperlukan untuk mengekspor backup penuh.',
      };
    }
    if (!resp.ok || !parsed.data?.ok || !parsed.data.sheets) {
      return {
        ok: false,
        error: parsed.data?.error || `Gagal mengunduh snapshot backup (HTTP ${resp.status}).`,
      };
    }
    return {
      ok: true,
      exportedAt: parsed.data.exportedAt,
      exportedBy: parsed.data.exportedBy,
      sheets: parsed.data.sheets,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server untuk ekspor backup.',
    };
  }
}

export async function restoreBackupSnapshot(
  payload: {
    sheets: Record<string, Array<Record<string, unknown>>>;
    mode: 'MERGE' | 'REPLACE';
    selectedSheets?: string[];
  },
  authToken: string | null
): Promise<{
  ok: boolean;
  localOnly?: boolean;
  authRequired?: boolean;
  message?: string;
  error?: string;
  restoredSheets?: string[];
  totalRecords?: number;
  version?: number;
  lastSyncedAt?: string | null;
  data?: Partial<Record<string, unknown[]>> | null;
}> {
  try {
    const resp = await fetch('/api/admin/restore', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const parsed = await safeParseJsonResponse<{
      ok?: boolean;
      message?: string;
      error?: string;
      restoredSheets?: string[];
      totalRecords?: number;
      version?: number;
      lastSyncedAt?: string | null;
      data?: Partial<Record<string, unknown[]>>;
    }>(resp);

    if (!parsed.isJson) {
      const staticUrl = loadStaticGasUrl();
      const targetNames =
        payload.selectedSheets && payload.selectedSheets.length > 0
          ? payload.selectedSheets.filter((s) => Array.isArray(payload.sheets[s]))
          : Object.keys(payload.sheets);

      if (!staticUrl) {
        return {
          ok: true,
          localOnly: true,
          restoredSheets: targetNames,
          totalRecords: targetNames.reduce((acc, s) => acc + (payload.sheets[s]?.length || 0), 0),
          message: 'Data backup dipulihkan pada pratinjau lokal.',
        };
      }

      const filteredSheets: Record<string, Array<Record<string, unknown>>> = {};
      for (const s of targetNames) {
        filteredSheets[s] = payload.sheets[s] || [];
      }

      if (payload.mode === 'REPLACE') {
        const directResp = await fetch(staticUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          redirect: 'follow',
          body: JSON.stringify({ action: 'replaceAll', sheets: filteredSheets }),
        });
        const directParsed = await safeParseJsonResponse<{ ok?: boolean; error?: string }>(directResp);
        if (!directParsed.isJson || !directParsed.data?.ok) {
          const ops: SnapshotOperation[] = [];
          for (const [sheetName, rows] of Object.entries(filteredSheets)) {
            for (const rec of rows) {
              ops.push({ type: 'upsert', sheet: sheetName, record: rec });
            }
          }
          for (let i = 0; i < ops.length; i += 80) {
            const batchRes = await pushDirectToGasUrl(staticUrl, ops.slice(i, i + 80));
            if (!batchRes.ok) {
              return { ok: false, error: batchRes.message };
            }
          }
        }
      } else {
        const ops: SnapshotOperation[] = [];
        for (const [sheetName, rows] of Object.entries(filteredSheets)) {
          for (const rec of rows) {
            ops.push({ type: 'upsert', sheet: sheetName, record: rec });
          }
        }
        for (let i = 0; i < ops.length; i += 80) {
          const batchRes = await pushDirectToGasUrl(staticUrl, ops.slice(i, i + 80));
          if (!batchRes.ok) {
            return { ok: false, error: batchRes.message };
          }
        }
      }

      const pulled = await pullDirectFromGasUrl(staticUrl);
      return {
        ok: true,
        restoredSheets: targetNames,
        totalRecords: targetNames.reduce((acc, s) => acc + (filteredSheets[s]?.length || 0), 0),
        lastSyncedAt: pulled.lastSyncedAt || new Date().toISOString(),
        data: pulled.ok ? pulled.data : null,
        message: 'Backup berhasil dipulihkan langsung ke Google Sheets.',
      };
    }

    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        authRequired: true,
        error: parsed.data?.error || 'Sesi Administrator kedaluwarsa. Masukkan password Admin untuk memulihkan data.',
      };
    }

    if (!resp.ok || !parsed.data?.ok) {
      return {
        ok: false,
        error: parsed.data?.error || `Pemulihan backup gagal (HTTP ${resp.status}).`,
      };
    }

    return {
      ok: true,
      message: parsed.data.message,
      restoredSheets: parsed.data.restoredSheets,
      totalRecords: parsed.data.totalRecords,
      version: parsed.data.version,
      lastSyncedAt: parsed.data.lastSyncedAt,
      data: parsed.data.data ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server saat memulihkan backup.',
    };
  }
}
