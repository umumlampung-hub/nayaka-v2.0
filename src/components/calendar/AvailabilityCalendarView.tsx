import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  List,
  Pencil,
  Plane,
  Plus,
  Trash2,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import {
  AVAILABILITY_KIND_CODES,
  AVAILABILITY_KIND_LABELS,
  AvailabilityEntry,
  AvailabilityKind,
  AvailabilityStatus,
  AvailabilitySubjectType,
} from '../../types/nayaka';
import {
  formatBulanTahunId,
  formatTanggalId,
  getMonthCalendarDays,
  getMonthPrefix,
  todayWib,
} from '../../utils/dateWib';
import {
  canApproveAvailability,
  canManageDrivers,
  canModifyAvailability,
  canRecordAvailabilityForOthers,
  canSubmitAvailability,
  isAdmin,
  isGuest,
} from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { paginateItems, TablePagination } from '../common/TablePagination';

interface RosterRow {
  key: string;
  subjekTipe: AvailabilitySubjectType;
  subjekNama: string;
  subLabel: string;
  unitId: string;
  jabatan: string;
  userId?: string;
  driverId?: string;
}

const KIND_STYLES: Record<
  AvailabilityKind,
  { solid: string; pending: string; text: string }
> = {
  DINAS_LUAR: {
    solid:
      'border-[#092653]/30 bg-[#092653] text-white dark:border-[#D9AA43]/60 dark:bg-[#183D6B] dark:text-white',
    pending:
      'border-dashed border-[#092653] bg-[#EEF2F8] text-[#092653] dark:border-[#D9AA43] dark:bg-slate-800 dark:text-[#D9AA43]',
    text: 'text-[#092653] dark:text-[#D9AA43]',
  },
  CUTI: {
    solid:
      'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200',
    pending:
      'border-dashed border-amber-400 bg-amber-50/70 text-amber-800 dark:border-amber-600 dark:bg-amber-950/30 dark:text-amber-300',
    text: 'text-amber-800 dark:text-amber-300',
  },
  DIKLAT: {
    solid:
      'border-teal-300 bg-teal-100 text-teal-900 dark:border-teal-700/70 dark:bg-teal-950/60 dark:text-teal-200',
    pending:
      'border-dashed border-teal-400 bg-teal-50/70 text-teal-800 dark:border-teal-600 dark:bg-teal-950/30 dark:text-teal-300',
    text: 'text-teal-800 dark:text-teal-300',
  },
  IZIN: {
    solid:
      'border-slate-300 bg-slate-200 text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100',
    pending:
      'border-dashed border-slate-400 bg-slate-100 text-slate-700 dark:border-slate-500 dark:bg-slate-800 dark:text-slate-300',
    text: 'text-slate-700 dark:text-slate-300',
  },
};

const STATUS_LABELS: Record<AvailabilityStatus, { label: string; cls: string }> = {
  MENUNGGU: {
    label: 'Menunggu Persetujuan',
    cls: 'text-amber-700 dark:text-amber-300',
  },
  DISETUJUI: {
    label: 'Disetujui',
    cls: 'text-emerald-700 dark:text-emerald-400',
  },
  DITOLAK: {
    label: 'Ditolak',
    cls: 'text-red-700 dark:text-red-400',
  },
  DIBATALKAN: {
    label: 'Dibatalkan',
    cls: 'text-slate-500 dark:text-slate-400',
  },
};

const SUBJECT_LABELS: Record<AvailabilitySubjectType, string> = {
  PIMPINAN: 'Pejabat Pimpinan',
  PEGAWAI: 'Pegawai',
  PENGEMUDI: 'Pengemudi',
};

export const AvailabilityCalendarView: React.FC = () => {
  const {
    currentUser,
    data,
    globalSearch,
    saveAvailability,
    decideAvailability,
    deleteAvailability,
  } = useNayaka();
  const today = todayWib();
  const guest = isGuest(currentUser);
  const allowSubmit = canSubmitAvailability(currentUser);
  const allowOthers = canRecordAvailabilityForOthers(currentUser);

  const [viewMode, setViewMode] = useState<'MATRIX' | 'GRID' | 'LIST'>('MATRIX');
  const [selectedMonth, setSelectedMonth] = useState(getMonthPrefix(today));
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [kindFilter, setKindFilter] = useState<'ALL' | AvailabilityKind>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AvailabilityStatus>('ALL');
  const [listPage, setListPage] = useState(1);

  // Modal detail
  const [detailEntry, setDetailEntry] = useState<AvailabilityEntry | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [deciding, setDeciding] = useState(false);

  // Modal create/edit
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<AvailabilityEntry | null>(null);
  const [subjekTipe, setSubjekTipe] = useState<AvailabilitySubjectType>('PEGAWAI');
  const [selectedSubjectKey, setSelectedSubjectKey] = useState('');
  const [subjekNama, setSubjekNama] = useState('');
  const [unitId, setUnitId] = useState('unit-umum');
  const [jabatan, setJabatan] = useState('');
  const [userId, setUserId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [jenis, setJenis] = useState<AvailabilityKind>('DINAS_LUAR');
  const [tanggalMulai, setTanggalMulai] = useState(today);
  const [tanggalSelesai, setTanggalSelesai] = useState(today);
  const [sepanjangHari, setSepanjangHari] = useState(true);
  const [waktuMulai, setWaktuMulai] = useState('08:00');
  const [waktuSelesai, setWaktuSelesai] = useState('17:00');
  const [tujuanAtauKeterangan, setTujuanAtauKeterangan] = useState('');
  const [nomorSuratTugas, setNomorSuratTugas] = useState('');
  const [penggantiNama, setPenggantiNama] = useState('');
  const [formStatus, setFormStatus] = useState<AvailabilityStatus>('DISETUJUI');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [year, monthNum] = selectedMonth.split('-').map(Number);
  const daysInMonth = useMemo(() => {
    const count = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    return Array.from({ length: count }, (_, idx) => {
      const day = String(idx + 1).padStart(2, '0');
      const dateStr = `${selectedMonth}-${day}`;
      const dt = new Date(Date.UTC(year, monthNum - 1, idx + 1));
      const dow = dt.getUTCDay();
      return {
        dayNum: idx + 1,
        dateStr,
        isWeekend: dow === 0 || dow === 6,
      };
    });
  }, [monthNum, selectedMonth, year]);

  const monthStart = `${selectedMonth}-01`;
  const monthEnd = `${selectedMonth}-${String(daysInMonth.length).padStart(2, '0')}`;
  const gridCells = useMemo(() => getMonthCalendarDays(year, monthNum - 1), [monthNum, year]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, monthNum - 1 + delta, 1));
    setSelectedMonth(dt.toISOString().slice(0, 7));
  };

  // Roster terstruktur: Pimpinan Unit, Pengemudi, dan Pegawai Aktif
  const roster = useMemo(() => {
    const rows: RosterRow[] = [];
    const matchedUserIds = new Set<string>();

    // 1. Pejabat Pimpinan per Unit
    data.units
      .filter((u) => u.isActive)
      .forEach((u) => {
        const leaderUser = data.users.find(
          (usr) =>
            usr.status === 'AKTIF' &&
            ((u.id === 'unit-kanwil' && usr.role === 'KEPALA_KANWIL') ||
              (usr.role === 'KEPALA_BAGIAN' && usr.unitId === u.id) ||
              usr.nama.toLowerCase() === u.namaPimpinan.toLowerCase())
        );
        if (leaderUser) matchedUserIds.add(leaderUser.id);
        rows.push({
          key: `pimpinan:${u.id}`,
          subjekTipe: 'PIMPINAN',
          subjekNama: u.namaPimpinan,
          subLabel: u.nama,
          unitId: u.id,
          jabatan: leaderUser?.jabatan || `Pimpinan ${u.nama}`,
          userId: leaderUser?.id,
        });
      });

    // 2. Pengemudi
    data.drivers.forEach((d) => {
      if (d.userId) matchedUserIds.add(d.userId);
      rows.push({
        key: `driver:${d.id}`,
        subjekTipe: 'PENGEMUDI',
        subjekNama: d.nama,
        subLabel: 'Pengemudi Dinas',
        unitId: 'unit-umum',
        jabatan: 'Pengemudi Kendaraan Dinas',
        userId: d.userId,
        driverId: d.id,
      });
    });

    // 3. Pegawai / Sekretaris aktif lain
    data.users
      .filter((u) => u.status === 'AKTIF' && u.role !== 'TAMU' && !matchedUserIds.has(u.id))
      .forEach((u) => {
        if (u.role === 'PENGEMUDI') return;
        const unit = data.units.find((un) => un.id === u.unitId);
        rows.push({
          key: `user:${u.id}`,
          subjekTipe: 'PEGAWAI',
          subjekNama: u.nama,
          subLabel: unit?.kode || 'Kanwil',
          unitId: u.unitId,
          jabatan: u.jabatan,
          userId: u.id,
        });
      });

    return rows;
  }, [data.drivers, data.units, data.users]);

  const entryMatchesRow = (entry: AvailabilityEntry, row: RosterRow): boolean => {
    if (row.subjekTipe === 'PIMPINAN') {
      if (entry.subjekTipe !== 'PIMPINAN') return false;
      if (entry.unitId === row.unitId) return true;
      return !!row.userId && entry.userId === row.userId;
    }
    if (row.subjekTipe === 'PENGEMUDI') {
      if (entry.subjekTipe !== 'PENGEMUDI') return false;
      if (row.driverId && entry.driverId === row.driverId) return true;
      return !!row.userId && entry.userId === row.userId;
    }
    if (entry.subjekTipe === 'PEGAWAI') {
      if (row.userId && entry.userId === row.userId) return true;
      return (
        entry.subjekNama.trim().toLowerCase() === row.subjekNama.trim().toLowerCase() &&
        entry.unitId === row.unitId
      );
    }
    return false;
  };

  const filteredEntries = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return data.availabilities
      .filter((av) => {
        if (guest && av.status !== 'DISETUJUI') return false;
        if (unitFilter !== 'ALL' && av.unitId !== unitFilter) return false;
        if (kindFilter !== 'ALL' && av.jenis !== kindFilter) return false;
        if (statusFilter !== 'ALL' && av.status !== statusFilter) return false;
        if (q) {
          const unitName = data.units.find((u) => u.id === av.unitId)?.nama.toLowerCase() ?? '';
          const match =
            av.subjekNama.toLowerCase().includes(q) ||
            av.tujuanAtauKeterangan.toLowerCase().includes(q) ||
            (av.nomorSuratTugas || '').toLowerCase().includes(q) ||
            unitName.includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.tanggalMulai.localeCompare(a.tanggalMulai));
  }, [data.availabilities, data.units, globalSearch, guest, kindFilter, statusFilter, unitFilter]);

  const monthEntries = useMemo(
    () =>
      filteredEntries.filter(
        (av) => av.tanggalMulai <= monthEnd && av.tanggalSelesai >= monthStart
      ),
    [filteredEntries, monthEnd, monthStart]
  );

  const filteredRoster = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return roster.filter((r) => {
      if (unitFilter !== 'ALL' && r.unitId !== unitFilter) return false;
      if (q) {
        return (
          r.subjekNama.toLowerCase().includes(q) ||
          r.subLabel.toLowerCase().includes(q) ||
          r.jabatan.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [globalSearch, roster, unitFilter]);

  // KPI Hari Ini
  const kpiSummary = useMemo(() => {
    const approvedToday = data.availabilities.filter(
      (av) =>
        av.status === 'DISETUJUI' &&
        today >= av.tanggalMulai &&
        today <= av.tanggalSelesai
    );
    const dinasLuarToday = approvedToday.filter((av) => av.jenis === 'DINAS_LUAR').length;
    const cutiDiklatToday = approvedToday.filter((av) => av.jenis !== 'DINAS_LUAR').length;
    const absentKeys = new Set(
      approvedToday.map((av) => av.userId || av.driverId || `${av.subjekTipe}:${av.subjekNama}`)
    );
    const pendingCount = data.availabilities.filter((av) => av.status === 'MENUNGGU').length;
    const availableToday = Math.max(0, roster.length - absentKeys.size);
    return {
      availableToday,
      totalRoster: roster.length,
      dinasLuarToday,
      cutiDiklatToday,
      pendingCount,
    };
  }, [data.availabilities, roster.length, today]);

  useEffect(() => {
    setListPage(1);
  }, [globalSearch, kindFilter, selectedMonth, statusFilter, unitFilter]);

  const {
    pagedItems: pagedList,
    safePage: safeListPage,
    totalPages: totalListPages,
  } = useMemo(() => paginateItems(monthEntries, listPage), [listPage, monthEntries]);

  const canDirectApproveInForm = useMemo(() => {
    if (!currentUser || guest) return false;
    if (['ADMIN', 'SEKRETARIS_KANWIL', 'KEPALA_KANWIL', 'PENGELOLA_DINAS_LUAR'].includes(currentUser.role)) return true;
    if (currentUser.role === 'KEPALA_BAGIAN' && unitId === currentUser.unitId) return true;
    if (subjekTipe === 'PENGEMUDI' && canManageDrivers(currentUser)) return true;
    if (currentUser.role === 'SEKRETARIS_UNIT' && subjekTipe === 'PIMPINAN' && unitId === currentUser.unitId) {
      return true;
    }
    return false;
  }, [currentUser, guest, subjekTipe, unitId]);

  const applySubjectPreset = (tipe: AvailabilitySubjectType, key: string) => {
    setSubjekTipe(tipe);
    setSelectedSubjectKey(key);
    if (tipe === 'PIMPINAN') {
      const u = data.units.find((x) => x.id === key);
      if (u) {
        const leaderUser = data.users.find(
          (usr) =>
            usr.status === 'AKTIF' &&
            ((u.id === 'unit-kanwil' && usr.role === 'KEPALA_KANWIL') ||
              (usr.role === 'KEPALA_BAGIAN' && usr.unitId === u.id) ||
              usr.nama.toLowerCase() === u.namaPimpinan.toLowerCase())
        );
        setSubjekNama(u.namaPimpinan);
        setUnitId(u.id);
        setJabatan(leaderUser?.jabatan || `Pimpinan ${u.nama}`);
        setUserId(leaderUser?.id || '');
        setDriverId('');
      }
    } else if (tipe === 'PENGEMUDI') {
      const d = data.drivers.find((x) => x.id === key);
      if (d) {
        setSubjekNama(d.nama);
        setUnitId('unit-umum');
        setJabatan('Pengemudi Kendaraan Dinas');
        setUserId(d.userId || '');
        setDriverId(d.id);
      }
    } else {
      const u = data.users.find((x) => x.id === key);
      if (u) {
        setSubjekNama(u.nama);
        setUnitId(u.unitId);
        setJabatan(u.jabatan);
        setUserId(u.id);
        setDriverId('');
      }
    }
  };

  const openCreateModal = (presetRow?: RosterRow, presetDate?: string) => {
    if (!allowSubmit || !currentUser) return;
    setEditingEntry(null);
    setFormError('');
    const targetDate = presetDate || today;
    setTanggalMulai(targetDate);
    setTanggalSelesai(targetDate);
    setSepanjangHari(true);
    setWaktuMulai('08:00');
    setWaktuSelesai('17:00');
    setJenis('DINAS_LUAR');
    setTujuanAtauKeterangan('');
    setNomorSuratTugas('');
    setPenggantiNama('');

    if (presetRow && allowOthers) {
      const key =
        presetRow.subjekTipe === 'PIMPINAN'
          ? presetRow.unitId
          : presetRow.subjekTipe === 'PENGEMUDI'
          ? presetRow.driverId || ''
          : presetRow.userId || '';
      applySubjectPreset(presetRow.subjekTipe, key);
      setFormStatus('DISETUJUI');
    } else if (!allowOthers) {
      const myDriver = data.drivers.find((d) => d.userId === currentUser.id);
      if (currentUser.role === 'PENGEMUDI' && myDriver) {
        applySubjectPreset('PENGEMUDI', myDriver.id);
      } else {
        applySubjectPreset('PEGAWAI', currentUser.id);
      }
      setFormStatus('MENUNGGU');
    } else {
      const firstUnit = data.units.find((u) => u.isActive);
      if (currentUser.role === 'PENGELOLA_DINAS_LUAR') {
        const firstEmp = data.users.find((u) => u.status === 'AKTIF' && u.role !== 'TAMU') ?? currentUser;
        applySubjectPreset('PEGAWAI', firstEmp.id);
      } else if (currentUser.role === 'PENGELOLA_ASET' && data.drivers[0]) {
        applySubjectPreset('PENGEMUDI', data.drivers[0].id);
      } else if (firstUnit) {
        applySubjectPreset('PIMPINAN', currentUser.role === 'SEKRETARIS_UNIT' ? currentUser.unitId : firstUnit.id);
      } else {
        applySubjectPreset('PEGAWAI', currentUser.id);
      }
      setFormStatus('DISETUJUI');
    }
    setFormOpen(true);
  };

  const openEditModal = (entry: AvailabilityEntry) => {
    setEditingEntry(entry);
    setFormError('');
    setSubjekTipe(entry.subjekTipe);
    setSelectedSubjectKey(
      entry.subjekTipe === 'PIMPINAN'
        ? entry.unitId
        : entry.subjekTipe === 'PENGEMUDI'
        ? entry.driverId || ''
        : entry.userId || ''
    );
    setSubjekNama(entry.subjekNama);
    setUnitId(entry.unitId);
    setJabatan(entry.jabatan);
    setUserId(entry.userId || '');
    setDriverId(entry.driverId || '');
    setJenis(entry.jenis);
    setTanggalMulai(entry.tanggalMulai);
    setTanggalSelesai(entry.tanggalSelesai);
    setSepanjangHari(entry.sepanjangHari);
    setWaktuMulai(entry.waktuMulai || '08:00');
    setWaktuSelesai(entry.waktuSelesai || '17:00');
    setTujuanAtauKeterangan(entry.tujuanAtauKeterangan);
    setNomorSuratTugas(entry.nomorSuratTugas || '');
    setPenggantiNama(entry.penggantiNama || '');
    setFormStatus(entry.status);
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const res = await saveAvailability({
        id: editingEntry?.id,
        subjekTipe,
        userId: userId || undefined,
        driverId: driverId || undefined,
        subjekNama,
        unitId,
        jabatan,
        jenis,
        tanggalMulai,
        tanggalSelesai,
        sepanjangHari,
        waktuMulai: sepanjangHari ? undefined : waktuMulai,
        waktuSelesai: sepanjangHari ? undefined : waktuSelesai,
        tujuanAtauKeterangan,
        nomorSuratTugas,
        penggantiNama,
        status: canDirectApproveInForm ? formStatus : undefined,
      });
      if (!res.ok) {
        setFormError(res.error || 'Gagal menyimpan catatan ketersediaan.');
        return;
      }
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDecide = async (entry: AvailabilityEntry, decision: 'DISETUJUI' | 'DITOLAK') => {
    setDeciding(true);
    try {
      const res = await decideAvailability(entry.id, decision, decisionNote);
      if (res.ok) {
        setDetailEntry(null);
        setDecisionNote('');
      }
    } finally {
      setDeciding(false);
    }
  };

  const canClickEmptyCell = (row: RosterRow): boolean => {
    if (!allowSubmit || !currentUser) return false;
    if (allowOthers) {
      if (currentUser.role === 'PENGELOLA_ASET') return row.subjekTipe === 'PENGEMUDI' || row.userId === currentUser.id;
      if (currentUser.role === 'SEKRETARIS_UNIT' || currentUser.role === 'KEPALA_BAGIAN') {
        return row.unitId === currentUser.unitId || row.userId === currentUser.id;
      }
      return true;
    }
    return row.userId === currentUser.id;
  };

  return (
    <div className="space-y-5">
      {/* KPI Ketersediaan Hari Ini */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Personil Tersedia Hari Ini',
            value: `${kpiSummary.availableToday}/${kpiSummary.totalRoster}`,
            note: 'Siap tugas kantor hari ini',
            icon: UserCheck,
          },
          {
            label: 'Sedang Dinas Luar',
            value: kpiSummary.dinasLuarToday,
            note: 'Penugasan luar kantor aktif',
            icon: Plane,
          },
          {
            label: 'Cuti, Diklat & Izin',
            value: kpiSummary.cutiDiklatToday,
            note: 'Berhalangan hadir terkonfirmasi',
            icon: UserMinus,
          },
          {
            label: 'Menunggu Persetujuan',
            value: kpiSummary.pendingCount,
            note: 'Usulan cuti / dinas luar baru',
            icon: CalendarCheck,
          },
        ].map((k) => (
          <div
            key={k.label}
            className="flex items-center justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">{k.label}</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
                {k.value}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">{k.note}</p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
              <k.icon className="h-5 w-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Toolbar Filter & Segmented View Switcher */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Manajemen Kehadiran
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Kelola jadwal ketersediaan, dinas luar, diklat, izin &amp; cuti pimpinan, pegawai, serta pengemudi ·{' '}
            {formatBulanTahunId(selectedMonth)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Navigasi Bulan */}
          <div className="flex items-center rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Bulan sebelumnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="bg-transparent px-2 font-mono text-xs font-semibold text-[#092653] outline-none dark:text-white"
            />
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Bulan berikutnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white dark:hover:bg-slate-700"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth(getMonthPrefix(today))}
              className="ml-1 rounded-lg bg-[#092653] px-2.5 py-1 text-xs font-medium text-white"
            >
              Hari Ini
            </button>
          </div>

          {/* Filter Unit */}
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">Semua Unit</option>
            {data.units
              .filter((u) => u.isActive)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.kode} · {u.nama}
                </option>
              ))}
          </select>

          {/* Filter Jenis */}
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
            className="h-10 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">Semua Jenis</option>
            <option value="DINAS_LUAR">DL · Dinas Luar</option>
            <option value="CUTI">CT · Cuti</option>
            <option value="DIKLAT">DK · Diklat</option>
            <option value="IZIN">IZ · Izin</option>
          </select>

          {!guest && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-10 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="ALL">Semua Status</option>
              <option value="DISETUJUI">Disetujui</option>
              <option value="MENUNGGU">Menunggu Persetujuan</option>
              <option value="DITOLAK">Ditolak</option>
            </select>
          )}

          {/* View Switcher */}
          <div className="flex rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
            {[
              { id: 'MATRIX', label: 'Matriks', icon: List },
              { id: 'GRID', label: 'Kalender', icon: CalendarDays },
              { id: 'LIST', label: 'Daftar', icon: FileText },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setViewMode(t.id as typeof viewMode)}
                className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium ${
                  viewMode === t.id
                    ? 'bg-[#092653] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <t.icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {allowSubmit && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
            >
              <Plus className="h-4 w-4 text-[#D9AA43]" />
              <span>{allowOthers ? 'Catat Dinas Luar / Cuti' : 'Ajukan Dinas Luar / Cuti'}</span>
            </button>
          )}
        </div>
      </div>

      {/* MODE 1: TIMELINE MATRIKS PER ORANG */}
      {viewMode === 'MATRIX' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] dark:border-slate-800">
                  <th className="sticky left-0 z-10 min-w-[220px] bg-white py-2.5 pr-3 text-left font-semibold text-[#092653] dark:bg-slate-900 dark:text-white">
                    Pejabat / Pegawai / Pengemudi
                  </th>
                  {daysInMonth.map((d) => {
                    const isTodayCol = d.dateStr === today;
                    return (
                      <th
                        key={d.dateStr}
                        className={`min-w-[30px] px-0.5 py-2 text-center font-mono text-[11px] tabular-nums ${
                          isTodayCol
                            ? 'bg-[#092653] font-bold text-[#D9AA43]'
                            : d.isWeekend
                            ? 'bg-slate-100/80 text-slate-400 dark:bg-slate-800/50 dark:text-slate-500'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {d.dayNum}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={daysInMonth.length + 1} className="py-10 text-center text-slate-500">
                      Tidak ada personil yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((row) => {
                    const rowEntries = monthEntries.filter(
                      (av) =>
                        entryMatchesRow(av, row) &&
                        (statusFilter !== 'ALL' || (av.status !== 'DITOLAK' && av.status !== 'DIBATALKAN'))
                    );
                    const allowCellCreate = canClickEmptyCell(row);
                    return (
                      <tr
                        key={row.key}
                        className="odd:bg-white even:bg-[#F8FAFC]/60 dark:odd:bg-slate-900 dark:even:bg-slate-900/50"
                      >
                        <td className="sticky left-0 z-10 border-r border-[#E5EAF1] bg-inherit py-2 pr-3 dark:border-slate-800">
                          <p className="truncate font-semibold text-[#092653] dark:text-white" title={row.subjekNama}>
                            {row.subjekNama}
                          </p>
                          <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
                            {SUBJECT_LABELS[row.subjekTipe]} · {row.subLabel}
                          </p>
                        </td>
                        {daysInMonth.map((d) => {
                          const match = rowEntries.find(
                            (av) => d.dateStr >= av.tanggalMulai && d.dateStr <= av.tanggalSelesai
                          );
                          const isTodayCol = d.dateStr === today;
                          if (match) {
                            const style = KIND_STYLES[match.jenis];
                            const code = AVAILABILITY_KIND_CODES[match.jenis];
                            const cls = match.status === 'MENUNGGU' ? style.pending : style.solid;
                            return (
                              <td
                                key={d.dateStr}
                                className={`p-0.5 text-center ${
                                  isTodayCol ? 'bg-[#EEF2F8]/80 dark:bg-slate-800/70' : ''
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDecisionNote('');
                                    setDetailEntry(match);
                                  }}
                                  title={`${match.subjekNama} — ${AVAILABILITY_KIND_LABELS[match.jenis]} (${match.status}): ${match.tujuanAtauKeterangan}`}
                                  className={`flex h-7 w-full items-center justify-center rounded border font-mono text-[10px] font-bold transition hover:opacity-85 ${cls}`}
                                >
                                  {code}
                                </button>
                              </td>
                            );
                          }
                          return (
                            <td
                              key={d.dateStr}
                              className={`p-0.5 text-center ${
                                isTodayCol
                                  ? 'bg-[#EEF2F8]/60 dark:bg-slate-800/50'
                                  : d.isWeekend
                                  ? 'bg-slate-100/50 dark:bg-slate-800/20'
                                  : ''
                              }`}
                            >
                              {allowCellCreate ? (
                                <button
                                  type="button"
                                  onClick={() => openCreateModal(row, d.dateStr)}
                                  title={`Catat ketidakhadiran ${row.subjekNama} pada ${d.dateStr}`}
                                  className="h-7 w-full rounded text-transparent transition hover:bg-[#EEF2F8] hover:text-[#092653] dark:hover:bg-slate-800 dark:hover:text-[#D9AA43]"
                                >
                                  +
                                </button>
                              ) : (
                                <div className="h-7 w-full" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Keterangan Kode Matriks */}
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[#E5EAF1] pt-3 text-[11px] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
            {(Object.keys(AVAILABILITY_KIND_LABELS) as AvailabilityKind[]).map((k) => (
              <div key={k} className="flex items-center gap-1.5">
                <span
                  className={`inline-flex h-5 w-7 items-center justify-center rounded border font-mono text-[10px] font-bold ${KIND_STYLES[k].solid}`}
                >
                  {AVAILABILITY_KIND_CODES[k]}
                </span>
                <span>{AVAILABILITY_KIND_LABELS[k]}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-5 w-7 items-center justify-center rounded border border-dashed border-[#092653] bg-[#EEF2F8] font-mono text-[10px] font-bold text-[#092653] dark:border-[#D9AA43] dark:bg-slate-800 dark:text-[#D9AA43]">
                DL
              </span>
              <span>Garis putus-putus = Menunggu Persetujuan</span>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: GRID KALENDER BULANAN */}
      {viewMode === 'GRID' && (
        <div className="overflow-x-auto rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-[780px]">
            <div className="grid grid-cols-7 border-b border-[#E5EAF1] pb-2 text-center text-xs font-semibold text-[#64748B] dark:border-slate-800 dark:text-slate-400">
              {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((h) => (
                <div key={h}>{h}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-[#E5EAF1] border-b border-l border-r border-[#E5EAF1] dark:divide-slate-800 dark:border-slate-800">
              {gridCells.map((cell) => {
                const dayEntries = filteredEntries.filter(
                  (av) =>
                    cell.dateStr >= av.tanggalMulai &&
                    cell.dateStr <= av.tanggalSelesai &&
                    (statusFilter !== 'ALL' || (av.status !== 'DITOLAK' && av.status !== 'DIBATALKAN'))
                );
                const isTodayCell = cell.dateStr === today;
                return (
                  <div
                    key={cell.dateStr}
                    className={`min-h-[120px] p-2 ${
                      cell.inCurrentMonth
                        ? 'bg-white dark:bg-slate-900'
                        : 'bg-[#F8FAFC] opacity-60 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs tabular-nums ${
                          isTodayCell
                            ? 'bg-[#092653] font-bold text-[#D9AA43]'
                            : 'font-medium text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {Number(cell.dateStr.slice(8, 10))}
                      </span>
                      {allowSubmit && (
                        <button
                          type="button"
                          onClick={() => openCreateModal(undefined, cell.dateStr)}
                          title={`Catat dinas luar / cuti pada ${cell.dateStr}`}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-[#092653] dark:hover:bg-slate-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      {dayEntries.slice(0, 3).map((av) => {
                        const style = KIND_STYLES[av.jenis];
                        const cls = av.status === 'MENUNGGU' ? style.pending : style.solid;
                        return (
                          <button
                            key={av.id}
                            type="button"
                            onClick={() => {
                              setDecisionNote('');
                              setDetailEntry(av);
                            }}
                            className={`block w-full truncate rounded-md border px-1.5 py-1 text-left text-[11px] font-medium transition hover:opacity-85 ${cls}`}
                          >
                            <span className="font-mono font-bold">
                              {AVAILABILITY_KIND_CODES[av.jenis]}
                            </span>{' '}
                            {av.subjekNama}
                          </button>
                        );
                      })}
                      {dayEntries.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setViewMode('LIST')}
                          className="text-[10px] font-semibold text-[#183D6B] hover:underline dark:text-[#D9AA43]"
                        >
                          +{dayEntries.length - 3} catatan lagi
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: TABEL DAFTAR & PERSETUJUAN */}
      {viewMode === 'LIST' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
            <div>
              <h3 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Daftar Dinas Luar, Cuti, Diklat &amp; Izin ({formatBulanTahunId(selectedMonth)})
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Menampilkan {monthEntries.length} catatan pada bulan terpilih (10 item per halaman)
              </p>
            </div>
            <TablePagination
              page={safeListPage}
              totalPages={totalListPages}
              onPageChange={setListPage}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Pejabat / Pegawai</th>
                  <th className="py-2.5 pr-4 font-medium">Jenis</th>
                  <th className="py-2.5 pr-4 font-medium">Tanggal &amp; Waktu</th>
                  <th className="py-2.5 pr-4 font-medium">Tujuan / Keterangan</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {pagedList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Tidak ada catatan ketersediaan sesuai filter pada bulan ini.
                    </td>
                  </tr>
                ) : (
                  pagedList.map((av) => {
                    const unit = data.units.find((u) => u.id === av.unitId);
                    const st = STATUS_LABELS[av.status];
                    const canApprove = av.status === 'MENUNGGU' && canApproveAvailability(currentUser, av);
                    const canEdit = canModifyAvailability(currentUser, av);
                    return (
                      <tr
                        key={av.id}
                        onClick={() => {
                          setDecisionNote('');
                          setDetailEntry(av);
                        }}
                        className="cursor-pointer odd:bg-white even:bg-[#F8FAFC] hover:bg-[#EEF2F8] dark:odd:bg-slate-900 dark:even:bg-slate-900/60 dark:hover:bg-slate-800"
                      >
                        <td className="py-3 pr-4 align-top">
                          <p className="font-semibold text-[#092653] dark:text-white">
                            {av.subjekNama}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                            {SUBJECT_LABELS[av.subjekTipe]} · {unit?.kode ?? '-'}
                          </p>
                        </td>
                        <td className="py-3 pr-4 align-top font-semibold">
                          <span className={KIND_STYLES[av.jenis].text}>
                            {AVAILABILITY_KIND_CODES[av.jenis]} · {AVAILABILITY_KIND_LABELS[av.jenis]}
                          </span>
                        </td>
                        <td className="py-3 pr-4 align-top font-mono tabular-nums">
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {formatTanggalId(av.tanggalMulai)}
                            {av.tanggalSelesai > av.tanggalMulai
                              ? ` s.d. ${formatTanggalId(av.tanggalSelesai)}`
                              : ''}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                            {av.sepanjangHari
                              ? 'Sepanjang Hari'
                              : `${av.waktuMulai || '08:00'}–${av.waktuSelesai || '17:00'} WIB`}
                          </p>
                        </td>
                        <td className="max-w-[260px] py-3 pr-4 align-top">
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {av.tujuanAtauKeterangan}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                            {av.nomorSuratTugas ? `ST: ${av.nomorSuratTugas}` : ''}
                            {av.nomorSuratTugas && av.penggantiNama ? ' · ' : ''}
                            {av.penggantiNama ? `Plh: ${av.penggantiNama}` : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4 align-top">
                          <span className={`font-semibold ${st.cls}`}>{st.label}</span>
                        </td>
                        <td
                          className="py-3 text-right align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            {canApprove && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDecide(av, 'DISETUJUI')}
                                  title="Setujui pengajuan"
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDecide(av, 'DITOLAK')}
                                  title="Tolak pengajuan"
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-[11px] font-semibold text-white hover:bg-red-700"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  <span>Tolak</span>
                                </button>
                              </>
                            )}
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(av)}
                                  title="Ubah catatan"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5EAF1] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteAvailability(av.id)}
                                  title="Hapus catatan"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL DETAIL & PERSETUJUAN */}
      <ModalShell
        isOpen={!!detailEntry}
        onClose={() => {
          setDetailEntry(null);
          setDecisionNote('');
        }}
        title={detailEntry ? `${AVAILABILITY_KIND_LABELS[detailEntry.jenis]} · ${detailEntry.subjekNama}` : ''}
        subtitle={
          detailEntry
            ? `${SUBJECT_LABELS[detailEntry.subjekTipe]} · ${
                data.units.find((u) => u.id === detailEntry.unitId)?.nama ?? detailEntry.unitId
              }`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        {detailEntry && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B] dark:text-slate-400">Status Persetujuan</span>
                <span className={`font-semibold ${STATUS_LABELS[detailEntry.status].cls}`}>
                  {STATUS_LABELS[detailEntry.status].label}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B] dark:text-slate-400">Tanggal</span>
                <span className="font-mono font-semibold text-[#092653] dark:text-white">
                  {formatTanggalId(detailEntry.tanggalMulai)}
                  {detailEntry.tanggalSelesai > detailEntry.tanggalMulai
                    ? ` s.d. ${formatTanggalId(detailEntry.tanggalSelesai)}`
                    : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B] dark:text-slate-400">Waktu</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {detailEntry.sepanjangHari
                    ? 'Sepanjang Hari'
                    : `${detailEntry.waktuMulai || '08:00'}–${detailEntry.waktuSelesai || '17:00'} WIB`}
                </span>
              </div>
              <div className="border-t border-[#E5EAF1] pt-2 dark:border-slate-700">
                <p className="text-[#64748B] dark:text-slate-400">Tujuan / Keterangan</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {detailEntry.tujuanAtauKeterangan}
                </p>
              </div>
              {detailEntry.nomorSuratTugas && (
                <div>
                  <p className="text-[#64748B] dark:text-slate-400">Nomor Surat Tugas</p>
                  <p className="mt-0.5 font-mono font-medium text-slate-900 dark:text-white">
                    {detailEntry.nomorSuratTugas}
                  </p>
                </div>
              )}
              {detailEntry.penggantiNama && (
                <div>
                  <p className="text-[#64748B] dark:text-slate-400">Pejabat Pengganti / Plh</p>
                  <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                    {detailEntry.penggantiNama}
                  </p>
                </div>
              )}
              {detailEntry.catatanApproval && (
                <div>
                  <p className="text-[#64748B] dark:text-slate-400">Catatan Persetujuan</p>
                  <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {detailEntry.catatanApproval}
                  </p>
                </div>
              )}
            </div>

            {detailEntry.status === 'MENUNGGU' && canApproveAvailability(currentUser, detailEntry) && (
              <div className="space-y-3 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
                <div>
                  <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                    Catatan Persetujuan / Penolakan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Contoh: Disetujui, harap koordinasikan tugas dengan Plh."
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => handleDecide(detailEntry, 'DITOLAK')}
                    className="h-10 rounded-xl bg-red-600 px-4 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => handleDecide(detailEntry, 'DISETUJUI')}
                    className="h-10 rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Setujui
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <div className="flex gap-2">
                {(canModifyAvailability(currentUser, detailEntry) || isAdmin(currentUser)) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailEntry;
                        setDetailEntry(null);
                        openEditModal(target);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#092653] px-3.5 font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Ubah</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const targetId = detailEntry.id;
                        setDetailEntry(null);
                        await deleteAvailability(targetId);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-300 px-3.5 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailEntry(null)}
                className="h-9 rounded-xl bg-[#092653] px-4 font-semibold text-white hover:bg-[#183D6B]"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* MODAL REKAM / UBAH KETERSEDIAAN */}
      <ModalShell
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingEntry ? 'Ubah Catatan Ketersediaan' : 'Catat Dinas Luar / Cuti / Diklat / Izin'}
        subtitle="Data otomatis terintegrasi dengan pemeriksaan jadwal rapat pimpinan & penugasan pengemudi."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}

          {/* Pilihan Subjek */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                Kategori Personil *
              </label>
              <select
                value={subjekTipe}
                disabled={!allowOthers || !!editingEntry}
                onChange={(e) => {
                  const nextType = e.target.value as AvailabilitySubjectType;
                  if (nextType === 'PIMPINAN') {
                    const first = data.units.find((u) => u.isActive);
                    if (first) applySubjectPreset('PIMPINAN', first.id);
                  } else if (nextType === 'PENGEMUDI') {
                    if (data.drivers[0]) applySubjectPreset('PENGEMUDI', data.drivers[0].id);
                  } else {
                    const firstUser = data.users.find((u) => u.status === 'AKTIF' && u.role !== 'TAMU');
                    if (firstUser) applySubjectPreset('PEGAWAI', firstUser.id);
                  }
                }}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="PIMPINAN">Pejabat Pimpinan (Kakanwil / Kabag / Kabid)</option>
                <option value="PEGAWAI">Pegawai / Sekretaris</option>
                <option value="PENGEMUDI">Pengemudi Kendaraan Dinas</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                Pilih Nama Personil *
              </label>
              {allowOthers && !editingEntry ? (
                <select
                  value={selectedSubjectKey}
                  onChange={(e) => applySubjectPreset(subjekTipe, e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  {subjekTipe === 'PIMPINAN' &&
                    data.units
                      .filter((u) => u.isActive)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.namaPimpinan} ({u.nama})
                        </option>
                      ))}
                  {subjekTipe === 'PENGEMUDI' &&
                    data.drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nama} ({d.noHp})
                      </option>
                    ))}
                  {subjekTipe === 'PEGAWAI' &&
                    data.users
                      .filter((u) => u.status === 'AKTIF' && u.role !== 'TAMU')
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nama} — {u.jabatan}
                        </option>
                      ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={subjekNama}
                  readOnly
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3 font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
                />
              )}
            </div>
          </div>

          {/* Jenis & Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                Jenis Ketidakhadiran *
              </label>
              <select
                value={jenis}
                onChange={(e) => setJenis(e.target.value as AvailabilityKind)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="DINAS_LUAR">Dinas Luar (DL)</option>
                <option value="CUTI">Cuti (CT)</option>
                <option value="DIKLAT">Diklat / Tugas Belajar (DK)</option>
                <option value="IZIN">Izin / Keperluan Lain (IZ)</option>
              </select>
            </div>

            {canDirectApproveInForm && (
              <div>
                <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                  Status Pencatatan
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as AvailabilityStatus)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="DISETUJUI">Langsung Disetujui (Aktif di Kalender)</option>
                  <option value="MENUNGGU">Menunggu Persetujuan</option>
                </select>
              </div>
            )}
          </div>

          {/* Tanggal & Jam */}
          <div className="space-y-3 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                  Tanggal Mulai *
                </label>
                <input
                  type="date"
                  required
                  value={tanggalMulai}
                  onChange={(e) => {
                    setTanggalMulai(e.target.value);
                    if (tanggalSelesai < e.target.value) setTanggalSelesai(e.target.value);
                  }}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                  Tanggal Selesai *
                </label>
                <input
                  type="date"
                  required
                  min={tanggalMulai}
                  value={tanggalSelesai}
                  onChange={(e) => setTanggalSelesai(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={sepanjangHari}
                  onChange={(e) => setSepanjangHari(e.target.checked)}
                  className="h-4 w-4 accent-[#092653]"
                />
                <span>Sepanjang Hari Kerja (Full Day)</span>
              </label>

              {!sepanjangHari && (
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="time"
                      required
                      value={waktuMulai}
                      onChange={(e) => setWaktuMulai(e.target.value)}
                      className="h-9 rounded-lg border border-[#E5EAF1] bg-white pl-8 pr-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <span>s.d.</span>
                  <div className="relative">
                    <Clock className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="time"
                      required
                      value={waktuSelesai}
                      onChange={(e) => setWaktuSelesai(e.target.value)}
                      className="h-9 rounded-lg border border-[#E5EAF1] bg-white pl-8 pr-2 font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
              Tujuan / Keterangan Kegiatan *
            </label>
            <input
              type="text"
              required
              value={tujuanAtauKeterangan}
              onChange={(e) => setTujuanAtauKeterangan(e.target.value)}
              placeholder="Contoh: Rapat Koordinasi Nasional di Jakarta / Cuti Tahunan"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                Nomor Surat Tugas / SK Cuti (Opsional)
              </label>
              <input
                type="text"
                value={nomorSuratTugas}
                onChange={(e) => setNomorSuratTugas(e.target.value)}
                placeholder="Contoh: ST-142/WPB.08/2026"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
                Pejabat Pengganti / Plh (Opsional)
              </label>
              <input
                type="text"
                value={penggantiNama}
                onChange={(e) => setPenggantiNama(e.target.value)}
                placeholder="Contoh: Budi Santoso, S.E., M.Ak. (Plh)"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-10 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : editingEntry ? 'Simpan Perubahan' : 'Simpan Catatan'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
