import React, { useEffect, useState } from 'react';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Copy,
  Database,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { Category, Unit } from '../../types/nayaka';
import { isAdmin } from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { BackupRestorePanel } from './BackupRestorePanel';

const TEST_CHECKLIST = [
  'Buka aplikasi di browser laptop/HP -> Splash Screen logo NAYAKA muncul lalu masuk Start Screen dengan Footer resmi rata tengah bawah.',
  'Coba tombol Daftar Akun (upload foto profil) -> login sebagai Admin -> masuk menu Kelola User & Audit -> setujui akun baru dan tetapkan role.',
  'Coba fitur Lupa Password di Start Screen -> masukkan email terdaftar -> gunakan 6 digit kode rahasia untuk mengganti password.',
  'Masuk sebagai Sekretaris Kanwil -> buka Rekam Agenda -> buat 2 agenda dengan jam & ruangan/pimpinan yang sama -> pastikan sistem memblokir benturan (<10 detik).',
  'Rekam Agenda dengan lokasi "Virtual / Zoom Meeting" di jam yang sama dengan agenda lain -> pastikan tidak terblokir benturan ruangan fisik.',
  'Rekam Agenda dengan mencentang "Alokasi Mobil Dinas Terintegrasi" -> pastikan record PeminjamanMobil otomatis terbuat berstatus Disetujui.',
  'Masuk sebagai Pegawai -> Ajukan Peminjaman Mobil + Laptop/Kamera multi-hari -> klik tombol WhatsApp ke Admin TURT -> masuk sebagai Pengelola Kendaraan vs Pengelola Peralatan untuk uji pemisahan kewenangan.',
  'Masuk sebagai Admin atau Pengelola Aset & Rumah Tangga -> buka Peminjaman sub-tab 3 (Tugas Driver, Serah Terima & Pemeliharaan), sub-tab 4 (Pengisian BBM), dan sub-tab 5 (Servis, STNK & Efisiensi BBM) -> pastikan peran lain hanya dapat melihat sub-tab 1 & 2.',
  'Masuk sebagai Admin -> buka Kelola Data Driver -> tambah/edit driver baru.',
  'Buka Cetak Lembar & PDF -> periksa Kop Surat Kanwil DJPb Lampung, paginasi 20 baris, blok tanda tangan -> klik Ekspor PDF.',
  'Ubah tema Dark Mode & Light Mode di pojok kanan atas dan uji instalasi PWA ke layar utama HP.',
  'Masuk sebagai Pengelola Keuangan -> pastikan hanya menu Dashboard, Kalender Pimpinan, Analitik Beban Waktu, dan Pengelolaan Keuangan yang tampil -> rekam Rencana & Realisasi Belanja Triwulanan.',
  'Masuk sebagai Pegawai -> buka menu ATK & Rumah Dinas -> ajukan permintaan ATK dan permohonan Rumah Dinas -> masuk sebagai Pengelola Aset (kewenangan ATK/Rumah Dinas/Semua) untuk memproses serah terima & periksa pengurangan stok otomatis.',
  'Masuk sebagai Admin dan Pengelola Dinas Luar dan Cuti -> pastikan menu Manajemen Kehadiran tampil dan dapat diakses, sementara peran lain tidak dapat mengakses menu Manajemen Kehadiran.',
];

export const SettingsAndGuideView: React.FC = () => {
  const {
    currentUser,
    data,
    updateSettings,
    saveCategory,
    deleteCategory,
    saveUnit,
    deleteUnit,
    syncNow,
    isSyncing,
    gasStatus,
    serverAuthActive,
    openReauthModal,
    saveServerGasConfig,
    clearServerGasConfig,
    testServerGasConfig,
    resetDemoData,
    pushToast,
  } = useNayaka();

  const [tab, setTab] = useState<'CONFIG' | 'BACKUP' | 'GUIDE' | 'CHECKLIST'>(
    isAdmin(currentUser) ? 'CONFIG' : 'GUIDE'
  );

  // Server GAS Vault state (URL tersimpan terpusat di server/Env; tidak pernah dikirim ke browser)
  const [newGasUrl, setNewGasUrl] = useState('');
  const [showGasInput, setShowGasInput] = useState(false);
  const [editingServerGas, setEditingServerGas] = useState(false);
  const [adminConfirmPass, setAdminConfirmPass] = useState('');
  const [needAdminPass, setNeedAdminPass] = useState(false);
  const [gasBusy, setGasBusy] = useState(false);
  const [gasError, setGasError] = useState('');

  // Settings fields (tersinkron lintas perangkat)
  const [waName, setWaName] = useState(data.settings.waAdminName);
  const [waPhone, setWaPhone] = useState(data.settings.waAdminPhone);
  const [roomsText, setRoomsText] = useState(data.settings.meetingRooms.join('\n'));
  const [kopTitle, setKopTitle] = useState(data.settings.kopSignatoryTitle);
  const [kopName, setKopName] = useState(data.settings.kopSignatoryName);
  const [kopNip, setKopNip] = useState(data.settings.kopSignatoryNip);
  const [secondarySpreadsheetId, setSecondarySpreadsheetId] = useState(
    data.settings.secondarySpreadsheetId || ''
  );

  useEffect(() => {
    setWaName(data.settings.waAdminName);
    setWaPhone(data.settings.waAdminPhone);
    setRoomsText(data.settings.meetingRooms.join('\n'));
    setKopTitle(data.settings.kopSignatoryTitle);
    setKopName(data.settings.kopSignatoryName);
    setKopNip(data.settings.kopSignatoryNip);
    setSecondarySpreadsheetId(data.settings.secondarySpreadsheetId || '');
  }, [data.settings]);

  useEffect(() => {
    if (serverAuthActive) {
      setGasError('');
    }
  }, [serverAuthActive]);

  // Modal Rekam / Ubah / Hapus Kategori Kegiatan
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState('#092653');
  const [catActive, setCatActive] = useState(true);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [catError, setCatError] = useState('');

  // Modal Rekam / Ubah / Hapus Struktur Organisasi & Pimpinan
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [unitKode, setUnitKode] = useState('');
  const [unitNama, setUnitNama] = useState('');
  const [unitPimpinan, setUnitPimpinan] = useState('');
  const [unitActive, setUnitActive] = useState(true);
  const [deletingUnit, setDeletingUnit] = useState<Unit | null>(null);
  const [unitError, setUnitError] = useState('');

  // Checklist state
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  const adminAccess = isAdmin(currentUser);

  const openCreateCategoryModal = () => {
    if (!adminAccess) return;
    setEditingCategory(null);
    setCatName('');
    setCatColor('#092653');
    setCatActive(true);
    setCatError('');
    setCatModalOpen(true);
  };

  const openEditCategoryModal = (cat: Category) => {
    if (!adminAccess) return;
    setEditingCategory(cat);
    setCatName(cat.nama);
    setCatColor(cat.warna || '#092653');
    setCatActive(cat.isActive);
    setCatError('');
    setCatModalOpen(true);
  };

  const handleSubmitCategoryModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAccess) return;
    if (!catName.trim()) {
      setCatError('Nama kategori wajib diisi.');
      return;
    }
    await saveCategory({
      id: editingCategory?.id,
      nama: catName.trim(),
      warna: catColor,
      isActive: catActive,
    });
    setCatModalOpen(false);
  };

  const handleConfirmDeleteCategory = async () => {
    if (!adminAccess || !deletingCategory) return;
    setCatError('');
    const res = await deleteCategory(deletingCategory.id);
    if (!res.ok) {
      setCatError(res.error || 'Gagal menghapus kategori.');
      return;
    }
    setDeletingCategory(null);
  };

  const openCreateUnitModal = () => {
    if (!adminAccess) return;
    setEditingUnit(null);
    setUnitKode('');
    setUnitNama('');
    setUnitPimpinan('');
    setUnitActive(true);
    setUnitError('');
    setUnitModalOpen(true);
  };

  const openEditUnitModal = (unit: Unit) => {
    if (!adminAccess) return;
    setEditingUnit(unit);
    setUnitKode(unit.kode);
    setUnitNama(unit.nama);
    setUnitPimpinan(unit.namaPimpinan);
    setUnitActive(unit.isActive);
    setUnitError('');
    setUnitModalOpen(true);
  };

  const handleSubmitUnitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAccess) return;
    if (!unitKode.trim() || !unitNama.trim()) {
      setUnitError('Kode dan nama unit wajib diisi.');
      return;
    }
    await saveUnit({
      id: editingUnit?.id,
      kode: unitKode.trim().toUpperCase(),
      nama: unitNama.trim(),
      namaPimpinan: unitPimpinan.trim() || `Kepala ${unitNama.trim()}`,
      isActive: unitActive,
    });
    setUnitModalOpen(false);
  };

  const handleConfirmDeleteUnit = async () => {
    if (!adminAccess || !deletingUnit) return;
    setUnitError('');
    const res = await deleteUnit(deletingUnit.id);
    if (!res.ok) {
      setUnitError(res.error || 'Gagal menghapus unit organisasi.');
      return;
    }
    setDeletingUnit(null);
  };

  if (!adminAccess) {
    return (
      <div className="rounded-2xl border border-[#E5EAF1] bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        Halaman Pengaturan &amp; Panduan ini khusus untuk Administrator.
      </div>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      gasWebAppUrl: '',
      waAdminName: waName.trim(),
      waAdminPhone: waPhone.trim(),
      meetingRooms: roomsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      kopSignatoryTitle: kopTitle.trim(),
      kopSignatoryName: kopName.trim(),
      kopSignatoryNip: kopNip.trim(),
      secondarySpreadsheetId: secondarySpreadsheetId.trim(),
    });
  };

  const handleSaveServerGas = async (e: React.FormEvent) => {
    e.preventDefault();
    setGasError('');
    if (!newGasUrl.trim()) {
      setGasError('Masukkan URL Web App GAS terlebih dahulu.');
      return;
    }
    setGasBusy(true);
    try {
      const res = await saveServerGasConfig(
        newGasUrl.trim(),
        adminConfirmPass
          ? { adminUsername: currentUser?.username || 'admin', adminPassword: adminConfirmPass }
          : undefined
      );
      if (!res.ok) {
        if (res.requireAdminPassword) {
          setNeedAdminPass(true);
        }
        setGasError(res.error || 'Gagal menyimpan URL GAS ke server.');
        return;
      }
      setNewGasUrl('');
      setAdminConfirmPass('');
      setNeedAdminPass(false);
      setEditingServerGas(false);
    } finally {
      setGasBusy(false);
    }
  };

  const handleDeleteServerGas = async () => {
    setGasError('');
    setGasBusy(true);
    try {
      const res = await clearServerGasConfig();
      if (!res.ok) {
        setGasError(res.error || 'Gagal menghapus konfigurasi GAS server.');
      }
    } finally {
      setGasBusy(false);
    }
  };

  const handleTestServerGas = async () => {
    setGasError('');
    setGasBusy(true);
    try {
      const res = await testServerGasConfig();
      if (!res.ok && !res.authRequired) {
        setGasError(res.error || 'Uji koneksi GAS gagal.');
      }
    } finally {
      setGasBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Pengaturan Sistem, Integrasi Google Sheets & Panduan Setup
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Kelola unit organisasi, kategori agenda, ruangan, brankas URL GAS terpusat di server, panduan & checklist
          </p>
        </div>

        <div className="flex flex-wrap rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
          {adminAccess && (
            <button
              type="button"
              onClick={() => setTab('CONFIG')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === 'CONFIG' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>Konfigurasi Admin</span>
            </button>
          )}
          {adminAccess && (
            <button
              type="button"
              onClick={() => setTab('BACKUP')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === 'BACKUP' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Backup &amp; Pemulihan</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('GUIDE')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'GUIDE' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Panduan Setup &amp; PWA</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('CHECKLIST')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'CHECKLIST' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            <span>Checklist Pengujian</span>
          </button>
        </div>
      </div>

      {tab === 'BACKUP' && adminAccess && <BackupRestorePanel />}

      {tab === 'CONFIG' && adminAccess && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Brankas Koneksi GAS Terpusat di Server */}
            <div className="space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#092653] text-[#D9AA43]">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                      Sinkronisasi Terpusat Lintas Browser &amp; HP PWA
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                      Google Sheets menjadi sumber data tunggal (Single Source of Truth) tanpa penyimpanan lokal browser. Pegawai &amp; tamu otomatis mendapat data terbaru tanpa perlu verifikasi Admin.
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    gasStatus.configured
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                  }`}
                >
                  {gasStatus.configured ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {gasStatus.source === 'env'
                          ? 'Aktif Permanen (Env Server)'
                          : gasStatus.source === 'static'
                          ? 'Terhubung Langsung ke GAS'
                          : 'Aktif di Server (Semua Perangkat)'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        {gasStatus.backendAvailable ? 'Mode Cache Server Bersama' : 'Mode Preview Statis'}
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/50">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-slate-400">Status Endpoint</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-[#092653] dark:text-white">
                    {gasStatus.configured ? gasStatus.maskedUrl : 'Belum dihubungkan ke GAS'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-slate-400">Versi Sinkronisasi Live</p>
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#092653] dark:text-white">
                    {gasStatus.backendAvailable
                      ? `v${gasStatus.version} · Single Source of Truth GAS`
                      : 'Mode Statis (Langsung ke GAS)'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#64748B] dark:text-slate-400">Sinkronisasi Terakhir</p>
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#092653] dark:text-white">
                    {gasStatus.lastSyncedAt
                      ? new Date(gasStatus.lastSyncedAt).toLocaleString('id-ID')
                      : gasStatus.backendAvailable
                      ? 'Sinkronisasi server aktif'
                      : 'Belum disinkronkan'}
                  </p>
                </div>
              </div>

              {!gasStatus.backendAvailable && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  <span className="font-semibold text-[#092653] dark:text-white">Info Host Statis:</span>{' '}
                  Tautan preview statis ini tidak menjalankan server Node.js/API sehingga brankas server tidak tersedia di sini. Untuk sinkronisasi terpusat lintas browser &amp; HP PWA tanpa input ulang URL, deploy dengan API backend (mis. Vercel dengan Environment Variable GAS_WEB_APP_URL). Pada preview statis ini, Anda tetap dapat menempelkan URL Web App GAS di bawah untuk membaca &amp; menulis langsung ke Google Sheets.
                </div>
              )}

              {gasStatus.backendAvailable && !serverAuthActive && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">Verifikasi admin diperlukan untuk mengelola URL GAS</p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      Pegawai biasa tetap dapat menarik data terbaru &amp; menyimpan perubahan langsung ke Google Sheets. Verifikasi ini hanya untuk mengubah atau menguji konfigurasi URL GAS di server.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openReauthModal(
                        'Masukkan password akun Administrator untuk mengaktifkan sesi server & menguji koneksi GAS.',
                        'test-gas'
                      )
                    }
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#092653] px-3 text-[11px] font-semibold text-white hover:bg-[#183D6B]"
                  >
                    <Lock className="h-3 w-3 text-[#D9AA43]" />
                    <span>Verifikasi Sesi Admin</span>
                  </button>
                </div>
              )}

              {gasError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {gasError}
                </div>
              )}

              {gasStatus.configured && !editingServerGas ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    {gasStatus.lockedByEnv
                      ? 'Terkunci oleh variabel lingkungan GAS_WEB_APP_URL di server (aman dari perubahan browser & restart container).'
                      : 'Tips permanen: Set GAS_WEB_APP_URL di Environment/Secrets server agar tetap tersimpan walau server di-restart.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={gasBusy || isSyncing}
                      onClick={handleTestServerGas}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#092653] px-3.5 font-semibold text-[#092653] hover:bg-[#F3F5F9] disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${gasBusy ? 'animate-spin' : ''}`} />
                      <span>Uji &amp; Tarik Data GAS</span>
                    </button>
                    {!gasStatus.lockedByEnv && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingServerGas(true);
                            setGasError('');
                          }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-3 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          <Pencil className="h-3.5 w-3.5 text-[#D9AA43]" />
                          <span>Ganti URL</span>
                        </button>
                        <button
                          type="button"
                          disabled={gasBusy}
                          onClick={handleDeleteServerGas}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-200 px-3 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Putuskan</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                !gasStatus.lockedByEnv && (
                  <form onSubmit={handleSaveServerGas} className="space-y-3">
                    <div>
                      <label className="mb-1 block font-medium">
                        Tempel URL Web App Google Apps Script (hanya dikirim sekali ke brankas server)
                      </label>
                      <div className="relative">
                        <input
                          type={showGasInput ? 'url' : 'password'}
                          value={newGasUrl}
                          onChange={(e) => setNewGasUrl(e.target.value)}
                          placeholder="https://script.google.com/macros/s/.../exec"
                          autoComplete="off"
                          className="h-10 w-full rounded-xl border border-[#E5EAF1] pl-3 pr-10 font-mono dark:border-slate-700 dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => setShowGasInput((s) => !s)}
                          aria-label={showGasInput ? 'Sembunyikan URL' : 'Tampilkan URL'}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {showGasInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {((gasStatus.backendAvailable && !serverAuthActive) || needAdminPass) && (
                      <div>
                        <label className="mb-1 block font-medium text-amber-800 dark:text-amber-300">
                          Konfirmasi Password Administrator (diperlukan karena Anda masuk via mode pratinjau peran / sesi baru)
                        </label>
                        <input
                          type="password"
                          value={adminConfirmPass}
                          onChange={(e) => setAdminConfirmPass(e.target.value)}
                          placeholder="Masukkan password akun Administrator..."
                          className="h-10 w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 dark:border-amber-800 dark:bg-slate-800"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {editingServerGas && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingServerGas(false);
                            setNewGasUrl('');
                            setGasError('');
                          }}
                          className="h-9 rounded-xl border border-[#E5EAF1] px-3.5 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          Batal
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={gasBusy}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
                      >
                        <Lock className="h-3.5 w-3.5 text-[#D9AA43]" />
                        <span>{gasBusy ? 'Menyimpan & Menguji...' : 'Simpan Aman ke Server & Sinkronkan'}</span>
                      </button>
                    </div>
                  </form>
                )
              )}
            </div>

            {/* Form Pengaturan Utama */}
            <form
              onSubmit={handleSaveSettings}
              className="space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                WhatsApp Gateway, Ruang Rapat &amp; Penandatangan Kop PDF
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Pengaturan di bawah ini otomatis tersinkronisasi ke seluruh browser dan perangkat HP PWA pegawai.
              </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium">Nama Admin TURT (WhatsApp)</label>
                <input
                  type="text"
                  value={waName}
                  onChange={(e) => setWaName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">No. WhatsApp Admin TURT</label>
                <input
                  type="tel"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="6281270001234"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium">Daftar Ruang Rapat Standar (1 baris per ruangan)</label>
              <textarea
                rows={4}
                value={roomsText}
                onChange={(e) => setRoomsText(e.target.value)}
                className="w-full rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-medium">Jabatan Penandatangan PDF</label>
                <input
                  type="text"
                  value={kopTitle}
                  onChange={(e) => setKopTitle(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Nama Penandatangan</label>
                <input
                  type="text"
                  value={kopName}
                  onChange={(e) => setKopName(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">NIP</label>
                <input
                  type="text"
                  value={kopNip}
                  onChange={(e) => setKopNip(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <label className="mb-1 block font-semibold text-[#092653] dark:text-white">
                ID atau URL Spreadsheet Kedua — Keuangan, ATK &amp; Rumah Dinas (Opsi A · Opsional)
              </label>
              <input
                type="text"
                value={secondarySpreadsheetId}
                onChange={(e) => setSecondarySpreadsheetId(e.target.value)}
                placeholder="Tempel URL lengkap Google Sheets ke-2 atau Spreadsheet ID-nya..."
                className="h-9 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
                Melalui 1 Web App GAS yang sama, 6 tab Keuangan, ATK, dan Rumah Dinas otomatis disimpan terpisah ke Spreadsheet ke-2 saat kolom ini diisi. Jika dikosongkan, sistem menyimpannya ke Spreadsheet utama.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF1] pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={resetDemoData}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 px-3.5 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{gasStatus.configured || gasStatus.backendAvailable ? 'Muat Ulang dari GAS' : 'Reset Data Awal'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => syncNow('pull', { forcePull: true })}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653] dark:border-slate-600 dark:text-slate-200"
                >
                  <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Sinkronkan Sekarang</span>
                </button>
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B]"
                >
                  <Save className="h-4 w-4 text-[#D9AA43]" />
                  <span>Simpan Konfigurasi</span>
                </button>
              </div>
            </div>
          </form>

            {/* Pintasan Cepat Backup Periodik */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#092653] text-[#D9AA43]">
                  <Archive className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                    Pencadangan &amp; Pemulihan Data (Excel / CSV / JSON)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                    Unduh arsip cadangan periodik seluruh 22 tabel aplikasi atau unggah kembali berkas backup untuk pemulihan data.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('BACKUP')}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#092653] px-4 font-semibold text-white hover:bg-[#183D6B]"
              >
                <Archive className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Buka Backup &amp; Pemulihan</span>
              </button>
            </div>
          </div>

          {/* Manajemen Dinamis Kategori & Unit Organisasi */}
          <div className="space-y-6 lg:col-span-5">
            {/* Pengkategorian Kegiatan */}
            <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                    Pengkategorian Kegiatan
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    {data.categories.length} kategori terdaftar
                  </p>
                </div>
                {adminAccess && (
                  <button
                    type="button"
                    onClick={openCreateCategoryModal}
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#092653] px-3 font-semibold text-white transition-colors hover:bg-[#183D6B]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                    <span>Rekam</span>
                  </button>
                )}
              </div>

              <div className="mt-3 divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {data.categories.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-xs" style={{ backgroundColor: c.warna }} />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">{c.nama}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => saveCategory({ ...c, isActive: !c.isActive })}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                          c.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {c.isActive ? 'Aktif' : 'Nonaktif'}
                      </button>
                      {adminAccess && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditCategoryModal(c)}
                            title={`Ubah ${c.nama}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 text-[11px] font-semibold text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Pencil className="h-3 w-3 text-[#D9AA43]" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            disabled={data.categories.length <= 1}
                            onClick={() => {
                              setCatError('');
                              setDeletingCategory(c);
                            }}
                            title={`Hapus ${c.nama}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-white px-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Hapus</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Struktur Organisasi & Pimpinan */}
            <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                    Struktur Organisasi &amp; Pimpinan
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    {data.units.length} unit organisasi terdaftar
                  </p>
                </div>
                {adminAccess && (
                  <button
                    type="button"
                    onClick={openCreateUnitModal}
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#092653] px-3 font-semibold text-white transition-colors hover:bg-[#183D6B]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                    <span>Rekam</span>
                  </button>
                )}
              </div>

              <div className="mt-3 divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {data.units.map((u) => (
                  <div key={u.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">
                        {u.kode} · {u.nama}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{u.namaPimpinan}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => saveUnit({ ...u, isActive: !u.isActive })}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                          u.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {u.isActive ? 'Aktif' : 'Nonaktif'}
                      </button>
                      {adminAccess && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditUnitModal(u)}
                            title={`Ubah ${u.nama}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 text-[11px] font-semibold text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Pencil className="h-3 w-3 text-[#D9AA43]" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            disabled={data.units.length <= 1}
                            onClick={() => {
                              setUnitError('');
                              setDeletingUnit(u);
                            }}
                            title={`Hapus ${u.nama}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-white px-2 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Hapus</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'GUIDE' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-6 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Langkah 1–3: Menghubungkan ke Google Spreadsheet & Google Drive
            </h2>
            <ol className="list-inside list-decimal space-y-2.5 text-slate-700 dark:text-slate-300">
              <li>
                Buka <strong>Google Drive</strong> Anda lalu buat <strong>Google Spreadsheet</strong> baru (misalnya beri nama <em>Database NAYAKA Lampung</em>).
              </li>
              <li>
                Pada Spreadsheet tersebut, klik menu <strong>Ekstensi → Apps Script</strong>.
              </li>
              <li>
                Hapus isi bawaan pada editor <code>Code.gs</code>, lalu salin seluruh isi berkas <code>gas/Code.gs</code> dari proyek ini ke dalam editor Apps Script dan simpan (Ctrl+S).
              </li>
              <li>
                Pilih fungsi <code>inisiasiDatabaseLengkap</code> di toolbar atas Apps Script, lalu klik <strong>Jalankan (Run)</strong> dan berikan izin akses Google Sheets &amp; Google Drive. Sistem otomatis menyiapkan 16 tab inti di Spreadsheet utama (atau sekaligus 6 tab Keuangan, ATK &amp; Rumah Dinas pada Spreadsheet ke-2 bila ID-nya sudah diisi).
              </li>
              <li>
                <strong>(Opsional · Arsitektur 2 Spreadsheet Opsi A):</strong> Buat 1 Google Spreadsheet kedua untuk menampung data <em>Pengelolaan Keuangan, ATK &amp; Rumah Dinas</em>, salin URL/ID-nya, lalu tempel pada kolom <strong>Spreadsheet Kedua</strong> di tab <strong>Konfigurasi Admin</strong> (atau langsung di konstanta <code>SECONDARY_SPREADSHEET_ID</code> pada <code>Code.gs</code>) — tidak perlu membuat Web App GAS kedua.
              </li>
              <li>
                Klik tombol biru <strong>Terapkan (Deploy) → Deployment Baru</strong>, pilih jenis <strong>Aplikasi Web (Web App)</strong>, set <em>Jalankan sebagai: Saya</em> dan <em>Yang memiliki akses: Siapa saja (Anyone)</em>, lalu klik <strong>Terapkan</strong>.
              </li>
              <li>
                Salin <strong>URL Aplikasi Web</strong> (berakhiran <code>/exec</code>), tempelkan <strong>cukup 1 kali</strong> ke panel <em>Sinkronisasi Terpusat Lintas Browser &amp; HP PWA</em> di tab <strong>Konfigurasi Admin</strong> (atau simpan sebagai Environment Variable <code>GAS_WEB_APP_URL</code> di server). URL dijaga tetap rahasia di server sehingga tidak perlu diatur ulang di browser lain maupun HP PWA.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText('Fungsi inisiasiDatabaseLengkap() tersedia di file gas/Code.gs proyek NAYAKA.');
                pushToast({
                  title: 'File gas/Code.gs Siap Dipakai',
                  message: 'Buka berkas /gas/Code.gs di repositori proyek Anda untuk menyalin kode lengkapnya ke Apps Script.',
                  variant: 'info',
                });
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 font-semibold text-white"
            >
              <Copy className="h-3.5 w-3.5 text-[#D9AA43]" />
              <span>Lihat Petunjuk Salin gas/Code.gs</span>
            </button>
          </div>

          <div className="space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-6 text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#D9AA43]" />
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Langkah 4: Memasang NAYAKA ke Layar Utama HP (PWA) & Deploy Vercel
              </h2>
            </div>
            <div className="space-y-2.5 text-slate-700 dark:text-slate-300">
              <p className="font-semibold text-[#092653] dark:text-[#D9AA43]">A. Memasang di HP Android (Chrome)</p>
              <ol className="list-inside list-decimal space-y-1">
                <li>Buka tautan aplikasi NAYAKA menggunakan Google Chrome di HP Android.</li>
                <li>Ketuk tombol <strong>Pasang Aplikasi</strong> di bar atas aplikasi, atau ketuk menu titik tiga (⋮) Chrome → <strong>Tambahkan ke layar utama / Instal aplikasi</strong>.</li>
                <li>Ikon resmi NAYAKA akan muncul di layar utama HP dan berjalan layar penuh tanpa bilah browser.</li>
              </ol>

              <p className="pt-2 font-semibold text-[#092653] dark:text-[#D9AA43]">B. Memasang di iPhone / iPad (Safari)</p>
              <ol className="list-inside list-decimal space-y-1">
                <li>Buka tautan NAYAKA di browser Safari iOS.</li>
                <li>Ketuk ikon <strong>Bagikan (Share)</strong> di bagian bawah layar.</li>
                <li>Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong> → ketuk <strong>Tambah</strong>.</li>
              </ol>

              <p className="pt-2 font-semibold text-[#092653] dark:text-[#D9AA43]">C. Deploy Gratis ke Vercel</p>
              <ol className="list-inside list-decimal space-y-1">
                <li>Unggah kode proyek ke GitHub, hubungkan ke akun Vercel gratis (Hobby Plan).</li>
                <li>Framework preset terdeteksi otomatis sebagai <strong>Vite</strong> (Build Command: <code>npm run build</code>, Output Directory: <code>dist</code>).</li>
                <li>Klik <strong>Deploy</strong> — URL HTTPS langsung aktif dan siap diakses seluruh pegawai.</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {tab === 'CHECKLIST' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
            Checklist Pengujian End-to-End NAYAKA v2.0
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Centang setiap skenario berikut untuk memastikan seluruh alur peran, anti-bentrok, WhatsApp, PDF, dan PWA berjalan lancar.
          </p>
          <div className="mt-4 space-y-2.5">
            {TEST_CHECKLIST.map((item, idx) => {
              const done = !!checkedItems[idx];
              return (
                <label
                  key={idx}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-xs transition-colors ${
                    done
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200'
                      : 'border-[#E5EAF1] bg-white text-slate-700 hover:bg-[#F8FAFC] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={(e) => setCheckedItems((p) => ({ ...p, [idx]: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 accent-[#092653]"
                  />
                  <span className={done ? 'line-through opacity-80' : ''}>
                    <strong className="font-mono">{String(idx + 1).padStart(2, '0')}.</strong> {item}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Rekam / Ubah Pengkategorian Kegiatan (Khusus Administrator) */}
      {adminAccess && (
        <ModalShell
          isOpen={catModalOpen}
          onClose={() => setCatModalOpen(false)}
          title={editingCategory ? 'Ubah Kategori Kegiatan' : 'Rekam Kategori Kegiatan'}
          subtitle="Pengaturan kategori agenda & warna label kalender"
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleSubmitCategoryModal} className="space-y-4 text-xs">
            {catError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {catError}
              </div>
            )}
            <div>
              <label className="mb-1 block font-medium">Nama Kategori *</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Contoh: Rapat Koordinasi"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium">Warna Label</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded-xl border border-[#E5EAF1]"
                  />
                  <span className="font-mono text-[11px] uppercase text-slate-600 dark:text-slate-300">
                    {catColor}
                  </span>
                </div>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={catActive}
                    onChange={(e) => setCatActive(e.target.checked)}
                    className="h-4 w-4 accent-[#092653]"
                  />
                  <span>Status Aktif</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B]"
              >
                {editingCategory ? 'Simpan Perubahan' : 'Rekam Kategori'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal Konfirmasi Hapus Kategori Kegiatan (Khusus Administrator) */}
      {adminAccess && (
        <ModalShell
          isOpen={!!deletingCategory}
          onClose={() => setDeletingCategory(null)}
          title="Hapus Kategori Kegiatan"
          maxWidthClass="max-w-md"
        >
          {deletingCategory && (
            <div className="space-y-4 text-xs">
              {catError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {catError}
                </div>
              )}
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-slate-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-slate-200">
                <p>
                  Hapus kategori kegiatan{' '}
                  <strong className="text-[#092653] dark:text-white">{deletingCategory.nama}</strong>?
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Digunakan pada {data.agendas.filter((a) => a.kategoriId === deletingCategory.id).length} agenda tercatat.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingCategory(null)}
                  className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteCategory}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-4 font-semibold text-white hover:bg-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Ya, Hapus</span>
                </button>
              </div>
            </div>
          )}
        </ModalShell>
      )}

      {/* Modal Rekam / Ubah Struktur Organisasi & Pimpinan (Khusus Administrator) */}
      {adminAccess && (
        <ModalShell
          isOpen={unitModalOpen}
          onClose={() => setUnitModalOpen(false)}
          title={editingUnit ? 'Ubah Struktur Organisasi & Pimpinan' : 'Rekam Struktur Organisasi & Pimpinan'}
          subtitle="Pengaturan unit bagian/bidang beserta nama pimpinan"
          maxWidthClass="max-w-md"
        >
          <form onSubmit={handleSubmitUnitModal} className="space-y-4 text-xs">
            {unitError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {unitError}
              </div>
            )}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block font-medium">Kode Unit *</label>
                <input
                  type="text"
                  required
                  value={unitKode}
                  onChange={(e) => setUnitKode(e.target.value)}
                  placeholder="UMUM"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 uppercase dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block font-medium">Nama Unit / Bidang *</label>
                <input
                  type="text"
                  required
                  value={unitNama}
                  onChange={(e) => setUnitNama(e.target.value)}
                  placeholder="Bagian Umum / Bidang PPA I"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium">Nama Pimpinan Unit</label>
              <input
                type="text"
                value={unitPimpinan}
                onChange={(e) => setUnitPimpinan(e.target.value)}
                placeholder="Nama lengkap Kepala Bagian/Bidang..."
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={unitActive}
                onChange={(e) => setUnitActive(e.target.checked)}
                className="h-4 w-4 accent-[#092653]"
              />
              <span>Status Aktif</span>
            </label>
            <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setUnitModalOpen(false)}
                className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B]"
              >
                {editingUnit ? 'Simpan Perubahan' : 'Rekam Unit'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal Konfirmasi Hapus Struktur Organisasi & Pimpinan (Khusus Administrator) */}
      {adminAccess && (
        <ModalShell
          isOpen={!!deletingUnit}
          onClose={() => setDeletingUnit(null)}
          title="Hapus Unit Organisasi"
          maxWidthClass="max-w-md"
        >
          {deletingUnit && (
            <div className="space-y-4 text-xs">
              {unitError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {unitError}
                </div>
              )}
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-slate-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-slate-200">
                <p>
                  Hapus unit organisasi{' '}
                  <strong className="text-[#092653] dark:text-white">
                    {deletingUnit.kode} · {deletingUnit.nama}
                  </strong>
                  ?
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Terkait dengan {data.users.filter((u) => u.unitId === deletingUnit.id).length} pengguna dan{' '}
                  {data.agendas.filter((a) => a.unitId === deletingUnit.id).length} agenda.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingUnit(null)}
                  className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteUnit}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-4 font-semibold text-white hover:bg-red-700"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Ya, Hapus</span>
                </button>
              </div>
            </div>
          )}
        </ModalShell>
      )}
    </div>
  );
};
