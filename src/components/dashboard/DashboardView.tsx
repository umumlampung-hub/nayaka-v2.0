import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Car,
  ChevronLeft,
  ChevronRight,
  Landmark,
  MapPin,
  PackageCheck,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { AVAILABILITY_KIND_LABELS, Agenda, AgendaStatus } from '../../types/nayaka';
import { evaluateAgendaReadiness } from '../../utils/agendaReadiness';
import { buildAllFleetReports } from '../../utils/fleetAnalytics';
import {
  addDaysWib,
  formatTanggalId,
  formatTanggalPendek,
  getGreetingWib,
  getMonthPrefix,
  getWeekRangeMonSun,
  nowWibTime,
  todayWib,
} from '../../utils/dateWib';
import {
  canAccessAtkOrResidence,
  canAccessExecutiveSpace,
  canAccessMenu,
  canApproveAvailability,
  canCreateAgenda,
  canManageVehicles,
  canSubmitLoan,
  isAgendaInUnitScope,
  isGuest,
  isLoanInUnitScope,
} from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { AgendaStatusLabel, PriorityLabel } from '../common/StatusBadge';
import { AgendaDetailModal } from '../agenda/AgendaDetailModal';

const RecordAgendaView = lazy(() =>
  import('../agenda/RecordAgendaView').then((m) => ({ default: m.RecordAgendaView }))
);

export const DashboardView: React.FC = () => {
  const { currentUser, data, globalSearch, setActiveMenu } = useNayaka();
  const [today, setToday] = useState(() => todayWib());
  const [timeWib, setTimeWib] = useState(() => nowWibTime());
  const weekRange = getWeekRangeMonSun(today);
  const monthPrefix = getMonthPrefix(today);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeWib(nowWibTime());
      const currentDay = todayWib();
      setToday((prev) => (prev === currentDay ? prev : currentDay));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [todayFilter, setTodayFilter] = useState<'SEMUA' | AgendaStatus>('SEMUA');
  const [upcomingPage, setUpcomingPage] = useState(1);
  const [selectedAgenda, setSelectedAgenda] = useState<Agenda | null>(null);
  const [editingAgenda, setEditingAgenda] = useState<Agenda | null>(null);

  const isUnitLeader = currentUser?.role === 'KEPALA_BAGIAN';
  const currentUnit = useMemo(
    () => data.units.find((u) => u.id === currentUser?.unitId),
    [currentUser?.unitId, data.units]
  );

  const scopedAgendas = useMemo(
    () =>
      isUnitLeader
        ? data.agendas.filter((a) => isAgendaInUnitScope(currentUser, a))
        : data.agendas,
    [currentUser, data.agendas, isUnitLeader]
  );

  const scopedLoans = useMemo(
    () =>
      isUnitLeader
        ? data.loans.filter((l) => isLoanInUnitScope(currentUser, l, data.agendas))
        : data.loans,
    [currentUser, data.agendas, data.loans, isUnitLeader]
  );

  const searchLower = globalSearch.trim().toLowerCase();
  const filterBySearch = (a: Agenda) => {
    if (!searchLower) return true;
    const unitName = data.units.find((u) => u.id === a.unitId)?.nama.toLowerCase() ?? '';
    return (
      String(a.judul ?? '').toLowerCase().includes(searchLower) ||
      String(a.lokasi ?? '').toLowerCase().includes(searchLower) ||
      unitName.includes(searchLower)
    );
  };

  // 3 KPI Real-Time (Tidak menghitung agenda Dibatalkan)
  const totalToday = useMemo(
    () => scopedAgendas.filter((a) => a.tanggal === today && a.status !== 'DIBATALKAN').length,
    [scopedAgendas, today]
  );

  const totalWeek = useMemo(
    () =>
      scopedAgendas.filter(
        (a) => a.tanggal >= weekRange.start && a.tanggal <= weekRange.end && a.status !== 'DIBATALKAN'
      ).length,
    [scopedAgendas, weekRange]
  );

  const totalMonth = useMemo(
    () =>
      scopedAgendas.filter(
        (a) => a.tanggal.startsWith(monthPrefix) && a.status !== 'DIBATALKAN'
      ).length,
    [monthPrefix, scopedAgendas]
  );

  const activeLoansCount = useMemo(
    () =>
      scopedLoans.filter((l) => ['MENUNGGU', 'DISETUJUI', 'BERJALAN'].includes(l.status)).length,
    [scopedLoans]
  );

  // Showcase Agenda Hari Ini (kronologis)
  const todayAgendas = useMemo(() => {
    return scopedAgendas
      .filter((a) => a.tanggal === today && filterBySearch(a))
      .filter((a) => (todayFilter === 'SEMUA' ? true : a.status === todayFilter))
      .sort((a, b) => a.waktuMulai.localeCompare(b.waktuMulai));
  }, [scopedAgendas, today, todayFilter, searchLower]);

  // Agenda Mendatang (H+1 s.d. H+7) paginasi 10 item/halaman
  const hPlus1 = addDaysWib(today, 1);
  const hPlus7 = addDaysWib(today, 7);
  const upcomingAgendas = useMemo(() => {
    return scopedAgendas
      .filter(
        (a) =>
          a.tanggal >= hPlus1 &&
          a.tanggal <= hPlus7 &&
          a.status !== 'DIBATALKAN' &&
          filterBySearch(a)
      )
      .sort((a, b) =>
        a.tanggal === b.tanggal
          ? a.waktuMulai.localeCompare(b.waktuMulai)
          : a.tanggal.localeCompare(b.tanggal)
      );
  }, [hPlus1, hPlus7, scopedAgendas, searchLower]);

  useEffect(() => {
    setUpcomingPage(1);
  }, [searchLower]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(upcomingAgendas.length / pageSize));
  const safeUpcomingPage = Math.min(upcomingPage, totalPages);
  const pagedUpcoming = upcomingAgendas.slice(
    (safeUpcomingPage - 1) * pageSize,
    safeUpcomingPage * pageSize
  );

  // Informasi Penggunaan Kendaraan (Jenis terlaris, daerah tersering, alasan penggunaan)
  const fleetAnalytics = useMemo(() => {
    const vehicleLoans = scopedLoans.filter(
      (l) => l.vehicleId && l.status !== 'DITOLAK' && l.status !== 'DIBATALKAN'
    );

    const byVehicle: Record<string, number> = {};
    const byRegion: Record<string, number> = {};
    const byReason: Record<string, number> = {};

    vehicleLoans.forEach((l) => {
      if (l.vehicleId) byVehicle[l.vehicleId] = (byVehicle[l.vehicleId] || 0) + 1;
      if (l.tujuanDaerah) byRegion[l.tujuanDaerah] = (byRegion[l.tujuanDaerah] || 0) + 1;
      if (l.alasanPenggunaan) byReason[l.alasanPenggunaan] = (byReason[l.alasanPenggunaan] || 0) + 1;
    });

    const topVehicles = Object.entries(byVehicle)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([vId, count]) => {
        const v = data.vehicles.find((veh) => veh.id === vId);
        return { label: v ? `${v.nama} (${v.nopol})` : vId, count };
      });

    const topRegions = Object.entries(byRegion)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([region, count]) => ({ region, count }));

    const topReasons = Object.entries(byReason)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([reason, count]) => ({ reason, count }));

    return { totalVehicleLoans: vehicleLoans.length, topVehicles, topRegions, topReasons };
  }, [data.vehicles, scopedLoans]);

  const showFleetComplianceBanner =
    !!currentUser &&
    (canManageVehicles(currentUser) ||
      ['ADMIN', 'KEPALA_KANWIL', 'SEKRETARIS_KANWIL'].includes(currentUser.role));

  const fleetComplianceAlert = useMemo(() => {
    if (!showFleetComplianceBanner) return { totalAlerts: 0, serviceCount: 0, stnkCount: 0 };
    const reports = buildAllFleetReports(
      data.vehicles,
      data.fuelLogs,
      data.maintenance,
      data.loans,
      data.handovers
    );
    const serviceCount = reports.filter(
      (r) => r.serviceStatus === 'TERLAMBAT' || r.serviceStatus === 'MENDEKATI'
    ).length;
    const stnkCount = reports.filter(
      (r) => r.stnkStatus === 'TERLAMBAT' || r.stnkStatus === 'SEGERA'
    ).length;
    return {
      totalAlerts: serviceCount + stnkCount,
      serviceCount,
      stnkCount,
    };
  }, [
    data.fuelLogs,
    data.handovers,
    data.loans,
    data.maintenance,
    data.vehicles,
    showFleetComplianceBanner,
  ]);

  const todayAvailabilities = useMemo(
    () =>
      data.availabilities.filter(
        (av) =>
          av.status === 'DISETUJUI' &&
          today >= av.tanggalMulai &&
          today <= av.tanggalSelesai &&
          (!isUnitLeader || av.unitId === currentUser?.unitId)
      ),
    [currentUser?.unitId, data.availabilities, isUnitLeader, today]
  );

  const pendingAvailabilityCount = useMemo(() => {
    if (!currentUser || isGuest(currentUser)) return 0;
    return data.availabilities.filter(
      (av) => av.status === 'MENUNGGU' && canApproveAvailability(currentUser, av)
    ).length;
  }, [currentUser, data.availabilities]);

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E5EAF1] bg-[#092653] text-white dark:border-slate-800">
        <img
          src="/src/assets/images/hero_office_facade_1795831792159.jpg"
          alt="Gedung Kanwil DJPb Provinsi Lampung"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-45"
        />
        <div className="relative z-10 flex flex-col justify-between gap-5 bg-gradient-to-r from-[#092653] via-[#092653]/90 to-transparent p-6 sm:flex-row sm:items-center sm:p-7">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#D9AA43]">
              <span>{formatTanggalId(today, true)}</span>
              <span className="text-white/40">·</span>
              <span className="font-mono font-semibold tabular-nums">{timeWib} WIB</span>
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
              {getGreetingWib(timeWib)}, {currentUser?.nama}
            </h1>
            <p className="mt-1 text-sm text-slate-200">
              {isUnitLeader && currentUnit
                ? `Ringkasan agenda & operasional peminjaman khusus lingkup ${currentUnit.nama}.`
                : 'Kolaborasi lebih baik, layanan lebih optimal — Kanwil DJPb Provinsi Lampung.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canAccessExecutiveSpace(currentUser) && (
              <button
                type="button"
                onClick={() => setActiveMenu('ruang-pimpinan')}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#D9AA43]/60 bg-[#D9AA43]/15 px-4 text-xs font-bold text-[#D9AA43] backdrop-blur-xs hover:bg-[#D9AA43]/25"
              >
                <Briefcase className="h-4 w-4" />
                <span>Ruang Pimpinan</span>
              </button>
            )}
            {canCreateAgenda(currentUser) && (
              <button
                type="button"
                onClick={() => setActiveMenu('rekam-agenda')}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#D9AA43] px-4 text-xs font-bold text-[#092653] hover:bg-[#e4b855]"
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Rekam Agenda</span>
              </button>
            )}
            {canSubmitLoan(currentUser) && (
              <button
                type="button"
                onClick={() => setActiveMenu('peminjaman')}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
              >
                <Car className="h-4 w-4 text-[#D9AA43]" />
                <span>Pinjam Mobil / Alat</span>
              </button>
            )}
            {canAccessAtkOrResidence(currentUser) && (
              <button
                type="button"
                onClick={() => setActiveMenu('atk-rumah-dinas')}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 text-xs font-semibold text-white backdrop-blur-xs hover:bg-white/20"
              >
                <PackageCheck className="h-4 w-4 text-[#D9AA43]" />
                <span>ATK &amp; Rumah Dinas</span>
              </button>
            )}
            {currentUser?.role === 'PENGELOLA_KEUANGAN' && (
              <button
                type="button"
                onClick={() => setActiveMenu('pengelolaan-keuangan')}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#D9AA43] px-4 text-xs font-bold text-[#092653] hover:bg-[#e4b855]"
              >
                <Landmark className="h-4 w-4" />
                <span>Pengelolaan Keuangan</span>
              </button>
            )}
            {currentUser?.role === 'PENGELOLA_DINAS_LUAR' && (
              <button
                type="button"
                onClick={() => setActiveMenu('kalender')}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#D9AA43] px-4 text-xs font-bold text-[#092653] hover:bg-[#e4b855]"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Kalender &amp; Ketersediaan</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4 Kartu KPI Real-Time */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Total Agenda Hari Ini',
            value: totalToday,
            note: 'Agenda aktif & selesai hari ini',
            icon: CalendarCheck,
            action: () => setActiveMenu('kalender'),
          },
          {
            label: 'Total Minggu Ini',
            value: totalWeek,
            note: 'Senin – Minggu pekan berjalan',
            icon: CalendarClock,
            action: () => setActiveMenu('kalender'),
          },
          {
            label: 'Total Bulan Ini',
            value: totalMonth,
            note: 'Tidak termasuk agenda dibatalkan',
            icon: CalendarDays,
            action: canAccessMenu(currentUser, 'analitik') ? () => setActiveMenu('analitik') : undefined,
          },
          {
            label: 'Peminjaman Aktif',
            value: activeLoansCount,
            note: 'Menunggu, disetujui & berjalan',
            icon: Car,
            action: canAccessMenu(currentUser, 'peminjaman') ? () => setActiveMenu('peminjaman') : undefined,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="flex flex-col justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">{kpi.label}</p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
                <kpi.icon className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <p className="font-mono text-2xl font-bold tabular-nums text-[#092653] sm:text-3xl dark:text-white">
                {kpi.value}
              </p>
              {kpi.action ? (
                <button
                  type="button"
                  onClick={kpi.action}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#183D6B] hover:underline dark:text-[#D9AA43]"
                >
                  <span>{kpi.note}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              ) : (
                <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">{kpi.note}</p>
              )}
            </div>
          </div>
        ))}
      </section>

      {showFleetComplianceBanner && fleetComplianceAlert.totalAlerts > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-5 py-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <p>
              <strong>Peringatan Armada Otomatis:</strong>{' '}
              {fleetComplianceAlert.serviceCount} kendaraan mendekati/melewati batas km servis berkala ·{' '}
              {fleetComplianceAlert.stnkCount} kendaraan mendekati/melewati jatuh tempo STNK.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveMenu('peminjaman')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-[11px] font-semibold text-white hover:bg-[#183D6B]"
          >
            <span>Buka Peminjaman &amp; Armada</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#D9AA43]" />
          </button>
        </section>
      )}

      {(todayAvailabilities.length > 0 || pendingAvailabilityCount > 0) && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF1] bg-white px-5 py-3.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          <div className="flex items-start gap-3">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#092653] dark:text-[#D9AA43]" />
            <div className="space-y-0.5">
              <p>
                <strong className="text-[#092653] dark:text-white">
                  Ketersediaan Personil Hari Ini ({todayAvailabilities.length} Dinas Luar / Cuti / Diklat):
                </strong>{' '}
                {todayAvailabilities.length === 0
                  ? 'Semua personil tercatat hadir.'
                  : todayAvailabilities
                      .slice(0, 3)
                      .map((av) => `${av.subjekNama} (${AVAILABILITY_KIND_LABELS[av.jenis] ?? av.jenis})`)
                      .join(' · ')}
                {todayAvailabilities.length > 3 ? ` · +${todayAvailabilities.length - 3} lainnya` : ''}
                {pendingAvailabilityCount > 0 && (
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    {' '}
                    · {pendingAvailabilityCount} pengajuan menunggu persetujuan
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveMenu('kalender')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-[#092653] px-3.5 text-[11px] font-semibold text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-700 dark:text-[#D9AA43] dark:hover:bg-slate-800"
          >
            <span>Lihat Kalender Ketersediaan</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Grid Utama: Showcase Hari Ini + Analitik Penggunaan Kendaraan */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Showcase Agenda Hari Ini */}
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Agenda Hari Ini
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Kronologis kegiatan hari berjalan · klik baris untuk detail & aksi
              </p>
            </div>

            <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
              {(['SEMUA', 'AKTIF', 'SELESAI', 'DITUNDA', 'DIBATALKAN'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTodayFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    todayFilter === st
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {st === 'SEMUA'
                    ? 'Semua'
                    : st === 'AKTIF'
                    ? 'Aktif'
                    : st === 'SELESAI'
                    ? 'Selesai'
                    : st === 'DITUNDA'
                    ? 'Ditunda'
                    : 'Batal'}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 divide-y divide-[#E5EAF1] dark:divide-slate-800">
            {todayAgendas.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Tidak ada agenda pada filter ini hari ini.
                </p>
                {canCreateAgenda(currentUser) && (
                  <button
                    type="button"
                    onClick={() => setActiveMenu('rekam-agenda')}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>Rekam Agenda Baru</span>
                  </button>
                )}
              </div>
            ) : (
              todayAgendas.map((a) => {
                const unit = data.units.find((u) => u.id === a.unitId);
                const readiness = evaluateAgendaReadiness(a, data.loans);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedAgenda(a)}
                    className="flex w-full flex-col gap-2 py-3.5 text-left transition-colors hover:bg-[#F8FAFC] sm:flex-row sm:items-center sm:justify-between sm:px-2 dark:hover:bg-slate-800/50"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
                        <span className="font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                          {a.waktuMulai}–{a.waktuSelesai} WIB
                        </span>
                        <span>·</span>
                        <span>{unit?.kode ?? 'Unit'}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {a.lokasi}
                        </span>
                      </div>
                      <p className="truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {a.judul}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <PriorityLabel priority={a.prioritas} status={a.status} />
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span
                          className={`font-medium ${
                            readiness.isReady
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {readiness.statusLabel} ({readiness.readyCount}/{readiness.totalCount})
                        </span>
                        {a.delegatedToName && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="font-medium text-indigo-700 dark:text-indigo-300">
                              Diwakilkan: {a.delegatedToName}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 sm:pl-4">
                      <AgendaStatusLabel status={a.status} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Informasi Penggunaan Kendaraan */}
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Informasi Penggunaan Kendaraan
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {isUnitLeader && currentUnit
                  ? `Pemakaian armada lingkup ${currentUnit.nama}`
                  : 'Armada favorit, daerah tujuan & alasan pemakaian'}
              </p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#183D6B] dark:text-[#D9AA43]">
              {fleetAnalytics.totalVehicleLoans} Perjalanan
            </span>
          </div>

          <div className="mt-4 space-y-5">
            {/* Kendaraan Paling Sering Dipinjam */}
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kendaraan Paling Banyak Dipinjam
              </p>
              {fleetAnalytics.topVehicles.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Belum ada riwayat perjalanan kendaraan dinas pada lingkup ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {fleetAnalytics.topVehicles.map((item) => {
                    const pct = Math.min(
                      100,
                      Math.round((item.count / Math.max(1, fleetAnalytics.totalVehicleLoans)) * 100)
                    );
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {item.label}
                          </span>
                          <span className="font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                            {item.count}x
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3F5F9] dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-[#092653] dark:bg-[#D9AA43]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Daerah yang Sering Dituju */}
            <div className="border-t border-[#E5EAF1] pt-3.5 dark:border-slate-800">
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Daerah Tujuan Tersering
              </p>
              {fleetAnalytics.topRegions.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">Belum ada tujuan perjalanan tercatat.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {fleetAnalytics.topRegions.map((r) => (
                    <li key={r.region} className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span className="truncate">{r.region}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#092653] dark:text-white">
                        {r.count} kali
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Alasan Penggunaan */}
            <div className="border-t border-[#E5EAF1] pt-3.5 dark:border-slate-800">
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Alasan Penggunaan Terkini
              </p>
              {fleetAnalytics.topReasons.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400">Belum ada catatan alasan penggunaan.</p>
              ) : (
                <ul className="space-y-1.5 text-xs text-[#64748B] dark:text-slate-400">
                  {fleetAnalytics.topReasons.map((r) => (
                    <li key={r.reason} className="truncate">
                      · {r.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Agenda Mendatang H+1 s.d. H+7 (Paginasi 10 item per halaman) */}
      <section className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Agenda Mendatang (H+1 s.d. H+7)
            </h2>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Menampilkan {upcomingAgendas.length} jadwal kegiatan 7 hari ke depan (10 item per halaman)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeUpcomingPage <= 1}
              onClick={() => setUpcomingPage((p) => Math.max(1, p - 1))}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5EAF1] text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              Hal {safeUpcomingPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safeUpcomingPage >= totalPages}
              onClick={() => setUpcomingPage((p) => Math.min(totalPages, p + 1))}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5EAF1] text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
              aria-label="Halaman berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Tanggal</th>
                <th className="py-2.5 pr-4 font-medium">Waktu (WIB)</th>
                <th className="py-2.5 pr-4 font-medium">Kegiatan</th>
                <th className="py-2.5 pr-4 font-medium">Lokasi</th>
                <th className="py-2.5 pr-4 font-medium">Unit</th>
                <th className="py-2.5 font-medium">Prioritas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
              {pagedUpcoming.map((a) => {
                const short = formatTanggalPendek(a.tanggal);
                const unit = data.units.find((u) => u.id === a.unitId);
                return (
                  <tr
                    key={a.id}
                    onClick={() => setSelectedAgenda(a)}
                    className="cursor-pointer transition-colors odd:bg-white even:bg-[#F8FAFC] hover:bg-[#EEF2F8] dark:odd:bg-slate-900 dark:even:bg-slate-900/60 dark:hover:bg-slate-800"
                  >
                    <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-[#092653] dark:text-[#D9AA43]">
                      {short.day} {short.month}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {a.waktuMulai}–{a.waktuSelesai}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                      {a.judul}
                    </td>
                    <td className="py-3 pr-4 text-[#64748B] dark:text-slate-400">{a.lokasi}</td>
                    <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">{unit?.kode ?? '-'}</td>
                    <td className="py-3">
                      <PriorityLabel priority={a.prioritas} status={a.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Detail Agenda */}
      <AgendaDetailModal
        agenda={selectedAgenda}
        onClose={() => setSelectedAgenda(null)}
        onEdit={(ag) => {
          setSelectedAgenda(null);
          setEditingAgenda(ag);
        }}
      />

      {/* Modal Edit Agenda */}
      <ModalShell
        isOpen={!!editingAgenda}
        onClose={() => setEditingAgenda(null)}
        title="Perbarui Agenda"
        maxWidthClass="max-w-4xl"
      >
        {editingAgenda && (
          <Suspense
            fallback={
              <div className="py-10 text-center text-xs text-slate-500">
                Memuat formulir agenda...
              </div>
            }
          >
            <RecordAgendaView
              initialAgenda={editingAgenda}
              onDone={() => setEditingAgenda(null)}
              onCancel={() => setEditingAgenda(null)}
            />
          </Suspense>
        )}
      </ModalShell>
    </div>
  );
};
