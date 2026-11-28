import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarPlus, Car, CheckCircle2, Clock, Pencil, ShieldAlert, UserCheck, X } from 'lucide-react';
import { IntegratedVehicleAllocation, useNayaka } from '../../context/NayakaContext';
import {
  detectAgendaConflicts,
  detectLeaderAvailabilityWarnings,
  detectLoanConflicts,
  findAvailableVehicleAndDriver,
  isVirtualLocation,
} from '../../services/conflictEngine';
import { Agenda, AgendaPriority, ConflictDetail, LeaderProposalStatus } from '../../types/nayaka';
import { expandDateRange, formatTanggalId, todayWib } from '../../utils/dateWib';
import { ModalShell } from '../common/ModalShell';

interface RecordAgendaViewProps {
  initialAgenda?: Agenda | null;
  initialDate?: string;
  onDone?: () => void;
  onCancel?: () => void;
}

export const RecordAgendaView: React.FC<RecordAgendaViewProps> = ({
  initialAgenda,
  initialDate,
  onDone,
  onCancel,
}) => {
  const { currentUser, data, saveAgenda, setActiveMenu } = useNayaka();
  const isEditing = !!initialAgenda;

  const [judul, setJudul] = useState(initialAgenda?.judul ?? '');
  const [kategoriId, setKategoriId] = useState(
    initialAgenda?.kategoriId ?? data.categories.find((c) => c.isActive)?.id ?? 'cat-rakor'
  );
  const [unitId, setUnitId] = useState(
    initialAgenda?.unitId ?? currentUser?.unitId ?? 'unit-umum'
  );
  const [pimpinanIds, setPimpinanIds] = useState<string[]>(
    initialAgenda?.pimpinanIds ?? [currentUser?.role === 'SEKRETARIS_KANWIL' ? 'unit-kanwil' : currentUser?.unitId || 'unit-kanwil']
  );
  const [tanggalMulai, setTanggalMulai] = useState(initialAgenda?.tanggal ?? initialDate ?? todayWib());
  const [multiDay, setMultiDay] = useState(false);
  const [tanggalSelesai, setTanggalSelesai] = useState(initialAgenda?.tanggal ?? initialDate ?? todayWib());
  const [waktuMulai, setWaktuMulai] = useState(initialAgenda?.waktuMulai ?? '09:00');
  const [waktuSelesai, setWaktuSelesai] = useState(initialAgenda?.waktuSelesai ?? '11:00');
  const [lokasi, setLokasi] = useState(
    initialAgenda?.lokasi ?? data.settings.meetingRooms[0] ?? 'Ruang Rapat Utama Lt. 2'
  );
  const [prioritas, setPrioritas] = useState<AgendaPriority>(initialAgenda?.prioritas ?? 'SEDANG');
  const [tautanMeeting, setTautanMeeting] = useState(initialAgenda?.tautanMeeting ?? '');
  const [tautanMateri, setTautanMateri] = useState(initialAgenda?.tautanMateri ?? '');
  const [catatanSekretaris, setCatatanSekretaris] = useState(initialAgenda?.catatanSekretaris ?? '');
  const existingLinkedLoan = initialAgenda?.linkedLoanId
    ? data.loans.find((l) => l.id === initialAgenda.linkedLoanId)
    : undefined;
  const [butuhMobilDinas, setButuhMobilDinas] = useState(initialAgenda?.butuhMobilDinas ?? false);
  const [alokasiMobil, setAlokasiMobil] = useState<IntegratedVehicleAllocation | undefined>(() =>
    existingLinkedLoan?.vehicleId
      ? {
          vehicleId: existingLinkedLoan.vehicleId,
          driverId: existingLinkedLoan.driverId,
          tujuanDaerah: existingLinkedLoan.tujuanDaerah,
          alasanPenggunaan: existingLinkedLoan.alasanPenggunaan,
          jumlahPenumpang: existingLinkedLoan.jumlahPenumpang,
        }
      : undefined
  );
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [draftVehicleId, setDraftVehicleId] = useState('');
  const [draftDriverId, setDraftDriverId] = useState('');
  const [draftTujuan, setDraftTujuan] = useState('');
  const [draftAlasan, setDraftAlasan] = useState('');
  const [draftPenumpang, setDraftPenumpang] = useState(2);
  const [vehicleModalError, setVehicleModalError] = useState('');

  const [alasanKoreksi, setAlasanKoreksi] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [serverConflicts, setServerConflicts] = useState<ConflictDetail[]>([]);
  const [saving, setSaving] = useState(false);

  const isSekUnitProposingKanwil =
    currentUser?.role === 'SEKRETARIS_UNIT' && pimpinanIds.includes('unit-kanwil');

  const [statusUsulanPimpinan, setStatusUsulanPimpinan] = useState<LeaderProposalStatus>(
    initialAgenda?.statusUsulanPimpinan ??
      (isSekUnitProposingKanwil ? 'USULAN' : 'DISETUJUI')
  );

  // Live deteksi benturan real-time saat user mengetik (<10ms)
  const liveConflictCheck = useMemo(() => {
    if (!tanggalMulai || !waktuMulai || !waktuSelesai || waktuSelesai <= waktuMulai) {
      return { conflicts: [] as ConflictDetail[], rangeError: '' };
    }
    const range = expandDateRange(tanggalMulai, multiDay ? tanggalSelesai : tanggalMulai, 31);
    if (range.error) return { conflicts: [], rangeError: range.error };
    const conflicts = detectAgendaConflicts(
      {
        ignoreAgendaId: initialAgenda?.id,
        dates: range.dates,
        waktuMulai,
        waktuSelesai,
        pimpinanIds,
        lokasi,
      },
      data.agendas,
      data.units
    );
    return { conflicts, rangeError: '' };
  }, [data.agendas, data.units, initialAgenda?.id, lokasi, multiDay, pimpinanIds, tanggalMulai, tanggalSelesai, waktuMulai, waktuSelesai]);

  const toggleLeader = (uId: string) => {
    setPimpinanIds((prev) =>
      prev.includes(uId) ? prev.filter((id) => id !== uId) : [...prev, uId]
    );
  };

  const handleCloseForm = () => {
    if (onCancel) {
      onCancel();
    } else {
      setActiveMenu('dashboard');
    }
  };

  const usableVehicles = useMemo(
    () => data.vehicles.filter((v) => v.kondisi === 'BAIK' && v.statusOperasional !== 'MAINTENANCE'),
    [data.vehicles]
  );

  const usableDrivers = useMemo(
    () => data.drivers.filter((d) => d.status !== 'LIBUR'),
    [data.drivers]
  );

  const agendaDateRange = useMemo(
    () => expandDateRange(tanggalMulai, multiDay ? tanggalSelesai : tanggalMulai, 31),
    [multiDay, tanggalMulai, tanggalSelesai]
  );

  const leaderAvailabilityWarnings = useMemo(() => {
    if (!tanggalMulai || waktuSelesai <= waktuMulai || agendaDateRange.error || pimpinanIds.length === 0) {
      return [];
    }
    const dates = agendaDateRange.dates.length > 0 ? agendaDateRange.dates : [tanggalMulai];
    return detectLeaderAvailabilityWarnings(
      dates,
      waktuMulai,
      waktuSelesai,
      pimpinanIds,
      data.availabilities,
      data.units
    );
  }, [agendaDateRange.dates, agendaDateRange.error, data.availabilities, data.units, pimpinanIds, tanggalMulai, waktuMulai, waktuSelesai]);

  const openVehicleAllocationModal = () => {
    const dates = agendaDateRange.dates.length > 0 ? agendaDateRange.dates : [tanggalMulai];
    const autoPick = findAvailableVehicleAndDriver(
      dates,
      waktuMulai,
      waktuSelesai,
      data.vehicles,
      data.drivers,
      existingLinkedLoan ? data.loans.filter((l) => l.id !== existingLinkedLoan.id) : data.loans,
      data.availabilities
    );

    setDraftVehicleId(alokasiMobil?.vehicleId || autoPick.vehicle?.id || usableVehicles[0]?.id || '');
    setDraftDriverId(alokasiMobil?.driverId ?? autoPick.driver?.id ?? '');
    setDraftTujuan(alokasiMobil?.tujuanDaerah || lokasi || '');
    setDraftAlasan(
      alokasiMobil?.alasanPenggunaan || (judul.trim() ? `Dukungan Agenda: ${judul.trim()}` : 'Dukungan Agenda Pimpinan')
    );
    setDraftPenumpang(alokasiMobil?.jumlahPenumpang ?? Math.max(1, pimpinanIds.length));
    setVehicleModalError('');
    setVehicleModalOpen(true);
  };

  const liveVehicleModalConflicts = useMemo(() => {
    if (!vehicleModalOpen || !tanggalMulai || waktuSelesai <= waktuMulai) return [] as ConflictDetail[];
    const dates = agendaDateRange.dates.length > 0 ? agendaDateRange.dates : [tanggalMulai];
    if (!draftVehicleId && !draftDriverId) return [] as ConflictDetail[];
    return detectLoanConflicts(
      {
        ignoreLoanId: existingLinkedLoan?.id,
        dates,
        waktuMulai,
        waktuSelesai,
        vehicleId: draftVehicleId || undefined,
        driverId: draftDriverId || undefined,
        equipmentIds: [],
      },
      data.loans,
      data.vehicles,
      data.equipment,
      data.drivers,
      data.availabilities
    );
  }, [
    agendaDateRange.dates,
    data.availabilities,
    data.drivers,
    data.equipment,
    data.loans,
    data.vehicles,
    draftDriverId,
    draftVehicleId,
    existingLinkedLoan?.id,
    tanggalMulai,
    vehicleModalOpen,
    waktuMulai,
    waktuSelesai,
  ]);

  const handleConfirmVehicleModal = (e: React.FormEvent) => {
    e.preventDefault();
    setVehicleModalError('');
    if (!draftVehicleId) {
      setVehicleModalError('Pilih kendaraan dinas terlebih dahulu.');
      return;
    }
    if (liveVehicleModalConflicts.length > 0) {
      setVehicleModalError(liveVehicleModalConflicts[0].alasan);
      return;
    }
    setAlokasiMobil({
      vehicleId: draftVehicleId,
      driverId: draftDriverId || undefined,
      tujuanDaerah: draftTujuan.trim() || lokasi,
      alasanPenggunaan: draftAlasan.trim() || `Dukungan Agenda: ${judul.trim() || 'Kegiatan Pimpinan'}`,
      jumlahPenumpang: draftPenumpang,
    });
    setButuhMobilDinas(true);
    setVehicleModalOpen(false);
  };

  const handleCancelVehicleModal = () => {
    setVehicleModalOpen(false);
    if (!alokasiMobil?.vehicleId && !existingLinkedLoan?.vehicleId) {
      setButuhMobilDinas(false);
    }
  };

  const selectedVehicleObj = data.vehicles.find((v) => v.id === alokasiMobil?.vehicleId);
  const selectedDriverObj = data.drivers.find((d) => d.id === alokasiMobil?.driverId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setServerConflicts([]);
    if (pimpinanIds.length === 0) {
      setSubmitError('Pilih minimal satu pejabat pimpinan yang terlibat.');
      return;
    }

    setSaving(true);
    try {
      const effectiveProposal: LeaderProposalStatus =
        currentUser?.role === 'SEKRETARIS_UNIT' && pimpinanIds.includes('unit-kanwil')
          ? 'USULAN'
          : statusUsulanPimpinan;

      const res = await saveAgenda({
        id: initialAgenda?.id,
        tanggalMulai,
        tanggalSelesai: multiDay ? tanggalSelesai : tanggalMulai,
        waktuMulai,
        waktuSelesai,
        judul,
        kategoriId,
        pimpinanIds,
        unitId,
        lokasi,
        tautanMeeting,
        tautanMateri,
        prioritas,
        statusUsulanPimpinan: effectiveProposal,
        catatanSekretaris,
        butuhMobilDinas,
        alokasiMobil: butuhMobilDinas ? alokasiMobil : undefined,
        alasanKoreksi,
      });

      if (!res.ok) {
        setSubmitError(res.error || 'Gagal menyimpan agenda.');
        if (res.conflicts) setServerConflicts(res.conflicts);
        return;
      }

      if (onDone) {
        onDone();
      } else {
        setActiveMenu('dashboard');
      }
    } finally {
      setSaving(false);
    }
  };

  const activeConflicts = serverConflicts.length > 0 ? serverConflicts : liveConflictCheck.conflicts;

  return (
    <div className="mx-auto max-w-4xl rounded-2xl border border-[#E5EAF1] bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Header form dengan tombol (x) kanan atas */}
      <div className="flex items-start justify-between gap-4 border-b border-[#E5EAF1] px-6 py-4 dark:border-slate-800">
        <div>
          <h2 className="font-display text-lg font-bold text-[#092653] dark:text-white">
            {isEditing ? 'Ubah Agenda Kegiatan' : 'Rekam Agenda Baru (Cepat < 10 Detik)'}
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Deteksi benturan otomatis terhadap pejabat pimpinan & ruang rapat fisik (maks. 31 hari).
          </p>
        </div>
        <button
          type="button"
          onClick={handleCloseForm}
          aria-label="Tutup form agenda"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        {/* Status Deteksi Anti-Bentrok Live */}
        {liveConflictCheck.rangeError ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{liveConflictCheck.rangeError}</span>
          </div>
        ) : activeConflicts.length > 0 ? (
          <div className="space-y-1.5 rounded-xl border border-red-300 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
              <span>Ditemukan {activeConflicts.length} Benturan Jadwal (Penyimpanan Diblokir):</span>
            </div>
            <ul className="list-inside list-disc space-y-1 pl-1">
              {activeConflicts.slice(0, 5).map((c, idx) => (
                <li key={idx}>
                  <strong>{c.tanggal}</strong> ({c.waktu}) — {c.alasan} dengan agenda <em>"{c.konflikDengan}"</em>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Jadwal bebas benturan
              {isVirtualLocation(lokasi) ? ' (Lokasi Virtual/Zoom dikecualikan dari cek ruangan fisik).' : '.'}
            </span>
          </div>
        )}

        {leaderAvailabilityWarnings.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                Peringatan Ketersediaan Pimpinan ({leaderAvailabilityWarnings.length}):
              </span>
            </div>
            <ul className="list-inside list-disc space-y-1 pl-1">
              {leaderAvailabilityWarnings.slice(0, 4).map((w, idx) => (
                <li key={idx}>
                  <span className="font-mono font-semibold">{formatTanggalId(w.tanggal)}</span> ({w.waktuLabel}) —{' '}
                  <strong>{w.unitNama}</strong> tercatat <strong>{w.jenisLabel}</strong> ({w.keterangan})
                  {w.penggantiNama ? ` · Plh: ${w.penggantiNama}` : ''}
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Agenda tetap dapat disimpan bila dilaksanakan secara virtual atau diwakilkan oleh pejabat pengganti (Plh).
            </p>
          </div>
        )}

        {submitError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {submitError}
          </div>
        )}

        {/* Judul & Kategori */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nama / Judul Kegiatan *
            </label>
            <input
              type="text"
              required
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: Rapat Koordinasi Evaluasi APBN Triwulan IV"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-sm outline-none focus:border-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Kategori Kegiatan *
            </label>
            <select
              value={kategoriId}
              onChange={(e) => setKategoriId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {data.categories
                .filter((c) => c.isActive)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Tanggal, Multi-Hari, Waktu */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-800/50">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              {multiDay ? 'Tanggal Mulai *' : 'Tanggal Kegiatan *'}
            </label>
            <input
              type="date"
              required
              value={tanggalMulai}
              onChange={(e) => {
                setTanggalMulai(e.target.value);
                if (!multiDay || tanggalSelesai < e.target.value) setTanggalSelesai(e.target.value);
              }}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Multi-Hari (≤31)
              </label>
              {!isEditing && (
                <input
                  type="checkbox"
                  checked={multiDay}
                  onChange={(e) => setMultiDay(e.target.checked)}
                  className="h-4 w-4 accent-[#092653]"
                />
              )}
            </div>
            <input
              type="date"
              disabled={!multiDay || isEditing}
              min={tanggalMulai}
              value={multiDay ? tanggalSelesai : tanggalMulai}
              onChange={(e) => setTanggalSelesai(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Jam Mulai (WIB) *
            </label>
            <div className="relative">
              <Clock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="time"
                required
                value={waktuMulai}
                onChange={(e) => setWaktuMulai(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white pl-9 pr-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Jam Selesai (WIB) *
            </label>
            <div className="relative">
              <Clock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="time"
                required
                value={waktuSelesai}
                onChange={(e) => setWaktuSelesai(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white pl-9 pr-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        {/* Pejabat Pimpinan Terlibat */}
        <div>
          <label className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Pejabat Pimpinan yang Dipantau / Hadir (Kepala Kanwil & Kepala Bagian/Bidang) *
          </label>
          <div className="flex flex-wrap gap-2">
            {data.units
              .filter((u) => u.isActive)
              .map((u) => {
                const selected = pimpinanIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleLeader(u.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                      selected
                        ? 'border-[#092653] bg-[#092653] text-white dark:border-[#D9AA43] dark:bg-[#D9AA43] dark:text-[#092653]'
                        : 'border-[#E5EAF1] bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {u.nama} ({u.namaPimpinan})
                  </button>
                );
              })}
          </div>
        </div>

        {/* Unit Pengusul, Lokasi, Prioritas */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Unit Penyelenggara / Pengusul
            </label>
            <select
              value={unitId}
              disabled={currentUser?.role === 'SEKRETARIS_UNIT'}
              onChange={(e) => setUnitId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800"
            >
              {data.units
                .filter((u) => u.isActive)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Ruangan / Lokasi *
            </label>
            <input
              type="text"
              required
              list="nayaka-rooms-list"
              value={lokasi}
              onChange={(e) => setLokasi(e.target.value)}
              placeholder="Pilih ruangan atau ketik lokasi..."
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <datalist id="nayaka-rooms-list">
              {data.settings.meetingRooms.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tingkat Prioritas
            </label>
            <select
              value={prioritas}
              onChange={(e) => setPrioritas(e.target.value as AgendaPriority)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="TINGGI">Tinggi (Merah · Wajib Kakanwil)</option>
              <option value="SEDANG">Sedang (Kuning/Biru · Dapat Diwakilkan)</option>
              <option value="RENDAH">Rendah (Hijau · Internal/Reguler)</option>
            </select>
          </div>
        </div>

        {/* Tautan Virtual & Materi */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tautan Virtual Meeting (Opsional)
            </label>
            <input
              type="url"
              value={tautanMeeting}
              onChange={(e) => setTautanMeeting(e.target.value)}
              placeholder="https://zoom.us/j/..."
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tautan Bahan Rapat (Opsional)
            </label>
            <input
              type="url"
              value={tautanMateri}
              onChange={(e) => setTautanMateri(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        {/* Catatan & Alokasi Mobil Dinas Terintegrasi */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Catatan Sekretaris / Keterangan
            </label>
            <input
              type="text"
              value={catatanSekretaris}
              onChange={(e) => setCatatanSekretaris(e.target.value)}
              placeholder="Informasi pendampingan, pakaian dinas, dll."
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div
            onClick={() => openVehicleAllocationModal()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openVehicleAllocationModal();
              }
            }}
            className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-2.5 transition-colors ${
              butuhMobilDinas
                ? 'border-[#092653] bg-[#EEF2F8]/70 dark:border-[#D9AA43] dark:bg-slate-800'
                : 'border-[#E5EAF1] bg-[#F8FAFC] hover:border-[#092653]/50 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-[#D9AA43]/60'
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <Car className="h-5 w-5 shrink-0 text-[#092653] dark:text-[#D9AA43]" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#092653] dark:text-white">
                  Alokasi Mobil Dinas Terintegrasi
                </p>
                {butuhMobilDinas && selectedVehicleObj ? (
                  <p className="truncate text-[11px] font-medium text-[#183D6B] dark:text-[#D9AA43]">
                    {selectedVehicleObj.nama} ({selectedVehicleObj.nopol}) ·{' '}
                    {selectedDriverObj ? `Driver: ${selectedDriverObj.nama}` : 'Tanpa driver khusus'}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Klik untuk pilih kendaraan &amp; driver secara langsung
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              {butuhMobilDinas && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openVehicleAllocationModal();
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#092653]/30 bg-white px-2.5 text-[11px] font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-[#D9AA43]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Ubah</span>
                </button>
              )}
              <input
                type="checkbox"
                checked={butuhMobilDinas}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  if (e.target.checked) {
                    openVehicleAllocationModal();
                  } else {
                    setButuhMobilDinas(false);
                    setAlokasiMobil(undefined);
                  }
                }}
                aria-label="Aktifkan alokasi mobil dinas terintegrasi"
                className="h-5 w-5 cursor-pointer accent-[#092653]"
              />
            </div>
          </div>
        </div>

        {(currentUser?.role === 'SEKRETARIS_KANWIL' ||
          currentUser?.role === 'ADMIN' ||
          (currentUser?.role === 'SEKRETARIS_UNIT' && !isSekUnitProposingKanwil)) && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Status Kehadiran Pimpinan
            </label>
            <select
              value={statusUsulanPimpinan}
              onChange={(e) => setStatusUsulanPimpinan(e.target.value as LeaderProposalStatus)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="DISETUJUI">Terkonfirmasi Hadir (Disetujui)</option>
              <option value="TIDAK_PERLU">Agenda Internal / Tidak Perlu Konfirmasi</option>
              <option value="USULAN">Usulkan Persetujuan Pimpinan</option>
            </select>
          </div>
        )}

        {isEditing && currentUser?.role === 'ADMIN' && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Alasan Koreksi Data (Dicatat ke Audit Log)
            </label>
            <input
              type="text"
              value={alasanKoreksi}
              onChange={(e) => setAlasanKoreksi(e.target.value)}
              placeholder="Contoh: Penyesuaian jam atas arahan Sekretaris Kanwil"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        )}

        {/* Footer Form dengan Tombol Batal & Simpan */}
        <div className="flex items-center justify-end gap-3 border-t border-[#E5EAF1] pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={handleCloseForm}
            className="h-10 rounded-xl border border-[#092653] px-5 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || activeConflicts.length > 0 || !!liveConflictCheck.rangeError}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CalendarPlus className="h-4 w-4 text-[#D9AA43]" />
            <span>{saving ? 'Menyimpan...' : isEditing ? 'Simpan Perubahan' : 'Simpan Agenda'}</span>
          </button>
        </div>
      </form>

      {/* Pop-up Modal Form Peminjaman Kendaraan Terintegrasi */}
      <ModalShell
        isOpen={vehicleModalOpen}
        onClose={handleCancelVehicleModal}
        title="Form Peminjaman Kendaraan Dinas Terintegrasi"
        subtitle={`Jadwal tersinkron: ${formatTanggalId(tanggalMulai, true)}${
          multiDay && tanggalSelesai > tanggalMulai ? ` s.d. ${formatTanggalId(tanggalSelesai, false)}` : ''
        } · ${waktuMulai}–${waktuSelesai} WIB`}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleConfirmVehicleModal} className="space-y-4">
          {liveVehicleModalConflicts.length > 0 ? (
            <div className="space-y-1 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                <span>Benturan Peminjaman Terdeteksi:</span>
              </div>
              <ul className="list-inside list-disc space-y-0.5">
                {liveVehicleModalConflicts.slice(0, 4).map((c, idx) => (
                  <li key={idx}>
                    {c.tanggal} ({c.waktu}): {c.alasan}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Kendaraan dan pengemudi tersedia tanpa benturan pada jam agenda.</span>
            </div>
          )}

          {vehicleModalError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {vehicleModalError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#092653] dark:text-slate-200">
                <Car className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Pilih Kendaraan Dinas *</span>
              </label>
              <select
                required
                value={draftVehicleId}
                onChange={(e) => setDraftVehicleId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">-- Pilih Kendaraan Dinas --</option>
                {usableVehicles.map((v) => {
                  const dates = agendaDateRange.dates.length > 0 ? agendaDateRange.dates : [tanggalMulai];
                  const busy =
                    detectLoanConflicts(
                      {
                        ignoreLoanId: existingLinkedLoan?.id,
                        dates,
                        waktuMulai,
                        waktuSelesai,
                        vehicleId: v.id,
                        equipmentIds: [],
                      },
                      data.loans,
                      data.vehicles,
                      data.equipment,
                      data.drivers,
                      data.availabilities
                    ).length > 0;
                  return (
                    <option key={v.id} value={v.id}>
                      {v.nama} ({v.nopol}) · Kap. {v.kapasitas} — {busy ? 'Bentrok di jam ini' : 'Tersedia'}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#092653] dark:text-slate-200">
                <UserCheck className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Pilih Pengemudi (Driver)</span>
              </label>
              <select
                value={draftDriverId}
                onChange={(e) => setDraftDriverId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">-- Tanpa Penugasan Driver Khusus --</option>
                {usableDrivers.map((d) => {
                  const dates = agendaDateRange.dates.length > 0 ? agendaDateRange.dates : [tanggalMulai];
                  const driverConflicts = detectLoanConflicts(
                    {
                      ignoreLoanId: existingLinkedLoan?.id,
                      dates,
                      waktuMulai,
                      waktuSelesai,
                      driverId: d.id,
                      equipmentIds: [],
                    },
                    data.loans,
                    data.vehicles,
                    data.equipment,
                    data.drivers,
                    data.availabilities
                  );
                  const conflictLabel =
                    driverConflicts.length > 0
                      ? driverConflicts[0].alasan.includes('sedang')
                        ? driverConflicts[0].alasan.replace(`Pengemudi ${d.nama} `, '')
                        : 'Bertugas di jam ini'
                      : 'Tersedia';
                  return (
                    <option key={d.id} value={d.id}>
                      {d.nama} ({d.noHp}) — {conflictLabel}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tujuan / Lokasi Penjemputan *
              </label>
              <input
                type="text"
                required
                value={draftTujuan}
                onChange={(e) => setDraftTujuan(e.target.value)}
                placeholder="Contoh: Bandara Radin Inten II / Pemprov Lampung"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Jumlah Penumpang
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={draftPenumpang}
                onChange={(e) => setDraftPenumpang(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Keperluan / Alasan Penggunaan *
            </label>
            <input
              type="text"
              required
              value={draftAlasan}
              onChange={(e) => setDraftAlasan(e.target.value)}
              placeholder="Contoh: Dukungan Agenda Rapat Koordinasi Kepala Kanwil"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={handleCancelVehicleModal}
              className="h-10 rounded-xl border border-[#092653] px-4 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={liveVehicleModalConflicts.length > 0 || !draftVehicleId}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Car className="h-4 w-4 text-[#D9AA43]" />
              <span>Simpan Pilihan Kendaraan &amp; Driver</span>
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
