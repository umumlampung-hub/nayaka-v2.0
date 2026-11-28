import { AppSettings, SyncQueueItem } from '../types/nayaka';
import { sanitizeExternalUrl } from '../utils/crypto';
import { compressImageToDataUrl, normalizeImageUrl } from '../utils/imageUtils';
import { clearSyncQueueItems, replaceAllFromRemote } from './db';

export interface GasSyncResult {
  ok: boolean;
  message: string;
  pushedCount?: number;
}

export async function pushSyncQueueToGas(
  settings: AppSettings,
  queue: SyncQueueItem[]
): Promise<GasSyncResult> {
  const url = sanitizeExternalUrl(settings.gasWebAppUrl);
  if (!url) {
    return { ok: false, message: 'URL Google Apps Script belum diatur di menu Pengaturan.' };
  }
  if (!navigator.onLine) {
    return { ok: false, message: 'Perangkat sedang offline. Antrean akan dikirim saat online.' };
  }
  if (queue.length === 0) {
    return { ok: true, message: 'Semua data sudah tersinkronisasi dengan Google Sheets.', pushedCount: 0 };
  }

  try {
    const operations = queue.map((q) =>
      q.type === 'upsert'
        ? { type: 'upsert', sheet: q.sheet, record: q.record }
        : { type: 'delete', sheet: q.sheet, id: q.recordId }
    );

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'syncBatch', operations }),
    });

    if (!response.ok) {
      return { ok: false, message: `GAS merespons status HTTP ${response.status}` };
    }

    const json = await response.json();
    if (json && json.ok) {
      await clearSyncQueueItems(queue.map((q) => q.id));
      return {
        ok: true,
        message: `${json.processed ?? queue.length} perubahan berhasil disinkronkan ke Google Sheets.`,
        pushedCount: json.processed ?? queue.length,
      };
    }

    return { ok: false, message: json?.error || 'Gagal memproses sinkronisasi di GAS.' };
  } catch (err) {
    return {
      ok: false,
      message: `Koneksi GAS gagal: ${err instanceof Error ? err.message : 'Periksa izin Web App GAS'}`,
    };
  }
}

export async function pullSnapshotFromGas(settings: AppSettings): Promise<GasSyncResult> {
  const url = sanitizeExternalUrl(settings.gasWebAppUrl);
  if (!url) {
    return { ok: false, message: 'URL Google Apps Script belum dikonfigurasi.' };
  }

  try {
    const target = `${url}${url.includes('?') ? '&' : '?'}action=getAll`;
    const response = await fetch(target, { method: 'GET' });
    if (!response.ok) {
      return { ok: false, message: `Gagal mengambil data GAS (HTTP ${response.status})` };
    }
    const json = await response.json();
    if (json && json.ok && json.data) {
      await replaceAllFromRemote(json.data);
      return { ok: true, message: 'Data terbaru berhasil ditarik dari Google Sheets.' };
    }
    return { ok: false, message: json?.error || 'Respons Google Sheets tidak valid.' };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal menarik data GAS: ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}

export async function uploadImageToDriveOrDataUrl(
  file: File,
  settings: AppSettings,
  options?: { maxDim?: number; quality?: number }
): Promise<{ url: string; storedInDrive: boolean }> {
  const compressed = await compressImageToDataUrl(file, options);
  const uploadFilename =
    compressed.mimeType === 'image/jpeg' && !/\.jpe?g$/i.test(file.name)
      ? `${file.name.replace(/\.[^.]+$/, '') || 'nayaka'}.jpg`
      : file.name;

  const url = sanitizeExternalUrl(settings.gasWebAppUrl);
  if (url && navigator.onLine) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'uploadDriveFile',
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
      // Fallback ke data URL terkompresi di IndexedDB (aman terhadap batas sel Google Sheets)
    }
  }
  return { url: compressed.compactDataUrl, storedInDrive: false };
}
