import { AppSettings, SyncQueueItem } from '../types/nayaka';
import { compressImageToDataUrl, normalizeImageUrl } from '../utils/imageUtils';
import {
  clearStaticGasUrl,
  clearSyncQueueItems,
  loadStaticGasUrl,
  replaceAllFromRemote,
  saveStaticGasUrl,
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
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const allowedHosts = new Set(['script.google.com', 'script.googleusercontent.com']);
    if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    if (!parsed.pathname.includes('/macros/s/')) {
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
): Promise<{ ok: boolean; error?: string; lastSyncedAt?: string }> {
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
    await replaceAllFromRemote(parsed.data.data);
    return { ok: true, lastSyncedAt: new Date().toISOString() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.',
    };
  }
}

async function pushDirectToGasUrl(
  gasUrl: string,
  queue: SyncQueueItem[]
): Promise<GasSyncResult> {
  const operations = queue
    .filter((q) => !(q.sheet === 'Settings' && String((q.record as { key?: unknown } | undefined)?.key || '') === 'gasWebAppUrl'))
    .map((q) =>
      q.type === 'upsert'
        ? { type: 'upsert', sheet: q.sheet, record: q.record }
        : { type: 'delete', sheet: q.sheet, id: q.recordId }
    );

  if (operations.length === 0) {
    await clearSyncQueueItems(queue.map((q) => q.id));
    return { ok: true, message: 'Semua data sudah tersinkronisasi.', pushedCount: 0, staticFallback: true };
  }

  try {
    const resp = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify({ action: 'syncBatch', operations }),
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
    await clearSyncQueueItems(queue.map((q) => q.id));
    return {
      ok: true,
      staticFallback: true,
      pushedCount: parsed.data.processed ?? operations.length,
      gasConfigured: true,
      message: `${parsed.data.processed ?? operations.length} perubahan berhasil dikirim ke Google Sheets.`,
    };
  } catch (err) {
    return {
      ok: false,
      staticFallback: true,
      message: `Gagal menghubungi Google Apps Script: ${err instanceof Error ? err.message : 'Network error'}`,
    };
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
      const staticUrl = await loadStaticGasUrl();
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
    void clearStaticGasUrl();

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

    // Jika host ini statis (misalnya Shared App / preview tanpa backend /api/*), gunakan koneksi GAS langsung
    if (!parsed.isJson) {
      const pullRes = await pullDirectFromGasUrl(validClientUrl);
      if (!pullRes.ok) {
        return {
          ok: false,
          staticFallback: true,
          error: pullRes.error || 'Gagal menguji koneksi ke URL Google Apps Script.',
        };
      }
      await saveStaticGasUrl(validClientUrl);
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
      await clearStaticGasUrl();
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
      const staticUrl = await loadStaticGasUrl();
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

export async function pushSyncQueueToGas(
  _settings: AppSettings,
  queue: SyncQueueItem[],
  authToken: string | null = null
): Promise<GasSyncResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, message: 'Perangkat sedang offline. Antrean akan dikirim saat online.' };
  }
  if (queue.length === 0) {
    return { ok: true, message: 'Semua data sudah tersinkronisasi.', pushedCount: 0 };
  }

  try {
    const operations = queue.map((q) =>
      q.type === 'upsert'
        ? { type: 'upsert', sheet: q.sheet, record: q.record }
        : { type: 'delete', sheet: q.sheet, id: q.recordId }
    );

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
    }>(response);

    // Jika host ini statis (misalnya preview tanpa endpoint /api/sync/push), fallback ke GAS langsung bila tersedia
    if (!parsed.isJson) {
      const staticUrl = await loadStaticGasUrl();
      if (!staticUrl) {
        return {
          ok: false,
          staticFallback: true,
          message:
            'Server API tidak tersedia pada URL preview statis ini. Tempel URL Web App GAS di menu Pengaturan & Panduan (Konfigurasi Admin) untuk sinkronisasi langsung.',
        };
      }
      return pushDirectToGasUrl(staticUrl, queue);
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        authRequired: true,
        message: 'Sesi login server diperlukan untuk mengirim perubahan ke server & Google Sheets.',
      };
    }

    const json = parsed.data;
    if (!response.ok || !json?.ok) {
      return { ok: false, message: json?.error || `Server merespons status HTTP ${response.status}` };
    }

    await clearSyncQueueItems(queue.map((q) => q.id));
    return {
      ok: true,
      message: json.message || `${json.processed ?? queue.length} perubahan berhasil disinkronkan.`,
      pushedCount: json.processed ?? queue.length,
      version: json.version,
      gasConfigured: json.gasSynced,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Koneksi sinkronisasi gagal: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}

export async function pullSnapshotFromGas(
  _settings: AppSettings,
  options?: { force?: boolean }
): Promise<GasSyncResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, message: 'Perangkat sedang offline.' };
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
      const staticUrl = await loadStaticGasUrl();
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
        message: 'Data terbaru berhasil ditarik langsung dari Google Sheets.',
      };
    }

    if (!response.ok) {
      return { ok: false, message: parsed.data?.error || `Gagal mengambil data server (HTTP ${response.status})` };
    }
    const json = parsed.data;
    if (json && json.ok) {
      if (json.hasData && json.data) {
        await replaceAllFromRemote(json.data);
      }
      return {
        ok: true,
        version: Number(json.version || 1),
        gasConfigured: Boolean(json.gasConfigured),
        lastSyncedAt: json.lastGasSyncAt || null,
        message: json.gasConfigured
          ? 'Data terbaru berhasil disinkronkan dari server & Google Sheets.'
          : 'Data terbaru berhasil disinkronkan dari server bersama.',
      };
    }
    return { ok: false, message: json?.error || 'Respons server sinkronisasi tidak valid.' };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal menarik data sinkronisasi: ${err instanceof Error ? err.message : 'Network error'}`,
    };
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
        const staticUrl = await loadStaticGasUrl();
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
      // Fallback ke data URL terkompresi di IndexedDB
    }
  }
  return { url: compressed.compactDataUrl, storedInDrive: false };
}
