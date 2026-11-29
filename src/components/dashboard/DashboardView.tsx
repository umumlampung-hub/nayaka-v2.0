import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Car,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Landmark,
  MapPin,
  PackageCheck,
  Plane,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { Agenda, AgendaStatus, FUEL_TYPE_LABELS } from '../../types/nayaka';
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
import { DashboardInsightsSection } from './DashboardInsightsSection';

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
  const [fuelModalOpen, setFuelModalOpen] = useState(false);

  const isUnitLeader = currentUser?.role === 'KEPALA_BAGIAN';
  const currentUnit = useMemo(
    () => data.units.find((u) => u.id === currentUser?.unitId),
    [currentUser?.unitId, data.units]
  );

  const scopedAgendas = useMemo(
    () =>
      isUnitLeader
        ? data.agendas.filter(
            (a) => isAgendaInUnitScope(currentUser, a) || a.delegatedToUserId === currentUser?.id
          )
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

  // Laporan armada & efisiensi BBM tersedia untuk seluruh peran di Dashboard
  const allFleetReports = useMemo(
    () =>
      buildAllFleetReports(
        data.vehicles,
        data.fuelLogs,
        data.maintenance,
        data.loans,
        data.handovers,
        today
      ),
    [data.fuelLogs, data.handovers, data.loans, data.maintenance, data.vehicles, today]
  );

  const fleetFuelSummary = useMemo(() => {
    const totalFuelLiter = Number(
      allFleetReports.reduce((sum, r) => sum + r.totalFuelLiter, 0).toFixed(1)
    );
    const totalFuelCost = allFleetReports.reduce((sum, r) => sum + r.totalFuelCost, 0);
    const totalFuelLogs = allFleetReports.reduce((sum, r) => sum + r.fuelLogsCount, 0);

    const measuredDistance = allFleetReports.reduce((sum, r) => sum + r.measuredFuelDistanceKm, 0);
    const measuredLiter = allFleetReports.reduce((sum, r) => sum + r.measuredConsumedLiter, 0);

    const withEfficiency = allFleetReports.filter((r) => r.kmPerLiter !== null);
    let avgKmPerLiter: number | null = null;
    if (measuredDistance > 0 && measuredLiter > 0) {
      avgKmPerLiter = Number((measuredDistance / measuredLiter).toFixed(2));
    } else if (withEfficiency.length > 0) {
      const avg =
        withEfficiency.reduce((sum, r) => sum + (r.kmPerLiter || 0), 0) / withEfficiency.length;
      avgKmPerLiter = Number(avg.toFixed(2));
    }

    const rankedVehicles = allFleetReports
      .slice()
      .sort((a, b) => (b.kmPerLiter ?? -1) - (a.kmPerLiter ?? -1));

    return {
      totalFuelLiter,
      totalFuelCost,
      totalFuelLogs,
      avgKmPerLiter,
      measuredVehicleCount: withEfficiency.length,
      rankedVehicles,
    };
  }, [allFleetReports]);

  const fleetComplianceAlert = useMemo(() => {
    if (!showFleetComplianceBanner) return { totalAlerts: 0, serviceCount: 0, stnkCount: 0 };
    const serviceCount = allFleetReports.filter(
      (r) => r.serviceStatus === 'TERLAMBAT' || r.serviceStatus === 'MENDEKATI'
    ).length;
    const stnkCount = allFleetReports.filter(
      (r) => r.stnkStatus === 'TERLAMBAT' || r.stnkStatus === 'SEGERA'
    ).length;
    return {
      totalAlerts: serviceCount + stnkCount,
      serviceCount,
      stnkCount,
    };
  }, [allFleetReports, showFleetComplianceBanner]);

  const pendingAvailabilityCount = useMemo(() => {
    if (!currentUser || isGuest(currentUser) || !canAccessMenu(currentUser, 'manajemen-kehadiran')) {
      return 0;
    }
    return data.availabilities.filter(
      (av) => av.status === 'MENUNGGU' && canApproveAvailability(currentUser, av)
    ).length;
  }, [currentUser, data.availabilities]);

  const quickActions = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      icon: React.FC<{ className?: string }>;
      onClick: () => void;
      variant: 'highlight' | 'primary' | 'secondary';
    }> = [];

    if (canAccessExecutiveSpace(currentUser)) {
      items.push({
        id: 'ruang-pimpinan',
        label: 'Ruang Pimpinan',
        icon: Briefcase,
        onClick: () => setActiveMenu('ruang-pimpinan'),
        variant: 'highlight',
      });
    }
    if (canCreateAgenda(currentUser)) {
      items.push({
        id: 'rekam-agenda',
        label: 'Rekam Agenda',
        icon: CalendarPlus,
        onClick: () => setActiveMenu('rekam-agenda'),
        variant: 'primary',
      });
    }
    if (canSubmitLoan(currentUser)) {
      items.push({
        id: 'peminjaman',
        label: 'Pinjam Mobil / Alat',
        icon: Car,
        onClick: () => setActiveMenu('peminjaman'),
        variant: 'secondary',
      });
    }
    if (canAccessAtkOrResidence(currentUser)) {
      items.push({
        id: 'atk-rumah-dinas',
        label: 'ATK & Rumah Dinas',
        icon: PackageCheck,
        onClick: () => setActiveMenu('atk-rumah-dinas'),
        variant: 'secondary',
      });
    }
    if (currentUser?.role === 'PENGELOLA_KEUANGAN') {
      items.push({
        id: 'pengelolaan-keuangan',
        label: 'Pengelolaan Keuangan',
        icon: Landmark,
        onClick: () => setActiveMenu('pengelolaan-keuangan'),
        variant: 'primary',
      });
    }
    if (currentUser?.role === 'PENGELOLA_DINAS_LUAR') {
      items.push({
        id: 'manajemen-kehadiran',
        label: 'Manajemen Kehadiran',
        icon: Plane,
        onClick: () => setActiveMenu('manajemen-kehadiran'),
        variant: 'primary',
      });
    }
    return items;
  }, [currentUser, setActiveMenu]);

  const quickActionGridClass =
    quickActions.length <= 1
      ? 'grid-cols-1 sm:inline-grid sm:grid-cols-1'
      : quickActions.length === 2
      ? 'grid-cols-1 sm:grid-cols-2 lg:inline-grid lg:grid-cols-2'
      : quickActions.length === 3
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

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
        <div className="relative z-10 flex flex-col gap-5 bg-gradient-to-r from-[#092653] via-[#092653]/90 to-[#092653]/45 p-6 sm:p-7">
          <div className="max-w-2xl">
            <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#D9AA43]">
              <span>{formatTanggalId(today, true)}</span>
              <span className="text-white/40">·</span>
              <span className="font-mono font-semibold tabular-nums">{timeWib} WIB</span>
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-balance text-white sm:text-3xl">
              {getGreetingWib(timeWib)}, {currentUser?.nama}
            </h1>
            <p className="mt-1 text-sm text-slate-200">
              {isUnitLeader && currentUnit
                ? `Ringkasan agenda & operasional peminjaman khusus lingkup ${currentUnit.nama}.`
                : 'Kolaborasi lebih baik, layanan lebih optimal — Kanwil DJPb Provinsi Lampung.'}
            </p>
          </div>

          {quickActions.length > 0 && (
            <div className="border-t border-white/15 pt-4">
              <div className={`grid gap-2.5 ${quickActionGridClass}`}>
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  const variantClass =
                    action.variant === 'primary'
                      ? 'bg-[#D9AA43] text-[#092653] font-bold hover:bg-[#e4b855]'
                      : action.variant === 'highlight'
                      ? 'border border-[#D9AA43]/60 bg-[#D9AA43]/15 text-[#D9AA43] font-bold backdrop-blur-xs hover:bg-[#D9AA43]/25'
                      : 'border border-white/30 bg-white/10 text-white font-semibold backdrop-blur-xs hover:bg-white/20';
                  const iconClass =
                    action.variant === 'secondary' ? 'h-4 w-4 shrink-0 text-[#D9AA43]' : 'h-4 w-4 shrink-0';

                  return (
                    <button
                      key={action.id}
                      type="button"
                      onClick={action.onClick}
                      className={`inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9AA43] ${variantClass}`}
                    >
                      <Icon className={iconClass} />
                      <span className="truncate">{action.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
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

      {pendingAvailabilityCount > 0 && canAccessMenu(currentUser, 'manajemen-kehadiran') && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF1] bg-white px-5 py-3.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          <div className="flex items-start gap-3">
            <Plane className="mt-0.5 h-4 w-4 shrink-0 text-[#092653] dark:text-[#D9AA43]" />
            <p>
              <strong className="text-[#092653] dark:text-white">
                Persetujuan Ketersediaan Personil:
              </strong>{' '}
              Terdapat{' '}
              <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {pendingAvailabilityCount}
              </span>{' '}
              pengajuan cuti, izin, atau dinas luar menunggu persetujuan di Manajemen Kehadiran.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveMenu('manajemen-kehadiran')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-[#092653] px-3.5 text-[11px] font-semibold text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-700 dark:text-[#D9AA43] dark:hover:bg-slate-800"
          >
            <span>Buka Manajemen Kehadiran</span>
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

            {/* Tingkat Efisiensi Penggunaan BBM (Klik untuk Modal Detail) */}
            <div className="border-t border-[#E5EAF1] pt-3.5 dark:border-slate-800">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Fuel className="h-3.5 w-3.5 text-[#D9AA43]" />
                  <span>Tingkat Efisiensi Penggunaan BBM</span>
                </p>
                <button
                  type="button"
                  onClick={() => setFuelModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#183D6B] hover:underline dark:text-[#D9AA43]"
                >
                  <span>Detail BBM</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFuelModalOpen(true)}
                className="w-full rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3 text-left transition-colors hover:border-[#092653]/40 hover:bg-[#F3F5F9] dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-[#D9AA43]/50"
              >
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <p className="text-[10px] text-[#64748B] dark:text-slate-400">Rata-rata Armada</p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#092653] dark:text-white">
                      {fleetFuelSummary.avgKmPerLiter !== null
                        ? `${fleetFuelSummary.avgKmPerLiter.toLocaleString('id-ID')} km/L`
                        : 'N/A'}
                    </p>
                  </div>
                  <div className="border-l border-[#E5EAF1] pl-2.5 dark:border-slate-700">
                    <p className="text-[10px] text-[#64748B] dark:text-slate-400">Total Konsumsi</p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100">
                      {fleetFuelSummary.totalFuelLiter.toLocaleString('id-ID')} L
                    </p>
                  </div>
                  <div className="border-l border-[#E5EAF1] pl-2.5 dark:border-slate-700">
                    <p className="text-[10px] text-[#64748B] dark:text-slate-400">Total Biaya</p>
                    <p className="mt-0.5 truncate font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {fleetFuelSummary.totalFuelCost >= 1_000_000
                        ? `Rp ${(fleetFuelSummary.totalFuelCost / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} Jt`
                        : `Rp ${fleetFuelSummary.totalFuelCost.toLocaleString('id-ID')}`}
                    </p>
                  </div>
                </div>
              </button>

              {fleetFuelSummary.rankedVehicles.some((r) => r.kmPerLiter !== null) && (
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {fleetFuelSummary.rankedVehicles
                    .filter((r) => r.kmPerLiter !== null)
                    .slice(0, 3)
                    .map((r) => (
                      <li
                        key={r.vehicle.id}
                        className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300"
                      >
                        <span className="truncate">
                          {r.vehicle.nama} ({r.vehicle.nopol})
                        </span>
                        <span className="shrink-0 font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                          {r.kmPerLiter?.toLocaleString('id-ID')} km/L
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Showcase Baru Dashboard: Cuti/Izin/DL & Plh/Plt, Penghunian Rumah Dinas, & Rencana vs Realisasi Belanja */}
      <DashboardInsightsSection today={today} />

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
        fromDashboard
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
      {/* Modal Detail Efisiensi Penggunaan BBM & Armada */}
      <ModalShell
        isOpen={fuelModalOpen}
        onClose={() => setFuelModalOpen(false)}
        title="Detail Efisiensi Penggunaan BBM Kendaraan"
        subtitle={`Rata-rata armada: ${
          fleetFuelSummary.avgKmPerLiter !== null
            ? `${fleetFuelSummary.avgKmPerLiter.toLocaleString('id-ID')} km/L`
            : 'Belum cukup data'
        } · Total ${fleetFuelSummary.totalFuelLiter.toLocaleString('id-ID')} Liter (${fleetFuelSummary.totalFuelLogs} pengisian) · Akses seluruh peran`}
        maxWidthClass="max-w-4xl"
        footer={
          <button
            type="button"
            onClick={() => setFuelModalOpen(false)}
            className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
          >
            Tutup
          </button>
        }
      >
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 divide-y divide-[#E5EAF1] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="p-3.5">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Efisiensi Rata-rata Armada</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-white">
                {fleetFuelSummary.avgKmPerLiter !== null
                  ? `${fleetFuelSummary.avgKmPerLiter.toLocaleString('id-ID')} km/L`
                  : 'Belum cukup data'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                Dari {fleetFuelSummary.measuredVehicleCount} kendaraan terukur
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Total Konsumsi BBM</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {fleetFuelSummary.totalFuelLiter.toLocaleString('id-ID')} Liter
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                {fleetFuelSummary.totalFuelLogs} catatan pengisian SPBU
              </p>
            </div>
            <div className="p-3.5">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Total Biaya BBM</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                Rp {fleetFuelSummary.totalFuelCost.toLocaleString('id-ID')}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                Akumulasi seluruh armada
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                  <th className="px-3.5 py-2.5 font-medium">Kendaraan Dinas</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Efisiensi BBM</th>
                  <th className="px-3.5 py-2.5 font-medium">Metode Hitung</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Total Liter</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Jarak Terukur</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Total Biaya BBM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {fleetFuelSummary.rankedVehicles.map((r) => (
                  <tr key={r.vehicle.id} className="odd:bg-white even:bg-[#F8FAFC]/60 dark:odd:bg-slate-900 dark:even:bg-slate-900/50">
                    <td className="px-3.5 py-2.5">
                      <p className="font-semibold text-slate-900 dark:text-white">{r.vehicle.nama}</p>
                      <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                        {r.vehicle.nopol} · Odo {r.currentOdometerKm.toLocaleString('id-ID')} km
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                      {r.kmPerLiter !== null ? `${r.kmPerLiter.toLocaleString('id-ID')} km/L` : '-'}
                    </td>
                    <td className="px-3.5 py-2.5 text-[11px] text-[#64748B] dark:text-slate-400">
                      {r.efficiencyMethod === 'ODOMETER_BBM'
                        ? 'Odometer Pengisian BBM'
                        : r.efficiencyMethod === 'ESTIMASI_TRIP'
                        ? 'Estimasi Jarak Trip'
                        : 'Menunggu >= 2 log BBM'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {r.totalFuelLiter.toLocaleString('id-ID')} L
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {(r.measuredFuelDistanceKm > 0
                        ? r.measuredFuelDistanceKm
                        : r.totalTripDistanceKm
                      ).toLocaleString('id-ID')}{' '}
                      km
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      Rp {r.totalFuelCost.toLocaleString('id-ID')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.fuelLogs.length > 0 && (
            <div>
              <h4 className="mb-2 font-display text-sm font-bold text-[#092653] dark:text-white">
                Catatan Pengisian BBM Terbaru
              </h4>
              <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                    <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                      <th className="px-3 py-2 font-medium">Tanggal</th>
                      <th className="px-3 py-2 font-medium">Kendaraan</th>
                      <th className="px-3 py-2 font-medium">Jenis BBM &amp; SPBU</th>
                      <th className="px-3 py-2 text-right font-medium">Odometer</th>
                      <th className="px-3 py-2 text-right font-medium">Volume</th>
                      <th className="px-3 py-2 text-right font-medium">Biaya</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                    {data.fuelLogs
                      .slice()
                      .sort((a, b) => `${b.tanggal}T${b.jam}`.localeCompare(`${a.tanggal}T${a.jam}`))
                      .slice(0, 8)
                      .map((f) => {
                        const v = data.vehicles.find((veh) => veh.id === f.vehicleId);
                        return (
                          <tr key={f.id}>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {f.tanggal}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                              {v ? `${v.nama} (${v.nopol})` : f.vehicleId}
                            </td>
                            <td className="px-3 py-2 text-[#64748B] dark:text-slate-400">
                              {FUEL_TYPE_LABELS[f.jenisBbm] ?? f.jenisBbm} · {f.spbu}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {Number(f.odometerKm).toLocaleString('id-ID')} km
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {f.liter} L
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              Rp {Number(f.nominalBiaya).toLocaleString('id-ID')}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </ModalShell>
    </div>
  );
};
