import React, { useMemo, useState } from 'react';
import { AlertTriangle, Car, CheckCircle2, Laptop, MessageCircle, ShieldAlert } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { detectLoanConflicts } from '../../services/conflictEngine';
import { buildAdminNewLoanWaLink } from '../../services/whatsapp';
import { ConflictDetail, Loan, LoanType } from '../../types/nayaka';
import { expandDateRange, todayWib } from '../../utils/dateWib';
import { ModalShell } from '../common/ModalShell';

interface LoanRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoanRequestModal: React.FC<LoanRequestModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, data, submitLoan } = useNayaka();
  const today = todayWib();

  const [jenisPeminjaman, setJenisPeminjaman] = useState<LoanType>('KENDARAAN');
  const [tanggalMulai, setTanggalMulai] = useState(today);
  const [multiDay, setMultiDay] = useState(false);
  const [tanggalSelesai, setTanggalSelesai] = useState(today);
  const [waktuMulai, setWaktuMulai] = useState('08:30');
  const [waktuSelesai, setWaktuSelesai] = useState('16:00');
  const [vehicleId, setVehicleId] = useState(data.vehicles.find((v) => v.kondisi === 'BAIK')?.id ?? '');
  const [equipmentIds, setEquipmentIds] = useState<string[]>([]);
  const [usulanDriverId, setUsulanDriverId] = useState(
    data.drivers.find((d) => d.status === 'TERSEDIA')?.id ?? ''
  );
  const [tujuanDaerah, setTujuanDaerah] = useState('');
  const [alasanPenggunaan, setAlasanPenggunaan] = useState('');
  const [jumlahPenumpang, setJumlahPenumpang] = useState(3);
  const [error, setError] = useState('');
  const [serverConflicts, setServerConflicts] = useState<ConflictDetail[]>([]);
  const [saving, setSaving] = useState(false);
  const [submittedLoan, setSubmittedLoan] = useState<Loan | null>(null);

  const usableVehicles = data.vehicles.filter((v) => v.kondisi === 'BAIK' && v.statusOperasional !== 'MAINTENANCE');
  const usableEquipment = data.equipment.filter((e) => e.kondisi === 'BAIK' && e.statusOperasional !== 'MAINTENANCE');

  const liveCheck = useMemo(() => {
    if (!tanggalMulai || !waktuMulai || !waktuSelesai || waktuSelesai <= waktuMulai) {
      return { conflicts: [] as ConflictDetail[], rangeError: '' };
    }
    const range = expandDateRange(tanggalMulai, multiDay ? tanggalSelesai : tanggalMulai, 31);
    if (range.error) return { conflicts: [], rangeError: range.error };

    const activeVehicle = jenisPeminjaman === 'PERALATAN' ? undefined : vehicleId || undefined;
    const activeEq = jenisPeminjaman === 'KENDARAAN' ? [] : equipmentIds;

    const conflicts = detectLoanConflicts(
      {
        dates: range.dates,
        waktuMulai,
        waktuSelesai,
        vehicleId: activeVehicle,
        equipmentIds: activeEq,
      },
      data.loans,
      data.vehicles,
      data.equipment,
      data.drivers,
      data.availabilities
    );
    return { conflicts, rangeError: '' };
  }, [data.availabilities, data.drivers, data.equipment, data.loans, data.vehicles, equipmentIds, jenisPeminjaman, multiDay, tanggalMulai, tanggalSelesai, vehicleId, waktuMulai, waktuSelesai]);

  const proposedDriverWarnings = useMemo(() => {
    if (jenisPeminjaman === 'PERALATAN' || !usulanDriverId || !tanggalMulai || waktuSelesai <= waktuMulai) {
      return [] as ConflictDetail[];
    }
    const range = expandDateRange(tanggalMulai, multiDay ? tanggalSelesai : tanggalMulai, 31);
    if (range.error) return [] as ConflictDetail[];
    return detectLoanConflicts(
      {
        dates: range.dates,
        waktuMulai,
        waktuSelesai,
        driverId: usulanDriverId,
        equipmentIds: [],
      },
      data.loans,
      data.vehicles,
      data.equipment,
      data.drivers,
      data.availabilities
    );
  }, [data.availabilities, data.drivers, data.equipment, data.loans, data.vehicles, jenisPeminjaman, multiDay, tanggalMulai, tanggalSelesai, usulanDriverId, waktuMulai, waktuSelesai]);

  const toggleEq = (id: string) => {
    setEquipmentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const resetAndClose = () => {
    setSubmittedLoan(null);
    setError('');
    setServerConflicts([]);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setServerConflicts([]);

    const activeVehicle = jenisPeminjaman === 'PERALATAN' ? undefined : vehicleId || undefined;
    const activeEq = jenisPeminjaman === 'KENDARAAN' ? [] : equipmentIds;

    setSaving(true);
    try {
      const res = await submitLoan({
        tanggalMulai,
        tanggalSelesai: multiDay ? tanggalSelesai : tanggalMulai,
        waktuMulai,
        waktuSelesai,
        jenisPeminjaman,
        tujuanDaerah,
        alasanPenggunaan,
        jumlahPenumpang,
        vehicleId: activeVehicle,
        equipmentIds: activeEq,
        usulanDriverId: activeVehicle ? usulanDriverId : undefined,
      });

      if (!res.ok) {
        setError(res.error || 'Gagal mengajukan peminjaman.');
        if (res.conflicts) setServerConflicts(res.conflicts);
        return;
      }

      if (res.createdLoans && res.createdLoans.length > 0) {
        setSubmittedLoan(res.createdLoans[0]);
      } else {
        resetAndClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const activeConflicts = serverConflicts.length > 0 ? serverConflicts : liveCheck.conflicts;

  const waUrlForAdmin = useMemo(() => {
    if (!submittedLoan) return '';
    const unitName = data.units.find((u) => u.id === submittedLoan.unitId)?.nama ?? '-';
    const veh = data.vehicles.find((v) => v.id === submittedLoan.vehicleId);
    const eqNames = (Array.isArray(submittedLoan.equipmentIds) ? submittedLoan.equipmentIds : [])
      .map((id) => data.equipment.find((e) => e.id === id)?.nama)
      .filter(Boolean);
    const summary = [veh ? `${veh.nama} (${veh.nopol})` : '', ...eqNames].filter(Boolean).join(', ');
    return buildAdminNewLoanWaLink(
      data.settings,
      submittedLoan,
      currentUser?.nama ?? 'Pegawai',
      unitName,
      summary
    );
  }, [currentUser, data.equipment, data.settings, data.units, data.vehicles, submittedLoan]);

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={resetAndClose}
      title={submittedLoan ? 'Permohonan Peminjaman Terkirim' : 'Ajukan Peminjaman Mobil & Peralatan'}
      subtitle="Pengajuan cepat < 10 detik · Deteksi anti-bentrok hingga 31 hari berturut-turut"
      maxWidthClass="max-w-3xl"
    >
      {submittedLoan ? (
        <div className="space-y-4 py-2">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">Permohonan berhasil disimpan & menunggu persetujuan.</p>
              <p className="mt-1 text-xs">
                Anda dapat langsung mengirimkan pesan WhatsApp notifikasi ke Admin TURT / Pengelola Armada agar segera diproses.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <a
              href={waUrlForAdmin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Kirim WhatsApp ke {data.settings.waAdminName}</span>
            </a>
            <button
              type="button"
              onClick={resetAndClose}
              className="h-10 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B]"
            >
              Selesai & Tutup
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Jenis Peminjaman */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'KENDARAAN', label: 'Mobil Dinas', icon: Car },
                { id: 'PERALATAN', label: 'Peralatan Elektronik', icon: Laptop },
                { id: 'GABUNGAN', label: 'Mobil + Peralatan', icon: Car },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setJenisPeminjaman(opt.id)}
                className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors ${
                  jenisPeminjaman === opt.id
                    ? 'border-[#092653] bg-[#092653] text-white dark:border-[#D9AA43] dark:bg-[#D9AA43] dark:text-[#092653]'
                    : 'border-[#E5EAF1] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <opt.icon className="h-4 w-4" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          {/* Cek Konflik Live */}
          {liveCheck.rangeError ? (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{liveCheck.rangeError}</span>
            </div>
          ) : activeConflicts.length > 0 ? (
            <div className="space-y-1 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Terdeteksi {activeConflicts.length} Benturan Pemakaian Aset:</span>
              </div>
              <ul className="list-inside list-disc space-y-0.5">
                {activeConflicts.slice(0, 4).map((c, idx) => (
                  <li key={idx}>
                    {c.tanggal} ({c.waktu}): {c.alasan}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Aset tersedia dan bebas benturan pada rentang waktu yang dipilih.</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Tanggal & Jam */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal Mulai *</label>
              <input
                type="date"
                required
                value={tanggalMulai}
                onChange={(e) => {
                  setTanggalMulai(e.target.value);
                  if (!multiDay || tanggalSelesai < e.target.value) setTanggalSelesai(e.target.value);
                }}
                className="h-9 w-full rounded-lg border border-[#E5EAF1] bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium">Multi-Hari (≤31)</label>
                <input
                  type="checkbox"
                  checked={multiDay}
                  onChange={(e) => setMultiDay(e.target.checked)}
                  className="h-4 w-4 accent-[#092653]"
                />
              </div>
              <input
                type="date"
                disabled={!multiDay}
                min={tanggalMulai}
                value={multiDay ? tanggalSelesai : tanggalMulai}
                onChange={(e) => setTanggalSelesai(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#E5EAF1] bg-white px-2.5 font-mono text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jam Mulai *</label>
              <input
                type="time"
                required
                value={waktuMulai}
                onChange={(e) => setWaktuMulai(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#E5EAF1] bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jam Selesai *</label>
              <input
                type="time"
                required
                value={waktuSelesai}
                onChange={(e) => setWaktuSelesai(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#E5EAF1] bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {/* Pilihan Kendaraan & Driver */}
          {jenisPeminjaman !== 'PERALATAN' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Pilih Kendaraan Dinas *</label>
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">-- Pilih Kendaraan --</option>
                  {usableVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nama} ({v.nopol}) · Kapasitas {v.kapasitas}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Usulan Pengemudi (Opsional)</label>
                <select
                  value={usulanDriverId}
                  onChange={(e) => setUsulanDriverId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">-- Ditentukan Pengelola Armada --</option>
                  {data.drivers
                    .filter((d) => d.status !== 'LIBUR')
                    .map((d) => {
                      const range = expandDateRange(tanggalMulai, multiDay ? tanggalSelesai : tanggalMulai, 31);
                      const dConflicts =
                        !range.error && tanggalMulai && waktuSelesai > waktuMulai
                          ? detectLoanConflicts(
                              {
                                dates: range.dates,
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
                            )
                          : [];
                      const tag =
                        dConflicts.length > 0
                          ? dConflicts[0].alasan.includes('sedang')
                            ? dConflicts[0].alasan.replace(`Pengemudi ${d.nama} `, '')
                            : 'Bertugas'
                          : d.status;
                      return (
                        <option key={d.id} value={d.id}>
                          {d.nama} ({tag})
                        </option>
                      );
                    })}
                </select>
              </div>
            </div>
          )}

          {proposedDriverWarnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                Catatan Usulan Pengemudi: {proposedDriverWarnings[0].alasan} pada {proposedDriverWarnings[0].tanggal}.
                Pengelola armada dapat menunjuk pengemudi lain saat persetujuan.
              </span>
            </div>
          )}

          {/* Pilihan Peralatan Elektronik (Laptop, Kamera, Proyektor) */}
          {jenisPeminjaman !== 'KENDARAAN' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium">
                Pilih Peralatan Elektronik (Laptop, Kamera, Proyektor) *
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {usableEquipment.map((eq) => {
                  const checked = equipmentIds.includes(eq.id);
                  return (
                    <button
                      key={eq.id}
                      type="button"
                      onClick={() => toggleEq(eq.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                        checked
                          ? 'border-[#092653] bg-[#092653] text-white dark:border-[#D9AA43] dark:bg-[#D9AA43] dark:text-[#092653]'
                          : 'border-[#E5EAF1] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{eq.nama}</p>
                        <p className={`truncate text-[11px] ${checked ? 'opacity-85' : 'text-slate-500'}`}>
                          {eq.kategori} · {eq.kode}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tujuan, Penumpang, Alasan */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Lokasi / Daerah Tujuan *</label>
              <input
                type="text"
                required
                value={tujuanDaerah}
                onChange={(e) => setTujuanDaerah(e.target.value)}
                placeholder="Contoh: Kota Metro / KPPN Kotabumi / Aula Kanwil"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jumlah Penumpang</label>
              <input
                type="number"
                min={0}
                max={20}
                value={jumlahPenumpang}
                onChange={(e) => setJumlahPenumpang(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Alasan / Keperluan Penggunaan *</label>
            <input
              type="text"
              required
              value={alasanPenggunaan}
              onChange={(e) => setAlasanPenggunaan(e.target.value)}
              placeholder="Contoh: Monitoring penyaluran DAK Fisik & dokumentasi kegiatan"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={resetAndClose}
              className="h-10 rounded-xl border border-[#092653] px-4 text-xs font-semibold text-[#092653] dark:border-slate-600 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || activeConflicts.length > 0 || !!liveCheck.rangeError}
              className="h-10 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {saving ? 'Mengajukan...' : 'Kirim Permohonan'}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
};
