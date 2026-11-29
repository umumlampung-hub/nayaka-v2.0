import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import {
  BACKUP_SHEET_ORDER,
  BackupFormat,
  ParsedBackupPreview,
  parseBackupFile,
  RestoreMode,
  SHEET_LABELS_ID,
  snapshotToSheetsMap,
} from '../../utils/backupRestore';
import { ModalShell } from '../common/ModalShell';

interface LastBackupRecord {
  exportedAt: string;
  format: BackupFormat;
  filename: string;
  totalSheets: number;
  totalRows: number;
}

function readLastBackupInfo(): LastBackupRecord | null {
  try {
    const raw = localStorage.getItem('nayaka_last_backup_info');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastBackupRecord>;
    if (!parsed.exportedAt || !parsed.filename) return null;
    return {
      exportedAt: parsed.exportedAt,
      format: (parsed.format || 'JSON') as BackupFormat,
      filename: parsed.filename,
      totalSheets: Number(parsed.totalSheets || 0),
      totalRows: Number(parsed.totalRows || 0),
    };
  } catch {
    return null;
  }
}

export const BackupRestorePanel: React.FC = () => {
  const { data, gasStatus, exportBackupData, restoreBackupData, isSyncing } = useNayaka();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exportScope, setExportScope] = useState<'ALL' | 'CUSTOM'>('ALL');
  const [selectedExportSheets, setSelectedExportSheets] = useState<string[]>(() => [...BACKUP_SHEET_ORDER]);
  const [exportingFormat, setExportingFormat] = useState<BackupFormat | null>(null);
  const [exportError, setExportError] = useState('');
  const [lastBackup, setLastBackup] = useState<LastBackupRecord | null>(() => readLastBackupInfo());

  // Upload & Restore state
  const [dragActive, setDragActive] = useState(false);
  const [parsingFile, setParsingFile] = useState(false);
  const [parseError, setParseError] = useState('');
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null);
  const [selectedRestoreSheets, setSelectedRestoreSheets] = useState<string[]>([]);
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('MERGE');
  const [confirmReplaceChecked, setConfirmReplaceChecked] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  const currentSheetsMap = useMemo(() => snapshotToSheetsMap(data), [data]);

  const currentCounts = useMemo(() => {
    let totalRows = 0;
    const bySheet: Record<string, number> = {};
    for (const sheetName of BACKUP_SHEET_ORDER) {
      const len = currentSheetsMap[sheetName]?.length || 0;
      bySheet[sheetName] = len;
      totalRows += len;
    }
    return { totalRows, bySheet };
  }, [currentSheetsMap]);

  const toggleExportSheet = (sheetName: string) => {
    setSelectedExportSheets((prev) =>
      prev.includes(sheetName) ? prev.filter((s) => s !== sheetName) : [...prev, sheetName]
    );
  };

  const handleExport = async (format: BackupFormat) => {
    setExportError('');
    const targetSheets = exportScope === 'ALL' ? undefined : selectedExportSheets;
    if (exportScope === 'CUSTOM' && (!targetSheets || targetSheets.length === 0)) {
      setExportError('Pilih minimal 1 tabel data untuk diekspor.');
      return;
    }
    setExportingFormat(format);
    try {
      const res = await exportBackupData(format, targetSheets);
      if (!res.ok) {
        setExportError(res.error || 'Gagal mengekspor data backup.');
        return;
      }
      setLastBackup(readLastBackupInfo());
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSelectedFile = async (file: File | null | undefined) => {
    if (!file) return;
    setParseError('');
    setRestoreError('');
    setParsingFile(true);
    try {
      const parsed = await parseBackupFile(file);
      if (!parsed.ok) {
        setParseError(parsed.error || 'Berkas backup tidak dapat dibaca.');
        return;
      }
      setPreview(parsed);
      setSelectedRestoreSheets(parsed.detectedSheets.map((s) => s.sheetName));
      setRestoreMode('MERGE');
      setConfirmReplaceChecked(false);
    } finally {
      setParsingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleRestoreSheet = (sheetName: string) => {
    setSelectedRestoreSheets((prev) =>
      prev.includes(sheetName) ? prev.filter((s) => s !== sheetName) : [...prev, sheetName]
    );
  };

  const selectedRestoreRowTotal = useMemo(() => {
    if (!preview) return 0;
    return preview.detectedSheets
      .filter((s) => selectedRestoreSheets.includes(s.sheetName))
      .reduce((sum, s) => sum + s.rowCount, 0);
  }, [preview, selectedRestoreSheets]);

  const handleApplyRestore = async () => {
    if (!preview) return;
    setRestoreError('');
    if (selectedRestoreSheets.length === 0) {
      setRestoreError('Pilih minimal 1 tabel untuk dipulihkan.');
      return;
    }
    if (restoreMode === 'REPLACE' && !confirmReplaceChecked) {
      setRestoreError('Centang kotak konfirmasi sebelum menjalankan pemulihan penuh.');
      return;
    }

    setRestoring(true);
    try {
      const res = await restoreBackupData(preview.sheets, restoreMode, selectedRestoreSheets);
      if (!res.ok) {
        setRestoreError(res.error || 'Pemulihan data gagal.');
        return;
      }
      setPreview(null);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Ringkasan Basis Data Saat Ini */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">Total Tabel Sistem</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
              {BACKUP_SHEET_ORDER.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
              16 inti · 6 Keuangan, ATK &amp; Rumdin
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
            <Database className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">Total Record Aktif</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
              {currentCounts.totalRows.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
              Siap dicadangkan kapan saja
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
            <Archive className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0 pr-2">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">Sumber Data Aktif</p>
            <p className="mt-1 truncate text-sm font-bold text-[#092653] dark:text-white">
              {gasStatus.configured ? 'Google Sheets (GAS)' : gasStatus.backendAvailable ? 'Server Bersama' : 'Lokal Preview'}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#64748B] dark:text-slate-400">
              {gasStatus.lastSyncedAt
                ? new Date(gasStatus.lastSyncedAt).toLocaleString('id-ID')
                : 'Tersinkronisasi otomatis'}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-0 pr-2">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">Backup Terakhir Diunduh</p>
            {lastBackup ? (
              <>
                <p className="mt-1 truncate text-sm font-bold text-[#092653] dark:text-white">
                  {lastBackup.format} · {lastBackup.totalRows.toLocaleString('id-ID')} baris
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                  {new Date(lastBackup.exportedAt).toLocaleString('id-ID')}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">Belum Pernah</p>
                <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                  Lakukan ekspor berkala
                </p>
              </>
            )}
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
            <Download className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Grid 2 Kolom: Ekspor Periodik + Unggah Pemulihan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Panel 1: Ekspor Backup */}
        <section className="space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Ekspor Pencadangan Periodik
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Unduh seluruh basis data NAYAKA dalam format Excel, CSV, atau JSON sebagai arsip cadangan yang dapat diunggah kembali.
              </p>
            </div>

            <div className="flex rounded-xl bg-[#F3F5F9] p-1 text-xs dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setExportScope('ALL')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  exportScope === 'ALL'
                    ? 'bg-[#092653] text-white'
                    : 'text-slate-600 hover:text-[#092653] dark:text-slate-300'
                }`}
              >
                Semua 22 Tabel
              </button>
              <button
                type="button"
                onClick={() => setExportScope('CUSTOM')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  exportScope === 'CUSTOM'
                    ? 'bg-[#092653] text-white'
                    : 'text-slate-600 hover:text-[#092653] dark:text-slate-300'
                }`}
              >
                Pilih Tabel
              </button>
            </div>
          </div>

          {exportScope === 'CUSTOM' && (
            <div className="space-y-3 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#092653] dark:text-white">
                  Cakupan Tabel Ekspor ({selectedExportSheets.length}/{BACKUP_SHEET_ORDER.length})
                </span>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedExportSheets([...BACKUP_SHEET_ORDER])}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedExportSheets([
                        'BudgetPlans',
                        'BudgetRealizations',
                        'AtkItems',
                        'AtkRequests',
                        'OfficialResidences',
                        'ResidenceRequests',
                      ])
                    }
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Keuangan, ATK &amp; Rumdin
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedExportSheets([])}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="grid max-h-52 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {BACKUP_SHEET_ORDER.map((sheetName) => {
                  const checked = selectedExportSheets.includes(sheetName);
                  return (
                    <label
                      key={sheetName}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                        checked
                          ? 'border-[#092653]/30 bg-white text-[#092653] dark:border-[#D9AA43]/40 dark:bg-slate-900 dark:text-white'
                          : 'border-transparent bg-white/50 text-slate-500 dark:bg-slate-900/40 dark:text-slate-400'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleExportSheet(sheetName)}
                          className="h-3.5 w-3.5 shrink-0 accent-[#092653]"
                        />
                        <span className="truncate font-medium">{SHEET_LABELS_ID[sheetName] || sheetName}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {currentCounts.bySheet[sheetName] ?? 0}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {exportError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {exportError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* Excel (.xlsx) */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#092653] dark:text-white">Excel (.xlsx)</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">
                  Workbook multi-sheet rapi berisi tab metadata &amp; seluruh tabel. Mudah diperiksa di Microsoft Excel dan siap diunggah ulang.
                </p>
              </div>
              <button
                type="button"
                disabled={exportingFormat !== null || isSyncing}
                onClick={() => handleExport('EXCEL')}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#092653] px-3 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
              >
                {exportingFormat === 'EXCEL' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#D9AA43]" />
                ) : (
                  <Download className="h-4 w-4 text-[#D9AA43]" />
                )}
                <span>Ekspor Excel</span>
              </button>
            </div>

            {/* CSV (.csv) */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#092653] dark:text-white">CSV (.csv)</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">
                  Teks terstruktur UTF-8 BOM yang ringan. Mendukung ekspor multi-tabel terpadu maupun ekspor 1 tabel CSV standar.
                </p>
              </div>
              <button
                type="button"
                disabled={exportingFormat !== null || isSyncing}
                onClick={() => handleExport('CSV')}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#092653] bg-white px-3 text-xs font-semibold text-[#092653] hover:bg-[#F3F5F9] disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {exportingFormat === 'CSV' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Ekspor CSV</span>
              </button>
            </div>

            {/* JSON (.json) */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-[#D9AA43]">
                  <FileJson className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#092653] dark:text-white">JSON (.json)</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">
                  Snapshot database presisi tinggi dengan tipe data utuh (array, boolean, angka) untuk pemulihan instan lintas instansi.
                </p>
              </div>
              <button
                type="button"
                disabled={exportingFormat !== null || isSyncing}
                onClick={() => handleExport('JSON')}
                className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#092653] bg-white px-3 text-xs font-semibold text-[#092653] hover:bg-[#F3F5F9] disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {exportingFormat === 'JSON' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Ekspor JSON</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
            <strong className="text-[#092653] dark:text-white">Keamanan Rahasia Sistem:</strong> Berkas ekspor otomatis mengecualikan URL rahasia Web App GAS server agar kredensial infrastruktur tidak bocor saat arsip backup disimpan offline.
          </div>
        </section>

        {/* Panel 2: Unggah & Pulihkan Backup */}
        <section className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-4">
            <div className="border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Unggah &amp; Pulihkan Data (Restore)
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Unggah kembali berkas backup <code>.xlsx</code>, <code>.csv</code>, atau <code>.json</code> hasil ekspor NAYAKA. Sistem menampilkan pratinjau isi berkas sebelum menerapkan perubahan.
              </p>
            </div>

            {parseError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {parseError}
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleSelectedFile(e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition-colors ${
                dragActive
                  ? 'border-[#092653] bg-[#F3F5F9] dark:border-[#D9AA43] dark:bg-slate-800'
                  : 'border-[#CBD5E1] bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800/40'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#092653] text-[#D9AA43]">
                {parsingFile ? <Loader2 className="h-6 w-6 animate-spin" /> : <FolderUp className="h-6 w-6" />}
              </div>
              <p className="mt-3 text-sm font-bold text-[#092653] dark:text-white">
                {parsingFile ? 'Membaca Berkas Backup...' : 'Seret & Lepas Berkas Backup di Sini'}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                Mendukung format <strong>.xlsx</strong>, <strong>.xls</strong>, <strong>.csv</strong>, dan <strong>.json</strong>
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.json,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => void handleSelectedFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={parsingFile || restoring || isSyncing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
              >
                <Upload className="h-4 w-4 text-[#D9AA43]" />
                <span>Pilih Berkas dari Perangkat</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Rekomendasi Pemulihan Aman</span>
            </div>
            <p>
              Gunakan mode <strong>Gabung &amp; Perbarui (Merge)</strong> untuk memulihkan data tanpa menghapus catatan terbaru. Pilih <strong>Pulihkan Penuh (Replace All)</strong> hanya jika ingin mengembalikan kondisi seluruh tabel terpilih persis ke titik waktu backup.
            </p>
          </div>
        </section>
      </div>

      {/* Modal Pratinjau & Konfirmasi Pemulihan Data */}
      <ModalShell
        isOpen={!!preview}
        onClose={() => {
          if (!restoring) setPreview(null);
        }}
        title="Pratinjau & Konfirmasi Pemulihan Backup"
        subtitle={
          preview
            ? `${preview.fileName} · Format ${preview.format} · ${preview.totalRows.toLocaleString('id-ID')} baris terdeteksi`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {preview && (
          <div className="space-y-4 text-xs">
            {/* Metadata ringkas berkas */}
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/50">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Waktu Ekspor Backup
                </p>
                <p className="mt-0.5 font-mono font-semibold text-[#092653] dark:text-white">
                  {preview.exportedAt
                    ? new Date(preview.exportedAt).toLocaleString('id-ID')
                    : 'Tidak tercantum'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Diekspor Oleh
                </p>
                <p className="mt-0.5 font-semibold text-[#092653] dark:text-white">
                  {preview.exportedBy || 'Administrator'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Tabel Dipilih
                </p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#092653] dark:text-white">
                  {selectedRestoreSheets.length}/{preview.detectedSheets.length} tabel ({selectedRestoreRowTotal.toLocaleString('id-ID')} baris)
                </p>
              </div>
            </div>

            {preview.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-semibold">Catatan Pembacaan Berkas:</p>
                <ul className="mt-1 list-inside list-disc space-y-0.5">
                  {preview.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Tabel Rincian Sheet Backup vs Aktif */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-[#092653] dark:text-white">
                  Pilih Tabel yang Akan Dipulihkan
                </p>
                <div className="flex gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedRestoreSheets(preview.detectedSheets.map((s) => s.sheetName))}
                    className="font-semibold text-[#092653] hover:underline dark:text-[#D9AA43]"
                  >
                    Pilih Semua
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedRestoreSheets([])}
                    className="font-semibold text-slate-500 hover:underline dark:text-slate-400"
                  >
                    Lepas Semua
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#F8FAFC] text-[11px] text-[#64748B] dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Tabel Data</th>
                      <th className="px-3 py-2 text-right font-semibold">Baris di Backup</th>
                      <th className="px-3 py-2 text-right font-semibold">Baris Aktif Saat Ini</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                    {preview.detectedSheets.map((item) => {
                      const checked = selectedRestoreSheets.includes(item.sheetName);
                      const currentLen = currentCounts.bySheet[item.sheetName] ?? 0;
                      return (
                        <tr
                          key={item.sheetName}
                          onClick={() => toggleRestoreSheet(item.sheetName)}
                          className="cursor-pointer hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
                        >
                          <td className="px-3 py-2">
                            <label className="flex cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleRestoreSheet(item.sheetName)}
                                onClick={(e) => e.stopPropagation()}
                                className="h-3.5 w-3.5 accent-[#092653]"
                              />
                              <span className="font-semibold text-[#092653] dark:text-white">
                                {item.label}
                              </span>
                              <span className="font-mono text-[10px] text-[#64748B] dark:text-slate-400">
                                ({item.sheetName})
                              </span>
                            </label>
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                            {item.rowCount.toLocaleString('id-ID')}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {currentLen.toLocaleString('id-ID')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pilihan Mode Pemulihan */}
            <div className="space-y-2">
              <p className="font-semibold text-[#092653] dark:text-white">Mode Pemulihan</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors ${
                    restoreMode === 'MERGE'
                      ? 'border-[#092653] bg-[#F3F5F9] dark:border-[#D9AA43] dark:bg-slate-800'
                      : 'border-[#E5EAF1] bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'MERGE'}
                    onChange={() => {
                      setRestoreMode('MERGE');
                      setConfirmReplaceChecked(false);
                    }}
                    className="mt-0.5 accent-[#092653]"
                  />
                  <div>
                    <p className="font-bold text-[#092653] dark:text-white">
                      Gabung &amp; Perbarui (Merge / Upsert)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                      Menambahkan data yang belum ada dan memperbarui record ber-ID sama tanpa menghapus data lain di aplikasi.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition-colors ${
                    restoreMode === 'REPLACE'
                      ? 'border-red-500 bg-red-50/60 dark:border-red-500 dark:bg-red-950/30'
                      : 'border-[#E5EAF1] bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'REPLACE'}
                    onChange={() => setRestoreMode('REPLACE')}
                    className="mt-0.5 accent-red-600"
                  />
                  <div>
                    <p className="font-bold text-red-700 dark:text-red-400">
                      Pulihkan Penuh (Replace All)
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      Mengganti seluruh isi tabel yang dipilih agar persis sesuai file backup (termasuk menyinkronkan ke Google Sheets).
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {restoreMode === 'REPLACE' && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[11px] text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                <input
                  type="checkbox"
                  checked={confirmReplaceChecked}
                  onChange={(e) => setConfirmReplaceChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-red-600"
                />
                <span>
                  Saya memahami bahwa mode <strong>Pulihkan Penuh</strong> akan menimpa data saat ini pada{' '}
                  <strong>{selectedRestoreSheets.length} tabel terpilih</strong> sesuai isi berkas backup.
                </span>
              </label>
            )}

            {restoreError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {restoreError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setPreview(null)}
                className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={restoring || selectedRestoreSheets.length === 0}
                onClick={handleApplyRestore}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-5 font-semibold text-white disabled:opacity-50 ${
                  restoreMode === 'REPLACE'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#092653] hover:bg-[#183D6B]'
                }`}
              >
                {restoring ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Memulihkan &amp; Menyinkronkan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-[#D9AA43]" />
                    <span>Terapkan Pemulihan Data</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
