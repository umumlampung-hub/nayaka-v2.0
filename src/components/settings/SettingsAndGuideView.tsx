import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Copy,
  Database,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { Category, Unit } from '../../types/nayaka';
import { isAdmin } from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';

const TEST_CHECKLIST = [
  'Buka aplikasi di browser laptop/HP -> Splash Screen logo NAYAKA muncul lalu masuk Start Screen dengan Footer resmi rata tengah bawah.',
  'Coba tombol Daftar Akun (upload foto profil) -> login sebagai Admin -> masuk menu Kelola User & Audit -> setujui akun baru dan tetapkan role.',
  'Coba fitur Lupa Password di Start Screen -> masukkan email terdaftar -> gunakan 6 digit kode rahasia untuk mengganti password.',
  'Masuk sebagai Sekretaris Kanwil -> buka Rekam Agenda -> buat 2 agenda dengan jam & ruangan/pimpinan yang sama -> pastikan sistem memblokir benturan (<10 detik).',
  'Rekam Agenda dengan lokasi "Virtual / Zoom Meeting" di jam yang sama dengan agenda lain -> pastikan tidak terblokir benturan ruangan fisik.',
  'Rekam Agenda dengan mencentang "Alokasi Mobil Dinas Terintegrasi" -> pastikan record PeminjamanMobil otomatis terbuat berstatus Disetujui.',
  'Masuk sebagai Pegawai -> Ajukan Peminjaman Mobil + Laptop/Kamera multi-hari -> klik tombol WhatsApp ke Admin TURT -> masuk sebagai Pengelola Kendaraan vs Pengelola Peralatan untuk uji pemisahan kewenangan.',
  'Masuk sebagai Pengemudi -> buka Peminjaman sub-tab 3 -> input Odometer Awal, lalu Selesaikan Perjalanan dengan Odometer Akhir & Kendala.',
  'Masuk sebagai Admin -> buka Kelola Data Driver -> tambah/edit driver baru.',
  'Buka Cetak Lembar & PDF -> periksa Kop Surat Kanwil DJPb Lampung, paginasi 20 baris, blok tanda tangan -> klik Ekspor PDF.',
  'Ubah tema Dark Mode & Light Mode di pojok kanan atas dan uji instalasi PWA ke layar utama HP.',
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
    resetDemoData,
    pushToast,
  } = useNayaka();

  const [tab, setTab] = useState<'CONFIG' | 'GUIDE' | 'CHECKLIST'>(
    isAdmin(currentUser) ? 'CONFIG' : 'GUIDE'
  );

  // Settings fields
  const [gasUrl, setGasUrl] = useState(data.settings.gasWebAppUrl);
  const [waName, setWaName] = useState(data.settings.waAdminName);
  const [waPhone, setWaPhone] = useState(data.settings.waAdminPhone);
  const [roomsText, setRoomsText] = useState(data.settings.meetingRooms.join('\n'));
  const [kopTitle, setKopTitle] = useState(data.settings.kopSignatoryTitle);
  const [kopName, setKopName] = useState(data.settings.kopSignatoryName);
  const [kopNip, setKopNip] = useState(data.settings.kopSignatoryNip);

  useEffect(() => {
    setGasUrl(data.settings.gasWebAppUrl);
    setWaName(data.settings.waAdminName);
    setWaPhone(data.settings.waAdminPhone);
    setRoomsText(data.settings.meetingRooms.join('\n'));
    setKopTitle(data.settings.kopSignatoryTitle);
    setKopName(data.settings.kopSignatoryName);
    setKopNip(data.settings.kopSignatoryNip);
  }, [data.settings]);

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
      gasWebAppUrl: gasUrl.trim(),
      waAdminName: waName.trim(),
      waAdminPhone: waPhone.trim(),
      meetingRooms: roomsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      kopSignatoryTitle: kopTitle.trim(),
      kopSignatoryName: kopName.trim(),
      kopSignatoryNip: kopNip.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Pengaturan Sistem, Integrasi Google Sheets & Panduan Setup
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Kelola unit organisasi, kategori agenda, ruangan, koneksi GAS, panduan non-programmer & checklist pengujian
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
          <button
            type="button"
            onClick={() => setTab('GUIDE')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'GUIDE' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Panduan Setup & PWA</span>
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

      {tab === 'CONFIG' && adminAccess && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Form Pengaturan Utama */}
          <form
            onSubmit={handleSaveSettings}
            className="space-y-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Koneksi Google Apps Script, WhatsApp Gateway & Kop PDF
            </h2>

            <div>
              <label className="mb-1 block font-medium">URL Web App Google Apps Script (gas/Code.gs)</label>
              <input
                type="url"
                value={gasUrl}
                onChange={(e) => setGasUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                Kosongkan untuk berjalan penuh di IndexedDB lokal; isi URL Web App GAS agar sinkron otomatis ke Google Spreadsheet & Google Drive.
              </p>
            </div>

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

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF1] pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={resetDemoData}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 px-3.5 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset Data Awal</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => syncNow('both')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653] dark:border-slate-600 dark:text-slate-200"
                >
                  <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Uji Sinkronisasi</span>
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
                Pilih fungsi <code>inisiasiDatabaseLengkap</code> di toolbar atas Apps Script, lalu klik <strong>Jalankan (Run)</strong> dan berikan izin akses Google Sheets & Google Drive. Sistem otomatis membuat 15 tab sheet beserta header & data awal.
              </li>
              <li>
                Klik tombol biru <strong>Terapkan (Deploy) → Deployment Baru</strong>, pilih jenis <strong>Aplikasi Web (Web App)</strong>, set <em>Jalankan sebagai: Saya</em> dan <em>Yang memiliki akses: Siapa saja (Anyone)</em>, lalu klik <strong>Terapkan</strong>.
              </li>
              <li>
                Salin <strong>URL Aplikasi Web</strong> (berakhiran <code>/exec</code>), tempelkan ke kolom <em>URL Web App Google Apps Script</em> di tab <strong>Konfigurasi Admin</strong>, klik <strong>Simpan</strong> lalu <strong>Uji Sinkronisasi</strong>.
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
