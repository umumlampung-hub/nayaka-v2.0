import { AppSettings, SyncQueueItem } from '../types/nayaka';
import { compressImageToDataUrl, normalizeImageUrl } from '../utils/imageUtils';
import { clearSyncQueueItems, replaceAllFromRemote } from './db';

export interface GasSyncResult {
  ok: boolean;
  message: string;
  pushedCount?: number;
  version?: number;
  gasConfigured?: boolean;
  lastSyncedAt?: string | null;
  authRequired?: boolean;
}

export interface ServerGasStatus {
  configured: boolean;
  source: 'env' | 'server' | 'none';
  lockedByEnv: boolean;
  maskedUrl: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  version: number;
  updatedAt: string;
  hasSharedData: boolean;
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

export async function fetchServerGasStatus(): Promise<ServerGasStatus | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  try {
    const resp = await fetch('/api/gas/status', {
      method: 'GET',
      credentials: 'include',
      headers: buildAuthHeaders(null),
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    if (!json?.ok) return null;
    return {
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
}> {
  try {
    const resp = await fetch('/api/gas/config', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        gasWebAppUrl,
        ...(adminCredentials || {}),
      }),
    });
    const json = await resp.json();
    if (!resp.ok || !json?.ok) {
      return {
        ok: false,
        error: json?.error || `Gagal menyimpan URL GAS (HTTP ${resp.status})`,
        requireAdminPassword: Boolean(json?.requireAdminPassword),
      };
    }
    return {
      ok: true,
      message: json.message,
      status: json.status,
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
    const json = await resp.json();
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
    const json = await resp.json();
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

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        authRequired: true,
        message: 'Sesi login server diperlukan untuk mengirim perubahan ke server & Google Sheets.',
      };
    }

    const json = await response.json();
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
    if (!response.ok) {
      return { ok: false, message: `Gagal mengambil data server (HTTP ${response.status})` };
    }
    const json = await response.json();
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
      const json = await resp.json();
      if (json && json.ok && json.url) {
        return { url: normalizeImageUrl(String(json.url)), storedInDrive: true };
      }
    } catch {
      // Fallback ke data URL terkompresi di IndexedDB
    }
  }
  return { url: compressed.compactDataUrl, storedInDrive: false };
}
