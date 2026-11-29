import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Home,
  KeyRound,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import {
  ASSET_AUTHORITY_LABELS,
  ATK_CATEGORY_LABELS,
  AtkCategory,
  AtkItem,
  AtkRequest,
  AtkRequestLine,
  OfficialResidence,
  RESIDENCE_GRADE_LABELS,
  RESIDENCE_REQUEST_TYPE_LABELS,
  ResidenceGrade,
  ResidenceRequest,
  ResidenceRequestType,
  ResidenceStatus,
} from '../../types/nayaka';
import { formatTanggalId, todayWib } from '../../utils/dateWib';
import { canManageAtk, canManageResidence } from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';

const ATK_STATUS_STYLE: Record<AtkRequest['status'], string> = {
  MENUNGGU: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300',
  DISETUJUI: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300',
  SELESAI: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300',
  DITOLAK: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300',
  DIBATALKAN: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
};

const RUMDIN_STATUS_STYLE: Record<ResidenceRequest['status'], string> = {
  MENUNGGU: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300',
  DISETUJUI: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300',
  PROSES: 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300',
  SELESAI: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300',
  DITOLAK: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300',
  DIBATALKAN: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
};

export const AtkAndResidenceView: React.FC = () => {
  const {
    currentUser,
    data,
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
  } = useNayaka();

  const manageAtk = canManageAtk(currentUser);
  const manageRumdin = canManageResidence(currentUser);

  const [tab, setTab] = useState<'ATK_REQ' | 'ATK_STOK' | 'RUMDIN_UNIT' | 'RUMDIN_REQ'>('ATK_REQ');
  const [searchQuery, setSearchQuery] = useState('');
  const [atkCatFilter, setAtkCatFilter] = useState<string>('ALL');

  // Modal Pengajuan ATK
  const [atkReqModalOpen, setAtkReqModalOpen] = useState(false);
  const [atkReqTanggal, setAtkReqTanggal] = useState(todayWib());
  const [atkReqKeperluan, setAtkReqKeperluan] = useState('');
  const [atkReqLines, setAtkReqLines] = useState<Array<{ itemId: string; qty: number }>>([]);
  const [atkReqError, setAtkReqError] = useState('');
  const [atkReqBusy, setAtkReqBusy] = useState(false);

  // Modal Master Item ATK
  const [atkItemModalOpen, setAtkItemModalOpen] = useState(false);
  const [editingAtkItem, setEditingAtkItem] = useState<AtkItem | null>(null);
  const [itemKode, setItemKode] = useState('');
  const [itemNama, setItemNama] = useState('');
  const [itemKat, setItemKat] = useState<AtkCategory>('ALAT_TULIS');
  const [itemSatuan, setItemSatuan] = useState('Rim');
  const [itemStok, setItemStok] = useState<number>(0);
  const [itemMin, setItemMin] = useState<number>(5);
  const [itemKet, setItemKet] = useState('');
  const [itemBusy, setItemBusy] = useState(false);
  const [itemError, setItemError] = useState('');

  // Modal Proses / Serahkan ATK
  const [decideAtkTarget, setDecideAtkTarget] = useState<AtkRequest | null>(null);
  const [atkApproveQtyMap, setAtkApproveQtyMap] = useState<Record<string, number>>({});
  const [atkDecisionNote, setAtkDecisionNote] = useState('');

  // Modal Master Rumah Dinas
  const [resModalOpen, setResModalOpen] = useState(false);
  const [editingRes, setEditingRes] = useState<OfficialResidence | null>(null);
  const [resKode, setResKode] = useState('');
  const [resNama, setResNama] = useState('');
  const [resAlamat, setResAlamat] = useState('');
  const [resGol, setResGol] = useState<ResidenceGrade>('GOL_II');
  const [resKamar, setResKamar] = useState<number>(3);
  const [resKondisi, setResKondisi] = useState<OfficialResidence['kondisi']>('BAIK');
  const [resStatus, setResStatus] = useState<ResidenceStatus>('TERSEDIA');
  const [resPenghuniId, setResPenghuniId] = useState('');
  const [resCatatan, setResCatatan] = useState('');
  const [resBusy, setResBusy] = useState(false);
  const [resError, setResError] = useState('');

  // Modal Ajukan Permohonan Rumah Dinas
  const [resReqModalOpen, setResReqModalOpen] = useState(false);
  const [rrJenis, setRrJenis] = useState<ResidenceRequestType>('PENEMPATAN');
  const [rrResidenceId, setRrResidenceId] = useState('');
  const [rrTanggal, setRrTanggal] = useState(todayWib());
  const [rrAlasan, setRrAlasan] = useState('');
  const [rrBiaya, setRrBiaya] = useState<string>('');
  const [rrError, setRrError] = useState('');
  const [rrBusy, setRrBusy] = useState(false);

  // Modal Tindak Lanjut Rumah Dinas
  const [decideResTarget, setDecideResTarget] = useState<ResidenceRequest | null>(null);
  const [decideResUnitId, setDecideResUnitId] = useState('');
  const [decideResNote, setDecideResNote] = useState('');

  const pendingAtkCount = useMemo(
    () => data.atkRequests.filter((r) => r.status === 'MENUNGGU' || r.status === 'DISETUJUI').length,
    [data.atkRequests]
  );

  const pendingResCount = useMemo(
    () => data.residenceRequests.filter((r) => r.status === 'MENUNGGU' || r.status === 'PROSES').length,
    [data.residenceRequests]
  );

  const lowStockCount = useMemo(
    () => data.atkItems.filter((i) => i.stokTersedia <= i.stokMinimum).length,
    [data.atkItems]
  );

  const filteredAtkItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.atkItems.filter((it) => {
      if (atkCatFilter !== 'ALL' && it.kategori !== atkCatFilter) return false;
      if (!q) return true;
      return it.nama.toLowerCase().includes(q) || it.kode.toLowerCase().includes(q);
    });
  }, [atkCatFilter, data.atkItems, searchQuery]);

  const filteredAtkRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.atkRequests.filter((req) => {
      if (!manageAtk && req.pemohonId !== currentUser?.id && req.unitId !== currentUser?.unitId) {
        return false;
      }
      if (!q) return true;
      const pemohon = data.users.find((u) => u.id === req.pemohonId)?.nama.toLowerCase() || '';
      const unit = data.units.find((u) => u.id === req.unitId)?.nama.toLowerCase() || '';
      return req.keperluan.toLowerCase().includes(q) || pemohon.includes(q) || unit.includes(q);
    });
  }, [currentUser?.id, currentUser?.unitId, data.atkRequests, data.units, data.users, manageAtk, searchQuery]);

  const filteredResidences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.officialResidences.filter((res) => {
      if (!q) return true;
      return (
        res.kode.toLowerCase().includes(q) ||
        res.namaUnit.toLowerCase().includes(q) ||
        res.alamat.toLowerCase().includes(q) ||
        (res.penghuniNama || '').toLowerCase().includes(q)
      );
    });
  }, [data.officialResidences, searchQuery]);

  const filteredResRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.residenceRequests.filter((req) => {
      if (!manageRumdin && req.pemohonId !== currentUser?.id && req.unitId !== currentUser?.unitId) {
        return false;
      }
      if (!q) return true;
      const pemohon = data.users.find((u) => u.id === req.pemohonId)?.nama.toLowerCase() || '';
      const unitRes = data.officialResidences.find((r) => r.id === req.residenceId)?.namaUnit.toLowerCase() || '';
      return req.alasanAtauKeluhan.toLowerCase().includes(q) || pemohon.includes(q) || unitRes.includes(q);
    });
  }, [currentUser?.id, currentUser?.unitId, data.officialResidences, data.residenceRequests, data.users, manageRumdin, searchQuery]);

  // Handlers
  const openAtkRequestModal = () => {
    setAtkReqTanggal(todayWib());
    setAtkReqKeperluan('');
    setAtkReqLines(data.atkItems[0] ? [{ itemId: data.atkItems[0].id, qty: 1 }] : []);
    setAtkReqError('');
    setAtkReqModalOpen(true);
  };

  const handleSubmitAtkRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAtkReqError('');
    const lines: AtkRequestLine[] = [];
    for (const line of atkReqLines) {
      const inv = data.atkItems.find((i) => i.id === line.itemId);
      if (!inv || line.qty <= 0) continue;
      lines.push({
        itemId: inv.id,
        namaBarang: inv.nama,
        satuan: inv.satuan,
        jumlahDiminta: Number(line.qty),
      });
    }
    if (lines.length === 0) {
      setAtkReqError('Tambahkan minimal satu barang ATK dengan jumlah > 0.');
      return;
    }
    setAtkReqBusy(true);
    try {
      const res = await submitAtkRequest({
        tanggal: atkReqTanggal,
        items: lines,
        keperluan: atkReqKeperluan,
      });
      if (!res.ok) {
        setAtkReqError(res.error || 'Gagal mengirim permintaan ATK.');
        return;
      }
      setAtkReqModalOpen(false);
    } finally {
      setAtkReqBusy(false);
    }
  };

  const openAtkItemModal = (item?: AtkItem) => {
    setEditingAtkItem(item || null);
    setItemKode(item?.kode || `ATK-${String(data.atkItems.length + 1).padStart(3, '0')}`);
    setItemNama(item?.nama || '');
    setItemKat(item?.kategori || 'ALAT_TULIS');
    setItemSatuan(item?.satuan || 'Rim');
    setItemStok(item?.stokTersedia ?? 10);
    setItemMin(item?.stokMinimum ?? 5);
    setItemKet(item?.keterangan || '');
    setItemError('');
    setAtkItemModalOpen(true);
  };

  const handleSubmitAtkItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemError('');
    if (!itemKode.trim() || !itemNama.trim()) {
      setItemError('Kode dan nama barang ATK wajib diisi.');
      return;
    }
    setItemBusy(true);
    try {
      const res = await saveAtkItem({
        id: editingAtkItem?.id,
        kode: itemKode.trim().toUpperCase(),
        nama: itemNama.trim(),
        kategori: itemKat,
        satuan: itemSatuan.trim() || 'Pcs',
        stokTersedia: Number(itemStok) || 0,
        stokMinimum: Number(itemMin) || 0,
        keterangan: itemKet.trim(),
      });
      if (!res.ok) {
        setItemError(res.error || 'Gagal menyimpan item ATK.');
        return;
      }
      setAtkItemModalOpen(false);
    } finally {
      setItemBusy(false);
    }
  };

  const openDecideAtkModal = (req: AtkRequest) => {
    const qtyMap: Record<string, number> = {};
    req.items.forEach((l) => {
      qtyMap[l.itemId] = l.jumlahDisetujui ?? l.jumlahDiminta;
    });
    setAtkApproveQtyMap(qtyMap);
    setAtkDecisionNote(req.catatanApproval || '');
    setDecideAtkTarget(req);
  };

  const openResModal = (res?: OfficialResidence) => {
    setEditingRes(res || null);
    setResKode(res?.kode || `RD-${String(data.officialResidences.length + 1).padStart(2, '0')}`);
    setResNama(res?.namaUnit || '');
    setResAlamat(res?.alamat || '');
    setResGol(res?.golongan || 'GOL_II');
    setResKamar(res?.kapasitasKamar ?? 3);
    setResKondisi(res?.kondisi || 'BAIK');
    setResStatus(res?.status || 'TERSEDIA');
    setResPenghuniId(res?.penghuniUserId || '');
    setResCatatan(res?.catatan || '');
    setResError('');
    setResModalOpen(true);
  };

  const handleSubmitResidence = async (e: React.FormEvent) => {
    e.preventDefault();
    setResError('');
    if (!resKode.trim() || !resNama.trim()) {
      setResError('Kode dan nama unit rumah dinas wajib diisi.');
      return;
    }
    const penghuni = data.users.find((u) => u.id === resPenghuniId);
    setResBusy(true);
    try {
      const res = await saveOfficialResidence({
        id: editingRes?.id,
        kode: resKode.trim().toUpperCase(),
        namaUnit: resNama.trim(),
        alamat: resAlamat.trim() || '-',
        golongan: resGol,
        kapasitasKamar: Number(resKamar) || 2,
        kondisi: resKondisi,
        status: resStatus,
        penghuniUserId: resPenghuniId || undefined,
        penghuniNama: penghuni?.nama || undefined,
        tanggalMulaiHuni: resPenghuniId ? editingRes?.tanggalMulaiHuni || todayWib() : undefined,
        catatan: resCatatan.trim(),
      });
      if (!res.ok) {
        setResError(res.error || 'Gagal menyimpan rumah dinas.');
        return;
      }
      setResModalOpen(false);
    } finally {
      setResBusy(false);
    }
  };

  const openResRequestModal = () => {
    setRrJenis('PENEMPATAN');
    setRrResidenceId(data.officialResidences[0]?.id || '');
    setRrTanggal(todayWib());
    setRrAlasan('');
    setRrBiaya('');
    setRrError('');
    setResReqModalOpen(true);
  };

  const handleSubmitResRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRrError('');
    if (!rrAlasan.trim()) {
      setRrError('Alasan permohonan atau keluhan perbaikan wajib diisi.');
      return;
    }
    setRrBusy(true);
    try {
      const res = await submitResidenceRequest({
        jenis: rrJenis,
        residenceId: rrResidenceId || undefined,
        tanggalPengajuan: rrTanggal,
        alasanAtauKeluhan: rrAlasan.trim(),
        estimasiBiaya: rrBiaya ? Number(rrBiaya) : undefined,
      });
      if (!res.ok) {
        setRrError(res.error || 'Gagal mengirim permohonan rumah dinas.');
        return;
      }
      setResReqModalOpen(false);
    } finally {
      setRrBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 xl:flex-row xl:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Permintaan ATK &amp; Pengelolaan Rumah Dinas
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Pengajuan alat tulis kantor, pemantauan stok gudang, serta permohonan hunian &amp; perbaikan rumah dinas
            {currentUser?.role === 'PENGELOLA_ASET'
              ? ` · Kewenangan Anda: ${ASSET_AUTHORITY_LABELS[currentUser.kewenanganAset]}`
              : ''}
          </p>
        </div>

        <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:inline-grid sm:grid-cols-2">
          <button
            type="button"
            onClick={openAtkRequestModal}
            className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#183D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9AA43]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0 text-[#D9AA43]" />
            <span>Ajukan Permintaan ATK</span>
          </button>
          <button
            type="button"
            onClick={openResRequestModal}
            className="inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#092653] bg-white px-4 text-xs font-semibold text-[#092653] transition-colors hover:bg-[#F3F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9AA43] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#D9AA43]" />
            <span>Ajukan Permohonan Rumdin</span>
          </button>
        </div>
      </div>

      {/* Ringkasan KPI 4 Kartu */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Permintaan ATK Aktif</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
            {pendingAtkCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Menunggu / siap diambil</p>
        </div>
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Item ATK Stok Menipis</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              lowStockCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {lowStockCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Dari {data.atkItems.length} jenis barang terdaftar
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Rumah Dinas Tersedia</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {data.officialResidences.filter((r) => r.status === 'TERSEDIA').length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Total {data.officialResidences.length} unit rumah dinas
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Permohonan Rumdin Aktif</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
            {pendingResCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Penempatan &amp; perbaikan</p>
        </div>
      </section>

      {/* Sub-Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('ATK_REQ')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${
              tab === 'ATK_REQ' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <PackageCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Permintaan ATK ({filteredAtkRequests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('ATK_STOK')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${
              tab === 'ATK_STOK' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Boxes className="h-3.5 w-3.5 shrink-0" />
            <span>Stok &amp; Katalog ATK ({data.atkItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('RUMDIN_UNIT')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${
              tab === 'RUMDIN_UNIT' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Home className="h-3.5 w-3.5 shrink-0" />
            <span>Rumah Dinas ({data.officialResidences.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('RUMDIN_REQ')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold ${
              tab === 'RUMDIN_REQ' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Wrench className="h-3.5 w-3.5 shrink-0" />
            <span>Permohonan Rumdin ({filteredResRequests.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'ATK_STOK' && (
            <select
              value={atkCatFilter}
              onChange={(e) => setAtkCatFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">Semua Kategori ATK</option>
              {Object.entries(ATK_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          )}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari item, pemohon, unit..."
              className="h-9 w-full rounded-xl border border-[#E5EAF1] bg-[#F3F5F9] pl-9 pr-3 text-xs outline-none focus:border-[#092653] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: PERMINTAAN ATK */}
      {tab === 'ATK_REQ' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {filteredAtkRequests.length === 0 ? (
            <div className="py-12 text-center">
              <PackageCheck className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs text-slate-500">Belum ada permintaan ATK tercatat.</p>
              <button
                type="button"
                onClick={openAtkRequestModal}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
              >
                <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Ajukan Permintaan ATK</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
              {filteredAtkRequests.map((req) => {
                const pemohon = data.users.find((u) => u.id === req.pemohonId);
                const unit = data.units.find((u) => u.id === req.unitId);
                return (
                  <div key={req.id} className="flex flex-col justify-between gap-3 py-4 lg:flex-row lg:items-center">
                    <div className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${ATK_STATUS_STYLE[req.status]}`}>
                          {req.status}
                        </span>
                        <span className="font-semibold text-[#092653] dark:text-white">
                          {pemohon?.nama || 'Pegawai'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-[#64748B] dark:text-slate-400">{unit?.nama || req.unitId}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {req.tanggal ? formatTanggalId(req.tanggal) : '-'}
                        </span>
                      </div>

                      <p className="font-medium text-slate-800 dark:text-slate-200">{req.keperluan}</p>

                      <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {req.items.map((line, idx) => (
                          <span
                            key={`${line.itemId}-${idx}`}
                            className="rounded-md border border-[#E5EAF1] bg-[#F8FAFC] px-2 py-0.5 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                          >
                            {line.namaBarang}: {line.jumlahDiminta} {line.satuan}
                            {line.jumlahDisetujui !== undefined && line.jumlahDisetujui !== line.jumlahDiminta
                              ? ` (Disetujui: ${line.jumlahDisetujui})`
                              : ''}
                          </span>
                        ))}
                      </div>

                      {req.catatanApproval && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Catatan Pengelola: {req.catatanApproval}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {manageAtk && (req.status === 'MENUNGGU' || req.status === 'DISETUJUI') && (
                        <button
                          type="button"
                          onClick={() => openDecideAtkModal(req)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 font-semibold text-white hover:bg-[#183D6B]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#D9AA43]" />
                          <span>{req.status === 'MENUNGGU' ? 'Proses / Setujui' : 'Serahkan & Selesai'}</span>
                        </button>
                      )}
                      {req.pemohonId === currentUser?.id && req.status === 'MENUNGGU' && (
                        <button
                          type="button"
                          onClick={() => cancelAtkRequest(req.id)}
                          className="inline-flex h-9 items-center gap-1 rounded-xl border border-red-200 px-3 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Batalkan</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: STOK & KATALOG ATK */}
      {tab === 'ATK_STOK' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Inventaris &amp; Stok Persediaan ATK
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Stok otomatis berkurang saat Pengelola Aset (kewenangan ATK) menandai penyerahan selesai
              </p>
            </div>
            {manageAtk && (
              <button
                type="button"
                onClick={() => openAtkItemModal()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white hover:bg-[#183D6B]"
              >
                <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Tambah Barang ATK</span>
              </button>
            )}
          </div>

          {filteredAtkItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Tidak ada barang ATK sesuai filter pencarian.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="py-2 pr-3 font-medium">Kode &amp; Nama Barang</th>
                    <th className="py-2 pr-3 font-medium">Kategori</th>
                    <th className="py-2 px-2 text-right font-medium">Stok Tersedia</th>
                    <th className="py-2 px-2 text-right font-medium">Stok Min.</th>
                    <th className="py-2 pr-3 font-medium">Status Stok</th>
                    {manageAtk && <th className="py-2 text-right font-medium">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {filteredAtkItems.map((it) => {
                    const isLow = it.stokTersedia <= it.stokMinimum;
                    return (
                      <tr key={it.id}>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[#092653] dark:text-white">
                            <span className="font-mono text-[11px] text-[#D9AA43]">{it.kode}</span> · {it.nama}
                          </p>
                          {it.keterangan && <p className="text-[11px] text-slate-500">{it.keterangan}</p>}
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                          {ATK_CATEGORY_LABELS[it.kategori]}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-bold tabular-nums text-[#092653] dark:text-white">
                          {it.stokTersedia} {it.satuan}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-500">
                          {it.stokMinimum} {it.satuan}
                        </td>
                        <td className="py-3 pr-3">
                          {isLow ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                              <AlertTriangle className="h-3 w-3" />
                              <span>Perlu Restok</span>
                            </span>
                          ) : (
                            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                              Aman
                            </span>
                          )}
                        </td>
                        {manageAtk && (
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openAtkItemModal(it)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 text-[11px] font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                              >
                                <Pencil className="h-3 w-3 text-[#D9AA43]" />
                                <span>Ubah / Stok</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteAtkItem(it.id)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 px-2.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: DAFTAR UNIT RUMAH DINAS */}
      {tab === 'RUMDIN_UNIT' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Daftar Aset Rumah Dinas Kanwil DJPb Lampung
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Status hunian, penghuni aktif, dan kondisi fisik rumah dinas
              </p>
            </div>
            {manageRumdin && (
              <button
                type="button"
                onClick={() => openResModal()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white hover:bg-[#183D6B]"
              >
                <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Tambah Rumah Dinas</span>
              </button>
            )}
          </div>

          {filteredResidences.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Belum ada data unit rumah dinas tercatat.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="py-2 pr-3 font-medium">Kode &amp; Unit</th>
                    <th className="py-2 pr-3 font-medium">Golongan &amp; Kamar</th>
                    <th className="py-2 pr-3 font-medium">Penghuni Saat Ini</th>
                    <th className="py-2 pr-3 font-medium">Kondisi &amp; Status</th>
                    {manageRumdin && <th className="py-2 text-right font-medium">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {filteredResidences.map((res) => (
                    <tr key={res.id}>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#092653] dark:text-white">
                          <span className="font-mono text-[11px] text-[#D9AA43]">{res.kode}</span> · {res.namaUnit}
                        </p>
                        <p className="text-[11px] text-slate-500">{res.alamat}</p>
                        {res.catatan && <p className="mt-0.5 text-[11px] text-slate-400">{res.catatan}</p>}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {RESIDENCE_GRADE_LABELS[res.golongan]}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500">
                          {res.kapasitasKamar} Kamar
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        {res.penghuniNama ? (
                          <div>
                            <p className="font-semibold text-slate-800 dark:text-slate-200">{res.penghuniNama}</p>
                            {res.tanggalMulaiHuni && (
                              <p className="font-mono text-[11px] text-slate-500">
                                Sejak {formatTanggalId(res.tanggalMulaiHuni)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">- Kosong -</span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              res.status === 'TERSEDIA'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                                : res.status === 'DIHUNI'
                                  ? 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300'
                                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300'
                            }`}
                          >
                            {res.status}
                          </span>
                          <span className="text-[11px] text-slate-500">· {res.kondisi}</span>
                        </div>
                      </td>
                      {manageRumdin && (
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openResModal(res)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 text-[11px] font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                            >
                              <Pencil className="h-3 w-3 text-[#D9AA43]" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteOfficialResidence(res.id)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 px-2.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 4: PERMOHONAN & PERBAIKAN RUMAH DINAS */}
      {tab === 'RUMDIN_REQ' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {filteredResRequests.length === 0 ? (
            <div className="py-12 text-center">
              <Wrench className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs text-slate-500">Belum ada permohonan penempatan atau perbaikan rumah dinas.</p>
              <button
                type="button"
                onClick={openResRequestModal}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Ajukan Permohonan Rumdin</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
              {filteredResRequests.map((req) => {
                const pemohon = data.users.find((u) => u.id === req.pemohonId);
                const unit = data.units.find((u) => u.id === req.unitId);
                const rumdin = data.officialResidences.find((r) => r.id === req.residenceId);
                return (
                  <div key={req.id} className="flex flex-col justify-between gap-3 py-4 lg:flex-row lg:items-center">
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${RUMDIN_STATUS_STYLE[req.status]}`}>
                          {req.status}
                        </span>
                        <span className="font-semibold text-[#092653] dark:text-[#D9AA43]">
                          {RESIDENCE_REQUEST_TYPE_LABELS[req.jenis]}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-800 dark:text-white">
                          {pemohon?.nama || 'Pegawai'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{unit?.nama || req.unitId}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {req.tanggalPengajuan ? formatTanggalId(req.tanggalPengajuan) : '-'}
                        </span>
                      </div>

                      {rumdin && (
                        <p className="text-[11px] font-medium text-[#092653] dark:text-slate-200">
                          Unit: {rumdin.kode} · {rumdin.namaUnit}
                        </p>
                      )}
                      <p className="text-slate-700 dark:text-slate-300">{req.alasanAtauKeluhan}</p>
                      {req.estimasiBiaya ? (
                        <p className="font-mono text-[11px] tabular-nums text-slate-500">
                          Estimasi Biaya: Rp {req.estimasiBiaya.toLocaleString('id-ID')}
                        </p>
                      ) : null}
                      {req.catatanApproval && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tindak lanjut: {req.catatanApproval}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {manageRumdin && req.status !== 'SELESAI' && req.status !== 'DITOLAK' && req.status !== 'DIBATALKAN' && (
                        <button
                          type="button"
                          onClick={() => {
                            setDecideResTarget(req);
                            setDecideResUnitId(req.residenceId || '');
                            setDecideResNote(req.catatanApproval || '');
                          }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 font-semibold text-white hover:bg-[#183D6B]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#D9AA43]" />
                          <span>Tindak Lanjut</span>
                        </button>
                      )}
                      {req.pemohonId === currentUser?.id && req.status === 'MENUNGGU' && (
                        <button
                          type="button"
                          onClick={() => cancelResidenceRequest(req.id)}
                          className="inline-flex h-9 items-center gap-1 rounded-xl border border-red-200 px-3 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Batalkan</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Ajukan Permintaan ATK */}
      <ModalShell
        isOpen={atkReqModalOpen}
        onClose={() => setAtkReqModalOpen(false)}
        title="Ajukan Permintaan ATK"
        subtitle="Pilih barang ATK & jumlah yang dibutuhkan unit kerja Anda"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitAtkRequest} className="space-y-4 text-xs">
          {atkReqError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {atkReqError}
            </div>
          )}
          <div>
            <label className="mb-1 block font-medium">Tanggal Pengajuan</label>
            <input
              type="date"
              required
              value={atkReqTanggal}
              onChange={(e) => setAtkReqTanggal(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-medium">Daftar Barang ATK *</label>
              <button
                type="button"
                onClick={() =>
                  setAtkReqLines((prev) => [
                    ...prev,
                    { itemId: data.atkItems[0]?.id || '', qty: 1 },
                  ])
                }
                className="text-[11px] font-semibold text-[#092653] hover:underline dark:text-[#D9AA43]"
              >
                + Tambah Baris Barang
              </button>
            </div>
            {atkReqLines.map((line, idx) => {
              const selectedInv = data.atkItems.find((i) => i.id === line.itemId);
              return (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={line.itemId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAtkReqLines((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, itemId: val } : row))
                      );
                    }}
                    className="h-10 flex-1 rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {data.atkItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.nama} (Stok: {it.stokTersedia} {it.satuan})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.qty}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAtkReqLines((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, qty: val } : row))
                      );
                    }}
                    className="h-10 w-20 rounded-xl border border-[#E5EAF1] px-2.5 text-center font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                  <span className="w-10 text-[11px] text-slate-500">{selectedInv?.satuan || ''}</span>
                  {atkReqLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setAtkReqLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label className="mb-1 block font-medium">Keperluan / Keterangan *</label>
            <textarea
              rows={2}
              required
              value={atkReqKeperluan}
              onChange={(e) => setAtkReqKeperluan(e.target.value)}
              placeholder="Contoh: Kebutuhan cetak laporan evaluasi KPPN..."
              className="w-full rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setAtkReqModalOpen(false)}
              className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={atkReqBusy}
              className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {atkReqBusy ? 'Mengirim...' : 'Kirim Permintaan'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Tambah / Ubah Item ATK */}
      <ModalShell
        isOpen={atkItemModalOpen}
        onClose={() => setAtkItemModalOpen(false)}
        title={editingAtkItem ? 'Ubah Data & Stok Barang ATK' : 'Tambah Barang ATK Baru'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitAtkItem} className="space-y-4 text-xs">
          {itemError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {itemError}
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium">Kode *</label>
              <input
                type="text"
                required
                value={itemKode}
                onChange={(e) => setItemKode(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono uppercase dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block font-medium">Nama Barang ATK *</label>
              <input
                type="text"
                required
                value={itemNama}
                onChange={(e) => setItemNama(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2">
              <label className="mb-1 block font-medium">Kategori</label>
              <select
                value={itemKat}
                onChange={(e) => setItemKat(e.target.value as AtkCategory)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {Object.entries(ATK_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Satuan *</label>
              <input
                type="text"
                required
                value={itemSatuan}
                onChange={(e) => setItemSatuan(e.target.value)}
                placeholder="Rim / Box"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Stok *</label>
              <input
                type="number"
                min={0}
                required
                value={itemStok}
                onChange={(e) => setItemStok(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium">Stok Minimum</label>
              <input
                type="number"
                min={0}
                value={itemMin}
                onChange={(e) => setItemMin(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium">Keterangan</label>
              <input
                type="text"
                value={itemKet}
                onChange={(e) => setItemKet(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setAtkItemModalOpen(false)}
              className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={itemBusy}
              className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {itemBusy ? 'Menyimpan...' : 'Simpan Barang ATK'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Keputusan Permintaan ATK */}
      <ModalShell
        isOpen={!!decideAtkTarget}
        onClose={() => setDecideAtkTarget(null)}
        title="Persetujuan & Penyerahan ATK"
        maxWidthClass="max-w-lg"
      >
        {decideAtkTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
              <p className="font-semibold text-[#092653] dark:text-white">{decideAtkTarget.keperluan}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Sesuaikan jumlah yang disetujui/diserahkan sebelum menyelesaikan transaksi.
              </p>
            </div>

            <div className="space-y-2">
              {decideAtkTarget.items.map((line) => (
                <div key={line.itemId} className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {line.namaBarang} (Diminta: {line.jumlahDiminta} {line.satuan})
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={atkApproveQtyMap[line.itemId] ?? line.jumlahDiminta}
                    onChange={(e) =>
                      setAtkApproveQtyMap((prev) => ({
                        ...prev,
                        [line.itemId]: Number(e.target.value),
                      }))
                    }
                    className="h-9 w-24 rounded-xl border border-[#E5EAF1] px-2.5 text-center font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="mb-1 block font-medium">Catatan Pengelola</label>
              <input
                type="text"
                value={atkDecisionNote}
                onChange={(e) => setAtkDecisionNote(e.target.value)}
                placeholder="Contoh: Siap diambil di ruang TURT Lt. 1..."
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={async () => {
                  await decideAtkRequest(decideAtkTarget.id, 'DITOLAK', {
                    catatanApproval: atkDecisionNote,
                    approvedQuantities: atkApproveQtyMap,
                  });
                  setDecideAtkTarget(null);
                }}
                className="h-9 rounded-xl border border-red-200 px-3.5 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
              >
                Tolak
              </button>
              {decideAtkTarget.status === 'MENUNGGU' && (
                <button
                  type="button"
                  onClick={async () => {
                    await decideAtkRequest(decideAtkTarget.id, 'DISETUJUI', {
                      catatanApproval: atkDecisionNote,
                      approvedQuantities: atkApproveQtyMap,
                    });
                    setDecideAtkTarget(null);
                  }}
                  className="h-9 rounded-xl border border-[#092653] px-3.5 font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200"
                >
                  Setujui (Siap Diambil)
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await decideAtkRequest(decideAtkTarget.id, 'SELESAI', {
                    catatanApproval: atkDecisionNote,
                    approvedQuantities: atkApproveQtyMap,
                  });
                  setDecideAtkTarget(null);
                }}
                className="h-9 rounded-xl bg-emerald-600 px-4 font-semibold text-white hover:bg-emerald-700"
              >
                Serahkan &amp; Potong Stok
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal Tambah / Ubah Rumah Dinas */}
      <ModalShell
        isOpen={resModalOpen}
        onClose={() => setResModalOpen(false)}
        title={editingRes ? 'Ubah Data Rumah Dinas' : 'Tambah Unit Rumah Dinas'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitResidence} className="space-y-4 text-xs">
          {resError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {resError}
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium">Kode Unit *</label>
              <input
                type="text"
                required
                value={resKode}
                onChange={(e) => setResKode(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono uppercase dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="col-span-2">
              <label className="mb-1 block font-medium">Nama / Blok Rumah Dinas *</label>
              <input
                type="text"
                required
                value={resNama}
                onChange={(e) => setResNama(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">Alamat Lengkap *</label>
            <input
              type="text"
              required
              value={resAlamat}
              onChange={(e) => setResAlamat(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium">Golongan</label>
              <select
                value={resGol}
                onChange={(e) => setResGol(e.target.value as ResidenceGrade)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {Object.entries(RESIDENCE_GRADE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Kondisi</label>
              <select
                value={resKondisi}
                onChange={(e) => setResKondisi(e.target.value as OfficialResidence['kondisi'])}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="BAIK">BAIK</option>
                <option value="PERAWATAN">PERAWATAN</option>
                <option value="RUSAK">RUSAK</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Status Hunian</label>
              <select
                value={resStatus}
                onChange={(e) => setResStatus(e.target.value as ResidenceStatus)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="TERSEDIA">TERSEDIA</option>
                <option value="DIHUNI">DIHUNI</option>
                <option value="PERBAIKAN">PERBAIKAN</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium">Jumlah Kamar</label>
              <input
                type="number"
                min={1}
                value={resKamar}
                onChange={(e) => setResKamar(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium">Penghuni Saat Ini (Opsional)</label>
              <select
                value={resPenghuniId}
                onChange={(e) => setResPenghuniId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">-- Belum Ada Penghuni --</option>
                {data.users
                  .filter((u) => u.status === 'AKTIF')
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nama} ({u.jabatan})
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">Catatan</label>
            <input
              type="text"
              value={resCatatan}
              onChange={(e) => setResCatatan(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setResModalOpen(false)}
              className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={resBusy}
              className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {resBusy ? 'Menyimpan...' : 'Simpan Rumah Dinas'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Ajukan Permohonan Rumah Dinas */}
      <ModalShell
        isOpen={resReqModalOpen}
        onClose={() => setResReqModalOpen(false)}
        title="Ajukan Permohonan Rumah Dinas"
        subtitle="Permohonan penempatan hunian, laporan perbaikan, atau pengembalian kunci"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitResRequest} className="space-y-4 text-xs">
          {rrError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {rrError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium">Jenis Permohonan *</label>
              <select
                value={rrJenis}
                onChange={(e) => setRrJenis(e.target.value as ResidenceRequestType)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {Object.entries(RESIDENCE_REQUEST_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Tanggal Pengajuan *</label>
              <input
                type="date"
                required
                value={rrTanggal}
                onChange={(e) => setRrTanggal(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium">Pilih Unit Rumah Dinas</label>
            <select
              value={rrResidenceId}
              onChange={(e) => setRrResidenceId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">-- Pilih Unit atau Kosongkan --</option>
              {data.officialResidences.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.kode} · {r.namaUnit} ({r.status})
                </option>
              ))}
            </select>
          </div>

          {rrJenis === 'PERBAIKAN' && (
            <div>
              <label className="mb-1 block font-medium">Estimasi Biaya Perbaikan (Rp, Opsional)</label>
              <input
                type="number"
                min={0}
                value={rrBiaya}
                onChange={(e) => setRrBiaya(e.target.value)}
                placeholder="450000"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block font-medium">Alasan Permohonan / Keluhan Perbaikan *</label>
            <textarea
              rows={3}
              required
              value={rrAlasan}
              onChange={(e) => setRrAlasan(e.target.value)}
              placeholder="Jelaskan kebutuhan penempatan atau detail kerusakan yang perlu diperbaiki..."
              className="w-full rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setResReqModalOpen(false)}
              className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={rrBusy}
              className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {rrBusy ? 'Mengirim...' : 'Kirim Permohonan'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Tindak Lanjut Rumah Dinas */}
      <ModalShell
        isOpen={!!decideResTarget}
        onClose={() => setDecideResTarget(null)}
        title="Tindak Lanjut Permohonan Rumah Dinas"
        maxWidthClass="max-w-lg"
      >
        {decideResTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
              <p className="font-semibold text-[#092653] dark:text-white">
                {RESIDENCE_REQUEST_TYPE_LABELS[decideResTarget.jenis]}
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{decideResTarget.alasanAtauKeluhan}</p>
            </div>

            <div>
              <label className="mb-1 block font-medium">Unit Rumah Dinas Terkait</label>
              <select
                value={decideResUnitId}
                onChange={(e) => setDecideResUnitId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">-- Pilih Unit --</option>
                {data.officialResidences.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.kode} · {r.namaUnit} ({r.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium">Catatan Tindak Lanjut</label>
              <input
                type="text"
                value={decideResNote}
                onChange={(e) => setDecideResNote(e.target.value)}
                placeholder="Catatan persetujuan / jadwal teknisi / serah terima kunci..."
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={async () => {
                  await decideResidenceRequest(decideResTarget.id, 'DITOLAK', {
                    residenceId: decideResUnitId || undefined,
                    catatanApproval: decideResNote,
                  });
                  setDecideResTarget(null);
                }}
                className="h-9 rounded-xl border border-red-200 px-3.5 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
              >
                Tolak
              </button>
              {decideResTarget.jenis === 'PERBAIKAN' && decideResTarget.status === 'MENUNGGU' && (
                <button
                  type="button"
                  onClick={async () => {
                    await decideResidenceRequest(decideResTarget.id, 'PROSES', {
                      residenceId: decideResUnitId || undefined,
                      catatanApproval: decideResNote,
                    });
                    setDecideResTarget(null);
                  }}
                  className="h-9 rounded-xl border border-[#092653] px-3.5 font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200"
                >
                  Proses Perbaikan
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await decideResidenceRequest(decideResTarget.id, 'SELESAI', {
                    residenceId: decideResUnitId || undefined,
                    catatanApproval: decideResNote,
                  });
                  setDecideResTarget(null);
                }}
                className="h-9 rounded-xl bg-emerald-600 px-4 font-semibold text-white hover:bg-emerald-700"
              >
                Setujui &amp; Selesaikan
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
