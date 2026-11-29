import * as XLSX from 'xlsx';
import { AppSettings } from '../types/nayaka';
import { NayakaSnapshot, STORE_TO_SHEET } from '../services/db';

export type BackupFormat = 'EXCEL' | 'CSV' | 'JSON';
export type RestoreMode = 'MERGE' | 'REPLACE';
export type BackupSheetsMap = Record<string, Array<Record<string, unknown>>>;

export const BACKUP_SHEET_ORDER: string[] = [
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
];

export const SHEET_SCHEMAS: Record<string, string[]> = {
  Users: [
    'id',
    'username',
    'nama',
    'email',
    'passwordHash',
    'salt',
    'role',
    'unitId',
    'kewenanganAset',
    'jabatan',
    'noHp',
    'fotoUrl',
    'status',
    'resetCode',
    'createdAt',
  ],
  Units: ['id', 'kode', 'nama', 'namaPimpinan', 'isActive'],
  Categories: ['id', 'nama', 'warna', 'isActive'],
  Agendas: [
    'id',
    'batchId',
    'tanggal',
    'waktuMulai',
    'waktuSelesai',
    'judul',
    'kategoriId',
    'pimpinanIds',
    'unitId',
    'lokasi',
    'tautanMeeting',
    'tautanMateri',
    'prioritas',
    'status',
    'statusUsulanPimpinan',
    'catatanSekretaris',
    'butuhMobilDinas',
    'linkedLoanId',
    'delegatedToUserId',
    'delegatedToName',
    'delegationNote',
    'notulensi',
    'createdBy',
    'createdAt',
    'updatedAt',
  ],
  Vehicles: [
    'id',
    'kode',
    'nama',
    'nopol',
    'jenis',
    'kapasitas',
    'tahun',
    'kondisi',
    'statusOperasional',
    'odometerSaatIni',
    'intervalServisKm',
    'lastServiceKm',
    'lastServiceDate',
    'stnkJatuhTempo',
  ],
  Equipment: [
    'id',
    'kode',
    'nama',
    'kategori',
    'spesifikasi',
    'serialNumber',
    'kondisi',
    'statusOperasional',
  ],
  Drivers: ['id', 'userId', 'nama', 'noHp', 'status'],
  Loans: [
    'id',
    'batchId',
    'jenisPeminjaman',
    'tanggal',
    'waktuMulai',
    'waktuSelesai',
    'pemohonId',
    'unitId',
    'tujuanDaerah',
    'alasanPenggunaan',
    'jumlahPenumpang',
    'vehicleId',
    'equipmentIds',
    'driverId',
    'usulanDriverId',
    'status',
    'catatanApproval',
    'approvedBy',
    'createdAt',
  ],
  Handovers: [
    'id',
    'loanId',
    'driverId',
    'odometerAwal',
    'odometerAkhir',
    'kondisiAwal',
    'kondisiAkhir',
    'kendala',
    'buktiFotoUrl',
    'waktuSerah',
    'waktuKembali',
    'petugasSerah',
    'petugasTerima',
  ],
  Maintenance: [
    'id',
    'asetTipe',
    'asetId',
    'jenisPemeliharaan',
    'odometerServis',
    'tanggalMulai',
    'tanggalSelesai',
    'deskripsi',
    'biaya',
    'status',
    'dicatatOleh',
  ],
  FuelLogs: [
    'id',
    'vehicleId',
    'tanggal',
    'jam',
    'odometerKm',
    'jenisBbm',
    'liter',
    'nominalBiaya',
    'spbu',
    'driverId',
    'catatan',
    'buktiFotoUrl',
    'dicatatOlehId',
    'dicatatOlehNama',
    'createdAt',
  ],
  ActionItems: [
    'id',
    'agendaId',
    'judulTugas',
    'picUserId',
    'picNama',
    'unitId',
    'tenggat',
    'status',
    'catatan',
    'createdBy',
    'createdAt',
    'updatedAt',
  ],
  Availabilities: [
    'id',
    'subjekTipe',
    'userId',
    'driverId',
    'subjekNama',
    'unitId',
    'jabatan',
    'jenis',
    'tanggalMulai',
    'tanggalSelesai',
    'sepanjangHari',
    'waktuMulai',
    'waktuSelesai',
    'tujuanAtauKeterangan',
    'nomorSuratTugas',
    'penggantiNama',
    'status',
    'catatanApproval',
    'approvedBy',
    'createdBy',
    'createdAt',
    'updatedAt',
  ],
  BudgetPlans: [
    'id',
    'tahunAnggaran',
    'unitId',
    'jenisBelanja',
    'kodeAkun',
    'namaProgram',
    'paguTotal',
    'rencanaQ1',
    'rencanaQ2',
    'rencanaQ3',
    'rencanaQ4',
    'catatan',
    'updatedBy',
    'updatedAt',
  ],
  BudgetRealizations: [
    'id',
    'tahunAnggaran',
    'unitId',
    'planId',
    'triwulan',
    'tanggal',
    'nomorDokumen',
    'nominal',
    'uraian',
    'dicatatOleh',
    'createdAt',
  ],
  AtkItems: [
    'id',
    'kode',
    'nama',
    'kategori',
    'satuan',
    'stokTersedia',
    'stokMinimum',
    'keterangan',
    'updatedAt',
  ],
  AtkRequests: [
    'id',
    'pemohonId',
    'unitId',
    'tanggal',
    'items',
    'keperluan',
    'status',
    'catatanApproval',
    'approvedBy',
    'diserahkanOleh',
    'waktuSerah',
    'createdAt',
    'updatedAt',
  ],
  OfficialResidences: [
    'id',
    'kode',
    'namaUnit',
    'alamat',
    'golongan',
    'kapasitasKamar',
    'kondisi',
    'status',
    'penghuniUserId',
    'penghuniNama',
    'tanggalMulaiHuni',
    'catatan',
    'updatedAt',
  ],
  ResidenceRequests: [
    'id',
    'jenis',
    'residenceId',
    'pemohonId',
    'unitId',
    'tanggalPengajuan',
    'alasanAtauKeluhan',
    'estimasiBiaya',
    'status',
    'catatanApproval',
    'approvedBy',
    'createdAt',
    'updatedAt',
  ],
  Notifications: [
    'id',
    'targetUserId',
    'targetRole',
    'judul',
    'pesan',
    'tipe',
    'targetTab',
    'targetRecordId',
    'isRead',
    'createdAt',
  ],
  AuditLog: [
    'id',
    'timestamp',
    'userId',
    'userNama',
    'role',
    'aksi',
    'entitas',
    'recordId',
    'alasan',
    'detailPerubahan',
  ],
  Settings: ['key', 'value'],
};

export const SHEET_LABELS_ID: Record<string, string> = {
  Users: 'Pengguna & Akun',
  Units: 'Unit Organisasi',
  Categories: 'Kategori Agenda',
  Agendas: 'Agenda Pimpinan',
  Vehicles: 'Kendaraan Dinas',
  Equipment: 'Peralatan Elektronik',
  Drivers: 'Data Pengemudi',
  Loans: 'Peminjaman Aset',
  Handovers: 'Serah Terima & Odometer',
  Maintenance: 'Pemeliharaan & Servis',
  FuelLogs: 'Catatan BBM Armada',
  ActionItems: 'Tindak Lanjut Rapat',
  Availabilities: 'Kehadiran, Dinas Luar & Cuti',
  BudgetPlans: 'Rencana Belanja',
  BudgetRealizations: 'Realisasi Belanja',
  AtkItems: 'Master Stok ATK',
  AtkRequests: 'Permintaan ATK',
  OfficialResidences: 'Inventaris Rumah Dinas',
  ResidenceRequests: 'Permohonan Rumah Dinas',
  Notifications: 'Riwayat Notifikasi',
  AuditLog: 'Jejak Audit Sistem',
  Settings: 'Konfigurasi Aplikasi',
};

const BOOLEAN_FIELDS = new Set(['isActive', 'butuhMobilDinas', 'sepanjangHari', 'isRead']);
const NUMBER_FIELDS = new Set([
  'kapasitas',
  'tahun',
  'odometerSaatIni',
  'intervalServisKm',
  'lastServiceKm',
  'jumlahPenumpang',
  'odometerAwal',
  'odometerAkhir',
  'odometerServis',
  'biaya',
  'odometerKm',
  'liter',
  'nominalBiaya',
  'tahunAnggaran',
  'paguTotal',
  'rencanaQ1',
  'rencanaQ2',
  'rencanaQ3',
  'rencanaQ4',
  'triwulan',
  'nominal',
  'stokTersedia',
  'stokMinimum',
  'kapasitasKamar',
  'estimasiBiaya',
]);
const JSON_ARRAY_OR_OBJECT_FIELDS = new Set(['pimpinanIds', 'equipmentIds', 'items']);

const SHEET_NAME_LOWER_MAP = new Map(
  BACKUP_SHEET_ORDER.map((name) => [name.toLowerCase(), name])
);

export interface BackupMetadata {
  exportedAt: string;
  exportedBy: string;
  sourceLabel?: string;
}

export interface ParsedBackupPreview {
  ok: boolean;
  fileName: string;
  format: BackupFormat;
  exportedAt?: string;
  exportedBy?: string;
  sheets: BackupSheetsMap;
  detectedSheets: Array<{
    sheetName: string;
    label: string;
    rowCount: number;
  }>;
  totalRows: number;
  warnings: string[];
  error?: string;
}

function buildFileTimestamp(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${safe.getFullYear()}-${pad(safe.getMonth() + 1)}-${pad(safe.getDate())}_${pad(safe.getHours())}${pad(safe.getMinutes())}`;
}

export function settingsObjectToRows(settings: AppSettings): Array<Record<string, unknown>> {
  return [
    { key: 'secondarySpreadsheetId', value: settings.secondarySpreadsheetId || '' },
    { key: 'waAdminName', value: settings.waAdminName },
    { key: 'waAdminPhone', value: settings.waAdminPhone },
    { key: 'meetingRooms', value: settings.meetingRooms },
    { key: 'kopSignatoryTitle', value: settings.kopSignatoryTitle },
    { key: 'kopSignatoryName', value: settings.kopSignatoryName },
    { key: 'kopSignatoryNip', value: settings.kopSignatoryNip },
  ];
}

export function snapshotToSheetsMap(snapshot: NayakaSnapshot): BackupSheetsMap {
  const out: BackupSheetsMap = {};
  for (const [store, sheet] of Object.entries(STORE_TO_SHEET)) {
    if (store === 'settings') {
      out[sheet] = settingsObjectToRows(snapshot.settings);
    } else {
      const list = snapshot[store as keyof NayakaSnapshot];
      out[sheet] = Array.isArray(list)
        ? list.map((item) => ({ ...(item as unknown as Record<string, unknown>) }))
        : [];
    }
  }
  return out;
}

function serializeCellForTabular(val: unknown): string | number | boolean {
  if (val === undefined || val === null) return '';
  if (typeof val === 'boolean' || typeof val === 'number') return val;
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function deserializeTabularCell(sheetName: string, field: string, rawVal: unknown): unknown {
  if (rawVal === undefined || rawVal === null) return '';
  const trimmed = typeof rawVal === 'string' ? rawVal.trim() : rawVal;

  if (trimmed === '') return '';

  if (BOOLEAN_FIELDS.has(field)) {
    if (typeof trimmed === 'boolean') return trimmed;
    const low = String(trimmed).toLowerCase();
    if (low === 'true' || low === '1' || low === 'ya') return true;
    if (low === 'false' || low === '0' || low === 'tidak') return false;
  }

  if (NUMBER_FIELDS.has(field)) {
    if (typeof trimmed === 'number' && Number.isFinite(trimmed)) return trimmed;
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }

  if (JSON_ARRAY_OR_OBJECT_FIELDS.has(field)) {
    if (Array.isArray(trimmed)) return trimmed;
    if (typeof trimmed === 'string') {
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        try {
          return JSON.parse(trimmed);
        } catch {
          // fallback
        }
      }
      return trimmed
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  if (sheetName === 'Settings' && field === 'value' && typeof trimmed === 'string') {
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return trimmed;
      }
    }
  }

  return rawVal;
}

function normalizeSheetRowsFromImport(
  sheetName: string,
  rawRows: unknown[]
): Array<Record<string, unknown>> {
  const headers = SHEET_SCHEMAS[sheetName];
  if (!headers) return [];
  const keyField = sheetName === 'Settings' ? 'key' : 'id';

  const result: Array<Record<string, unknown>> = [];
  for (const item of rawRows) {
    if (!item || typeof item !== 'object') continue;
    const src = item as Record<string, unknown>;
    const rec: Record<string, unknown> = {};
    for (const h of headers) {
      if (src[h] !== undefined) {
        rec[h] = deserializeTabularCell(sheetName, h, src[h]);
      }
    }
    const keyVal = String(rec[keyField] ?? '').trim();
    if (!keyVal) continue;
    if (sheetName === 'Settings' && keyVal === 'gasWebAppUrl') continue;
    result.push(rec);
  }
  return result;
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getOrderedSelectedSheets(sheets: BackupSheetsMap, selectedSheets?: string[]): string[] {
  const selectedSet = selectedSheets && selectedSheets.length > 0 ? new Set(selectedSheets) : null;
  return BACKUP_SHEET_ORDER.filter((name) => {
    if (selectedSet && !selectedSet.has(name)) return false;
    return name in sheets || Boolean(SHEET_SCHEMAS[name]);
  });
}

export function exportBackupExcel(
  sheets: BackupSheetsMap,
  metadata: BackupMetadata,
  selectedSheets?: string[]
): { filename: string; totalSheets: number; totalRows: number } {
  const wb = XLSX.utils.book_new();
  const targetSheets = getOrderedSelectedSheets(sheets, selectedSheets);

  let totalRows = 0;
  const metaRows = [
    { Field: 'Aplikasi', Nilai: 'NAYAKA v2.0 — Kanwil DJPb Provinsi Lampung' },
    { Field: 'Format Backup', Nilai: 'Excel Multi-Sheet (.xlsx)' },
    { Field: 'Diekspor Pada', Nilai: metadata.exportedAt },
    { Field: 'Diekspor Oleh', Nilai: metadata.exportedBy },
    { Field: 'Sumber Data', Nilai: metadata.sourceLabel || 'Database Aplikasi' },
    { Field: 'Jumlah Tabel', Nilai: targetSheets.length },
  ];
  for (const sheetName of targetSheets) {
    const count = Array.isArray(sheets[sheetName]) ? sheets[sheetName].length : 0;
    totalRows += count;
    metaRows.push({ Field: `Tabel: ${sheetName}`, Nilai: count });
  }
  const metaSheet = XLSX.utils.json_to_sheet(metaRows);
  metaSheet['!cols'] = [{ wch: 32 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(wb, metaSheet, '_Metadata');

  for (const sheetName of targetSheets) {
    const headers = SHEET_SCHEMAS[sheetName] || [];
    const rows = Array.isArray(sheets[sheetName]) ? sheets[sheetName] : [];
    const serialized = rows.map((row) => {
      const obj: Record<string, unknown> = {};
      for (const h of headers) {
        obj[h] = serializeCellForTabular(row[h]);
      }
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(serialized, { header: headers });
    ws['!cols'] = headers.map((h) => ({
      wch: Math.min(42, Math.max(14, h.length + 4)),
    }));
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  }

  const stamp = buildFileTimestamp(metadata.exportedAt);
  const filename =
    targetSheets.length === 1
      ? `NAYAKA_${targetSheets[0]}_${stamp}.xlsx`
      : `NAYAKA_Backup_${stamp}.xlsx`;

  XLSX.writeFile(wb, filename);
  return { filename, totalSheets: targetSheets.length, totalRows };
}

function escapeCsvField(raw: unknown): string {
  const s = String(serializeCellForTabular(raw));
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportBackupCsv(
  sheets: BackupSheetsMap,
  metadata: BackupMetadata,
  selectedSheets?: string[]
): { filename: string; totalSheets: number; totalRows: number } {
  const targetSheets = getOrderedSelectedSheets(sheets, selectedSheets);
  const isSingleSheet = targetSheets.length === 1;
  const lines: string[] = [];
  let totalRows = 0;

  if (!isSingleSheet) {
    lines.push(
      `#NAYAKA_BACKUP,v1,${escapeCsvField(metadata.exportedAt)},${escapeCsvField(metadata.exportedBy)}`
    );
  }

  for (const sheetName of targetSheets) {
    const headers = SHEET_SCHEMAS[sheetName] || [];
    const rows = Array.isArray(sheets[sheetName]) ? sheets[sheetName] : [];
    totalRows += rows.length;

    if (!isSingleSheet) {
      lines.push('');
      lines.push(`#NAYAKA_SHEET,${sheetName},${rows.length}`);
    }
    lines.push(headers.map((h) => escapeCsvField(h)).join(','));
    for (const row of rows) {
      lines.push(headers.map((h) => escapeCsvField(row[h])).join(','));
    }
  }

  const csvContent = `\uFEFF${lines.join('\r\n')}\r\n`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const stamp = buildFileTimestamp(metadata.exportedAt);
  const filename = isSingleSheet
    ? `NAYAKA_${targetSheets[0]}_${stamp}.csv`
    : `NAYAKA_Backup_${stamp}.csv`;

  triggerFileDownload(blob, filename);
  return { filename, totalSheets: targetSheets.length, totalRows };
}

export function exportBackupJson(
  sheets: BackupSheetsMap,
  metadata: BackupMetadata,
  selectedSheets?: string[]
): { filename: string; totalSheets: number; totalRows: number } {
  const targetSheets = getOrderedSelectedSheets(sheets, selectedSheets);
  const exportSheets: BackupSheetsMap = {};
  const sheetCounts: Record<string, number> = {};
  let totalRows = 0;

  for (const sheetName of targetSheets) {
    const rows = Array.isArray(sheets[sheetName]) ? sheets[sheetName] : [];
    exportSheets[sheetName] = rows;
    sheetCounts[sheetName] = rows.length;
    totalRows += rows.length;
  }

  const payload = {
    app: 'NAYAKA v2.0',
    organization: 'Kanwil DJPb Provinsi Lampung',
    formatVersion: 1,
    exportedAt: metadata.exportedAt,
    exportedBy: metadata.exportedBy,
    sourceLabel: metadata.sourceLabel || 'Database Aplikasi',
    sheetCounts,
    sheets: exportSheets,
  };

  const jsonContent = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
  const stamp = buildFileTimestamp(metadata.exportedAt);
  const filename =
    targetSheets.length === 1
      ? `NAYAKA_${targetSheets[0]}_${stamp}.json`
      : `NAYAKA_Backup_${stamp}.json`;

  triggerFileDownload(blob, filename);
  return { filename, totalSheets: targetSheets.length, totalRows };
}

function parseCsvMatrix(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(field);
        field = '';
      } else if (ch === '\r') {
        if (cleanText[i + 1] === '\n') i++;
        currentRow.push(field);
        rows.push(currentRow);
        currentRow = [];
        field = '';
      } else if (ch === '\n') {
        currentRow.push(field);
        rows.push(currentRow);
        currentRow = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field);
    rows.push(currentRow);
  }
  return rows;
}

function inferSheetFromCsvHeader(headers: string[], fileName: string): string | null {
  const cleanHeaders = headers.map((h) => h.trim()).filter(Boolean);
  if (cleanHeaders.length === 0) return null;

  const lowerFile = fileName.toLowerCase();
  for (const name of BACKUP_SHEET_ORDER) {
    if (lowerFile.includes(name.toLowerCase())) {
      const schema = SHEET_SCHEMAS[name];
      const keyField = name === 'Settings' ? 'key' : 'id';
      if (cleanHeaders.includes(keyField) && schema.some((col) => cleanHeaders.includes(col))) {
        return name;
      }
    }
  }

  let bestName: string | null = null;
  let bestScore = 0;
  for (const name of BACKUP_SHEET_ORDER) {
    const schema = SHEET_SCHEMAS[name];
    const matches = cleanHeaders.filter((h) => schema.includes(h)).length;
    if (matches > bestScore && matches >= Math.min(2, schema.length)) {
      bestScore = matches;
      bestName = name;
    }
  }
  return bestName;
}

function buildPreviewSummary(
  fileName: string,
  format: BackupFormat,
  sheets: BackupSheetsMap,
  warnings: string[],
  exportedAt?: string,
  exportedBy?: string
): ParsedBackupPreview {
  const detectedSheets = BACKUP_SHEET_ORDER.filter((name) => name in sheets).map((sheetName) => ({
    sheetName,
    label: SHEET_LABELS_ID[sheetName] || sheetName,
    rowCount: sheets[sheetName].length,
  }));
  const totalRows = detectedSheets.reduce((sum, s) => sum + s.rowCount, 0);
  if (detectedSheets.length === 0) {
    return {
      ok: false,
      fileName,
      format,
      exportedAt,
      exportedBy,
      sheets: {},
      detectedSheets: [],
      totalRows: 0,
      warnings,
      error: 'Tidak ditemukan tabel data NAYAKA yang dikenali di dalam berkas ini.',
    };
  }
  return {
    ok: true,
    fileName,
    format,
    exportedAt,
    exportedBy,
    sheets,
    detectedSheets,
    totalRows,
    warnings,
  };
}

export async function parseBackupFile(file: File): Promise<ParsedBackupPreview> {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const warnings: string[] = [];

  if (ext === 'json') {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        return {
          ok: false,
          fileName: file.name,
          format: 'JSON',
          sheets: {},
          detectedSheets: [],
          totalRows: 0,
          warnings,
          error: 'Format JSON tidak valid.',
        };
      }

      const sourceContainer =
        parsed.sheets && typeof parsed.sheets === 'object'
          ? (parsed.sheets as Record<string, unknown>)
          : parsed;

      const sheets: BackupSheetsMap = {};
      const storeToSheetLower = new Map(
        Object.entries(STORE_TO_SHEET).map(([k, v]) => [k.toLowerCase(), v])
      );

      for (const [rawKey, rawVal] of Object.entries(sourceContainer)) {
        const canonical =
          SHEET_NAME_LOWER_MAP.get(rawKey.toLowerCase()) ||
          storeToSheetLower.get(rawKey.toLowerCase());
        if (!canonical) continue;

        if (canonical === 'Settings' && rawVal && !Array.isArray(rawVal) && typeof rawVal === 'object') {
          sheets.Settings = settingsObjectToRows(rawVal as unknown as AppSettings).filter(
            (r) => String(r.key) !== 'gasWebAppUrl'
          );
          continue;
        }
        if (Array.isArray(rawVal)) {
          sheets[canonical] = normalizeSheetRowsFromImport(canonical, rawVal);
        }
      }

      return buildPreviewSummary(
        file.name,
        'JSON',
        sheets,
        warnings,
        typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
        typeof parsed.exportedBy === 'string' ? parsed.exportedBy : undefined
      );
    } catch (err) {
      return {
        ok: false,
        fileName: file.name,
        format: 'JSON',
        sheets: {},
        detectedSheets: [],
        totalRows: 0,
        warnings,
        error: `Gagal membaca file JSON: ${err instanceof Error ? err.message : 'Format rusak'}`,
      };
    }
  }

  if (ext === 'xlsx' || ext === 'xls') {
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheets: BackupSheetsMap = {};
      let exportedAt: string | undefined;
      let exportedBy: string | undefined;

      const metaWs = wb.Sheets['_Metadata'];
      if (metaWs) {
        const metaRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(metaWs);
        for (const r of metaRows) {
          if (r.Field === 'Diekspor Pada' && typeof r.Nilai === 'string') exportedAt = r.Nilai;
          if (r.Field === 'Diekspor Oleh' && typeof r.Nilai === 'string') exportedBy = r.Nilai;
        }
      }

      for (const wsName of wb.SheetNames) {
        if (wsName === '_Metadata') continue;
        const canonical = SHEET_NAME_LOWER_MAP.get(wsName.trim().toLowerCase());
        if (!canonical) {
          warnings.push(`Sheet "${wsName}" diabaikan karena bukan tabel NAYAKA.`);
          continue;
        }
        const ws = wb.Sheets[wsName];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        sheets[canonical] = normalizeSheetRowsFromImport(canonical, rawRows);
      }

      return buildPreviewSummary(file.name, 'EXCEL', sheets, warnings, exportedAt, exportedBy);
    } catch (err) {
      return {
        ok: false,
        fileName: file.name,
        format: 'EXCEL',
        sheets: {},
        detectedSheets: [],
        totalRows: 0,
        warnings,
        error: `Gagal membaca workbook Excel: ${err instanceof Error ? err.message : 'File tidak valid'}`,
      };
    }
  }

  if (ext === 'csv') {
    try {
      const text = await file.text();
      const matrix = parseCsvMatrix(text);
      const sheets: BackupSheetsMap = {};
      let exportedAt: string | undefined;
      let exportedBy: string | undefined;

      const hasMultiSheetMarkers = matrix.some(
        (r) => String(r[0] || '').trim() === '#NAYAKA_SHEET'
      );

      if (hasMultiSheetMarkers) {
        let activeSheet: string | null = null;
        let activeHeaders: string[] | null = null;
        let activeObjects: Array<Record<string, unknown>> = [];

        const flushSheet = () => {
          if (activeSheet && SHEET_SCHEMAS[activeSheet]) {
            sheets[activeSheet] = normalizeSheetRowsFromImport(activeSheet, activeObjects);
          }
          activeSheet = null;
          activeHeaders = null;
          activeObjects = [];
        };

        for (const row of matrix) {
          const first = String(row[0] || '').trim();
          if (row.every((cell) => !String(cell || '').trim())) continue;

          if (first === '#NAYAKA_BACKUP') {
            exportedAt = row[2] || undefined;
            exportedBy = row[3] || undefined;
            continue;
          }
          if (first === '#NAYAKA_SHEET') {
            flushSheet();
            const candidate = SHEET_NAME_LOWER_MAP.get(String(row[1] || '').trim().toLowerCase());
            if (candidate) {
              activeSheet = candidate;
            } else {
              warnings.push(`Bagian CSV "${row[1] || ''}" tidak dikenali dan dilewati.`);
            }
            continue;
          }
          if (!activeSheet) continue;

          if (!activeHeaders) {
            activeHeaders = row.map((h) => String(h || '').trim());
            continue;
          }
          const obj: Record<string, unknown> = {};
          for (let c = 0; c < activeHeaders.length; c++) {
            const key = activeHeaders[c];
            if (key) obj[key] = row[c] ?? '';
          }
          activeObjects.push(obj);
        }
        flushSheet();
      } else {
        const nonEmptyRows = matrix.filter((r) => r.some((cell) => String(cell || '').trim() !== ''));
        if (nonEmptyRows.length >= 1) {
          const headers = nonEmptyRows[0].map((h) => String(h || '').trim());
          const inferred = inferSheetFromCsvHeader(headers, file.name);
          if (inferred) {
            const rawObjs = nonEmptyRows.slice(1).map((row) => {
              const obj: Record<string, unknown> = {};
              for (let c = 0; c < headers.length; c++) {
                if (headers[c]) obj[headers[c]] = row[c] ?? '';
              }
              return obj;
            });
            sheets[inferred] = normalizeSheetRowsFromImport(inferred, rawObjs);
          }
        }
      }

      return buildPreviewSummary(file.name, 'CSV', sheets, warnings, exportedAt, exportedBy);
    } catch (err) {
      return {
        ok: false,
        fileName: file.name,
        format: 'CSV',
        sheets: {},
        detectedSheets: [],
        totalRows: 0,
        warnings,
        error: `Gagal membaca file CSV: ${err instanceof Error ? err.message : 'Format rusak'}`,
      };
    }
  }

  return {
    ok: false,
    fileName: file.name,
    format: 'JSON',
    sheets: {},
    detectedSheets: [],
    totalRows: 0,
    warnings,
    error: 'Ekstensi file tidak didukung. Gunakan file .xlsx, .xls, .csv, atau .json.',
  };
}
