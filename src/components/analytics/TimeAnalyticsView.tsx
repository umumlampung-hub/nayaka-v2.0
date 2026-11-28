import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Car, Clock, Laptop } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { durationHours, getMonthPrefix, todayWib } from '../../utils/dateWib';
import { isAgendaInUnitScope, isLoanInUnitScope } from '../../utils/rbac';
import { paginateItems, TablePagination } from '../common/TablePagination';
import { FleetComplianceAndFuelPanel } from '../fleet/FleetComplianceAndFuelPanel';

export const TimeAnalyticsView: React.FC = () => {
  const { currentUser, data } = useNayaka();
  const [monthFilter, setMonthFilter] = useState<string>(getMonthPrefix(todayWib()));
  const [scope, setScope] = useState<'MONTH' | 'ALL'>('MONTH');
  const [vehiclePage, setVehiclePage] = useState(1);

  const isUnitLeader = currentUser?.role === 'KEPALA_BAGIAN';
  const currentUnit = useMemo(
    () => data.units.find((u) => u.id === currentUser?.unitId),
    [currentUser?.unitId, data.units]
  );

  const agendas = useMemo(() => {
    return data.agendas.filter((a) => {
      if (a.status === 'DIBATALKAN') return false;
      if (isUnitLeader && !isAgendaInUnitScope(currentUser, a)) return false;
      if (scope === 'MONTH' && !a.tanggal.startsWith(monthFilter)) return false;
      return true;
    });
  }, [currentUser, data.agendas, isUnitLeader, monthFilter, scope]);

  const loans = useMemo(() => {
    return data.loans.filter((l) => {
      if (l.status === 'DITOLAK' || l.status === 'DIBATALKAN') return false;
      if (isUnitLeader && !isLoanInUnitScope(currentUser, l, data.agendas)) return false;
      if (scope === 'MONTH' && !l.tanggal.startsWith(monthFilter)) return false;
      return true;
    });
  }, [currentUser, data.agendas, data.loans, isUnitLeader, monthFilter, scope]);

  // Beban jam per pejabat pimpinan
  const leaderWorkloads = useMemo(() => {
    const map: Record<string, { nama: string; count: number; hours: number }> = {};
    const targetUnits = isUnitLeader
      ? data.units.filter((u) => u.id === currentUser?.unitId)
      : data.units;

    targetUnits.forEach((u) => {
      map[u.id] = { nama: `${u.nama} (${u.namaPimpinan})`, count: 0, hours: 0 };
    });

    agendas.forEach((a) => {
      const h = durationHours(a.waktuMulai, a.waktuSelesai);
      const leaders = Array.isArray(a.pimpinanIds) ? a.pimpinanIds : [];
      leaders.forEach((pid) => {
        if (isUnitLeader && pid !== currentUser?.unitId) return;
        if (!map[pid]) map[pid] = { nama: pid, count: 0, hours: 0 };
        map[pid].count += 1;
        map[pid].hours = Number((map[pid].hours + h).toFixed(1));
      });
    });

    return Object.values(map).sort((a, b) => b.hours - a.hours);
  }, [agendas, currentUser?.unitId, data.units, isUnitLeader]);

  // Distribusi kategori untuk Donut SVG
  const categoryStats = useMemo(() => {
    const counts: Record<string, number> = {};
    agendas.forEach((a) => {
      counts[a.kategoriId] = (counts[a.kategoriId] || 0) + 1;
    });
    const total = Math.max(1, agendas.length);
    return data.categories.map((cat, idx) => {
      const count = counts[cat.id] || 0;
      const palette = ['#092653', '#D9AA43', '#183D6B', '#0F766E', '#64748B'];
      return {
        id: cat.id,
        nama: cat.nama,
        count,
        pct: Math.round((count / total) * 100),
        color: cat.warna || palette[idx % palette.length],
      };
    });
  }, [agendas, data.categories]);

  // Utilisasi kendaraan + jarak odometer
  const vehicleStats = useMemo(() => {
    const list = data.vehicles.map((v) => {
      const vLoans = loans.filter((l) => l.vehicleId === v.id);
      const totalHours = vLoans.reduce((acc, l) => acc + durationHours(l.waktuMulai, l.waktuSelesai), 0);
      const totalKm = vLoans.reduce((acc, l) => {
        const h = data.handovers.find((ho) => ho.loanId === l.id);
        if (h && h.odometerAkhir !== undefined && h.odometerAwal !== undefined) {
          return acc + Math.max(0, h.odometerAkhir - h.odometerAwal);
        }
        return acc;
      }, 0);
      return {
        vehicle: v,
        trips: vLoans.length,
        hours: Number(totalHours.toFixed(1)),
        km: totalKm,
      };
    });
    return isUnitLeader ? list.filter((item) => item.trips > 0) : list;
  }, [data.handovers, data.vehicles, isUnitLeader, loans]);

  useEffect(() => {
    setVehiclePage(1);
  }, [monthFilter, scope]);

  const {
    pagedItems: pagedVehicleStats,
    safePage: safeVehiclePage,
    totalPages: totalVehiclePages,
  } = useMemo(() => paginateItems(vehicleStats, vehiclePage), [vehiclePage, vehicleStats]);

  const maxLeaderHours = Math.max(1, ...leaderWorkloads.map((w) => w.hours));
  const totalAgendaHours = Number(
    agendas.reduce((s, a) => s + durationHours(a.waktuMulai, a.waktuSelesai), 0).toFixed(1)
  );

  // Build SVG Donut arcs
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offsetAccum = 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Analitik Beban Waktu & Pemanfaatan Aset
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {isUnitLeader && currentUnit
              ? `Lingkup ${currentUnit.nama} — Distribusi jam agenda unit, kategori kegiatan, dan pemakaian aset`
              : 'Distribusi jam agenda pimpinan, komposisi kategori kegiatan, dan utilisasi armada/peralatan'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setScope('MONTH')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                scope === 'MONTH' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Per Bulan
            </button>
            <button
              type="button"
              onClick={() => setScope('ALL')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                scope === 'ALL' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Semua Periode
            </button>
          </div>
          {scope === 'MONTH' && (
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => e.target.value && setMonthFilter(e.target.value)}
              className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          )}
        </div>
      </div>

      {/* Ringkasan Angka */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
            <span>Total Jam Agenda</span>
            <Clock className="h-4 w-4 text-[#D9AA43]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#092653] dark:text-white">
            {totalAgendaHours} <span className="text-sm font-normal">jam</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">{agendas.length} kegiatan aktif/selesai</p>
        </div>

        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
            <span>Peminjaman Kendaraan</span>
            <Car className="h-4 w-4 text-[#D9AA43]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#092653] dark:text-white">
            {loans.filter((l) => !!l.vehicleId).length} <span className="text-sm font-normal">trip</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Akumulasi pemakaian armada dinas</p>
        </div>

        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
            <span>Peminjaman Peralatan</span>
            <Laptop className="h-4 w-4 text-[#D9AA43]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#092653] dark:text-white">
            {loans.filter((l) => (Array.isArray(l.equipmentIds) ? l.equipmentIds.length : 0) > 0).length}{' '}
            <span className="text-sm font-normal">kali</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Laptop, kamera, dan proyektor</p>
        </div>
      </div>

      {/* Beban Waktu Pimpinan & Donut Kategori */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Beban Waktu Pejabat Pimpinan
            </h2>
            <BarChart3 className="h-4 w-4 text-[#D9AA43]" />
          </div>
          <div className="space-y-3.5">
            {leaderWorkloads.map((lw) => {
              const pct = Math.round((lw.hours / maxLeaderHours) * 100);
              return (
                <div key={lw.nama} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {lw.nama}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-[#092653] dark:text-[#D9AA43]">
                      {lw.hours} jam · {lw.count} agenda
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3F5F9] dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#092653] transition-all dark:bg-[#D9AA43]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Donut Chart SVG */}
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
            Distribusi Kategori Agenda
          </h2>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#E5EAF1"
                  strokeWidth="18"
                  className="dark:stroke-slate-800"
                />
                {categoryStats.map((seg) => {
                  const segLen = (seg.count / Math.max(1, agendas.length)) * circumference;
                  const dashArray = `${segLen} ${circumference - segLen}`;
                  const dashOffset = -offsetAccum;
                  offsetAccum += segLen;
                  if (seg.count === 0) return null;
                  return (
                    <circle
                      key={seg.id}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
              </svg>
              <div className="absolute text-center">
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">Total</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
                  {agendas.length}
                </p>
              </div>
            </div>

            <div className="w-full space-y-2 text-xs">
              {categoryStats.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-xs"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="truncate text-slate-700 dark:text-slate-300">{c.nama}</span>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[#092653] dark:text-white">
                    {c.pct}% ({c.count})
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Tabel Utilisasi Armada */}
      <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Utilisasi Kendaraan Dinas Berdasarkan Frekuensi & Jarak Tempuh
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Menampilkan {vehicleStats.length} armada dinas (10 item per halaman)
            </p>
          </div>
          <TablePagination
            page={safeVehiclePage}
            totalPages={totalVehiclePages}
            onPageChange={setVehiclePage}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                <th className="py-2 pr-4 font-medium">Kendaraan</th>
                <th className="py-2 pr-4 font-medium">No. Polisi</th>
                <th className="py-2 pr-4 font-medium text-right">Frekuensi Peminjaman</th>
                <th className="py-2 pr-4 font-medium text-right">Total Jam Operasional</th>
                <th className="py-2 font-medium text-right">Jarak Odometer Tercatat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
              {pagedVehicleStats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
                    Belum ada pemanfaatan kendaraan dinas pada periode &amp; lingkup ini.
                  </td>
                </tr>
              ) : (
                pagedVehicleStats.map((vs) => (
                  <tr key={vs.vehicle.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">
                      {vs.vehicle.nama}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-600 dark:text-slate-300">
                      {vs.vehicle.nopol}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold">
                      {vs.trips} kali
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{vs.hours} jam</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{vs.km} km</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Analisis Efisiensi BBM, Kepatuhan Servis/STNK & Biaya Operasional Kendaraan */}
      <FleetComplianceAndFuelPanel
        filterVehicleIds={
          isUnitLeader ? vehicleStats.map((vs) => vs.vehicle.id) : undefined
        }
      />
    </div>
  );
};
