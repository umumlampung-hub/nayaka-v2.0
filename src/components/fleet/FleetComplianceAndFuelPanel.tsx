import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Droplets,
  Fuel,
  Gauge,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { FUEL_TYPE_LABELS } from '../../types/nayaka';
import { formatTanggalId } from '../../utils/dateWib';
import {
  buildAllFleetReports,
  VehicleOperationalReport,
} from '../../utils/fleetAnalytics';

interface FleetComplianceAndFuelPanelProps {
  canManage?: boolean;
  onScheduleService?: (
    vehicleId: string,
    kind: 'SERVIS_BERKALA' | 'PAJAK_STNK',
    defaultOdo: number,
    currentStnk?: string
  ) => void;
  compactMode?: boolean;
  filterVehicleIds?: string[];
}

const SERVICE_STATUS_META = {
  TERLAMBAT: {
    label: 'Lewat Batas Servis',
    textClass: 'text-red-700 dark:text-red-400',
    barClass: 'bg-red-600 dark:bg-red-500',
    surfaceClass: 'bg-red-50/70 border-red-200 dark:bg-red-950/30 dark:border-red-900/60',
  },
  MENDEKATI: {
    label: 'Mendekati Batas Servis',
    textClass: 'text-amber-700 dark:text-amber-400',
    barClass: 'bg-amber-500 dark:bg-amber-400',
    surfaceClass: 'bg-amber-50/70 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900/60',
  },
  AMAN: {
    label: 'Jadwal Servis Aman',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    barClass: 'bg-[#092653] dark:bg-[#D9AA43]',
    surfaceClass: 'bg-[#F8FAFC] border-[#E5EAF1] dark:bg-slate-800/40 dark:border-slate-800',
  },
} as const;

const STNK_STATUS_META = {
  TERLAMBAT: {
    label: 'STNK Jatuh Tempo',
    textClass: 'text-red-700 dark:text-red-400',
  },
  SEGERA: {
    label: 'STNK Segera Tempo',
    textClass: 'text-amber-700 dark:text-amber-400',
  },
  AMAN: {
    label: 'STNK Berlaku',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  BELUM_DIATUR: {
    label: 'Belum Diatur',
    textClass: 'text-slate-500 dark:text-slate-400',
  },
} as const;

const MAINTENANCE_TYPE_LABELS: Record<string, string> = {
  SERVIS_BERKALA: 'Servis Berkala',
  PERBAIKAN: 'Perbaikan',
  PAJAK_STNK: 'Pajak / STNK',
};

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
}

function shortVehicleLabel(name: string, nopol: string): { line1: string; line2: string } {
  const parts = name.trim().split(/\s+/);
  const line1 = parts.slice(0, 2).join(' ');
  return { line1, line2: nopol };
}

export const FleetComplianceAndFuelPanel: React.FC<FleetComplianceAndFuelPanelProps> = ({
  canManage = false,
  onScheduleService,
  compactMode = false,
  filterVehicleIds,
}) => {
  const { data } = useNayaka();

  const reports = useMemo(() => {
    const targetVehicles = filterVehicleIds
      ? data.vehicles.filter((v) => filterVehicleIds.includes(v.id))
      : data.vehicles;
    return buildAllFleetReports(
      targetVehicles,
      data.fuelLogs,
      data.maintenance,
      data.loans,
      data.handovers
    );
  }, [data.fuelLogs, data.handovers, data.loans, data.maintenance, data.vehicles, filterVehicleIds]);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => data.vehicles[0]?.id ?? '');

  useEffect(() => {
    if (reports.length > 0 && !reports.some((r) => r.vehicle.id === selectedVehicleId)) {
      setSelectedVehicleId(reports[0].vehicle.id);
    }
  }, [reports, selectedVehicleId]);

  const selectedReport: VehicleOperationalReport | undefined = useMemo(
    () => reports.find((r) => r.vehicle.id === selectedVehicleId) ?? reports[0],
    [reports, selectedVehicleId]
  );

  // Agregat armada
  const fleetTotals = useMemo(() => {
    const activeServiceAlerts = reports.filter(
      (r) => r.serviceStatus === 'TERLAMBAT' || r.serviceStatus === 'MENDEKATI'
    ).length;
    const activeStnkAlerts = reports.filter(
      (r) => r.stnkStatus === 'TERLAMBAT' || r.stnkStatus === 'SEGERA'
    ).length;

    const totalFuelCost = reports.reduce((s, r) => s + r.totalFuelCost, 0);
    const totalMaintCost = reports.reduce((s, r) => s + r.totalMaintenanceCost, 0);
    const totalOperationalCost = totalFuelCost + totalMaintCost;
    const totalFuelLiter = Number(reports.reduce((s, r) => s + r.totalFuelLiter, 0).toFixed(2));

    const validEfficiencyReports = reports.filter((r) => r.kmPerLiter !== null && r.kmPerLiter > 0);
    const avgKmPerLiter =
      validEfficiencyReports.length > 0
        ? Number(
            (
              validEfficiencyReports.reduce((s, r) => s + (r.kmPerLiter ?? 0), 0) /
              validEfficiencyReports.length
            ).toFixed(2)
          )
        : null;

    return {
      activeAlerts: activeServiceAlerts + activeStnkAlerts,
      activeServiceAlerts,
      activeStnkAlerts,
      totalFuelCost,
      totalMaintCost,
      totalOperationalCost,
      totalFuelLiter,
      avgKmPerLiter,
    };
  }, [reports]);

  // Urutan prioritas peringatan (Terlambat -> Mendekati/Segera -> Aman)
  const prioritizedReports = useMemo(() => {
    const score = (r: VehicleOperationalReport) => {
      let s = 0;
      if (r.serviceStatus === 'TERLAMBAT') s += 4;
      else if (r.serviceStatus === 'MENDEKATI') s += 2;
      if (r.stnkStatus === 'TERLAMBAT') s += 4;
      else if (r.stnkStatus === 'SEGERA') s += 2;
      return s;
    };
    return [...reports].sort((a, b) => score(b) - score(a));
  }, [reports]);

  // Chart scaling: Rasio BBM (km/liter)
  const maxKmPerLiter = useMemo(() => {
    const vals = reports.map((r) => r.kmPerLiter ?? 0);
    return Math.max(15, ...vals, fleetTotals.avgKmPerLiter ?? 0);
  }, [fleetTotals.avgKmPerLiter, reports]);

  // Chart scaling: Total Biaya Operasional (BBM + Pemeliharaan)
  const maxOperationalCost = useMemo(() => {
    const vals = reports.map((r) => r.totalOperationalCost);
    return Math.max(500000, ...vals);
  }, [reports]);

  // Tren segmen BBM untuk kendaraan terpilih (yang punya nilai km/L)
  const selectedEfficiencySegments = useMemo(() => {
    if (!selectedReport) return [];
    return selectedReport.fuelSegments.filter((seg) => seg.kmPerLiter !== null);
  }, [selectedReport]);

  if (reports.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E5EAF1] bg-white p-8 text-center text-xs text-[#64748B] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Belum ada data kendaraan dinas terdaftar untuk dianalisis.
      </div>
    );
  }

  // SVG dimensi grafik Rasio BBM semua kendaraan
  const fuelChartW = Math.max(520, reports.length * 125);
  const fuelChartH = 220;
  const padL = 44;
  const padR = 20;
  const padT = 24;
  const padB = 48;
  const plotW = fuelChartW - padL - padR;
  const plotH = fuelChartH - padT - padB;
  const colSlot = plotW / Math.max(1, reports.length);
  const barW = Math.min(48, Math.max(24, colSlot * 0.52));

  return (
    <div className="space-y-6">
      {/* 1. Ringkasan Eksekutif Kepatuhan, Efisiensi BBM & Biaya Armada */}
      {!compactMode && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
              <span>Peringatan Servis &amp; STNK</span>
              <ShieldAlert
                className={`h-4 w-4 ${
                  fleetTotals.activeAlerts > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'
                }`}
              />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
              {fleetTotals.activeAlerts}{' '}
              <span className="font-sans text-xs font-medium text-[#64748B] dark:text-slate-400">
                peringatan aktif
              </span>
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
              {fleetTotals.activeServiceAlerts} batas servis km · {fleetTotals.activeStnkAlerts} jatuh tempo STNK
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
              <span>Rata-rata Efisiensi BBM</span>
              <Gauge className="h-4 w-4 text-[#D9AA43]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
              {fleetTotals.avgKmPerLiter !== null ? fleetTotals.avgKmPerLiter.toLocaleString('id-ID') : '—'}{' '}
              <span className="font-sans text-xs font-medium text-[#64748B] dark:text-slate-400">km/liter</span>
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
              Rata-rata seluruh kendaraan dinas aktif
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
              <span>Total Konsumsi BBM</span>
              <Droplets className="h-4 w-4 text-[#D9AA43]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
              {fleetTotals.totalFuelLiter.toLocaleString('id-ID')}{' '}
              <span className="font-sans text-xs font-medium text-[#64748B] dark:text-slate-400">liter</span>
            </p>
            <p className="mt-1 font-mono text-[11px] font-semibold tabular-nums text-[#183D6B] dark:text-[#D9AA43]">
              {formatRupiah(fleetTotals.totalFuelCost)}
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400">
              <span>Total Biaya Operasional</span>
              <Receipt className="h-4 w-4 text-[#D9AA43]" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
              {formatRupiah(fleetTotals.totalOperationalCost)}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
              BBM {formatRupiah(fleetTotals.totalFuelCost)} · Servis/STNK {formatRupiah(fleetTotals.totalMaintCost)}
            </p>
          </div>
        </div>
      )}

      {/* 2. Panel Peringatan Servis Berkala & Jatuh Tempo Pajak/STNK */}
      <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Pemantauan Servis Berkala (KM) &amp; Jatuh Tempo Pajak / STNK
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Notifikasi otomatis terpicu saat kendaraan mendekati/melewati batas servis (kelipatan 5.000/10.000 km) atau STNK &le; 30 hari. Klik baris untuk melihat detail kendaraan.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
              <AlertTriangle className="h-3.5 w-3.5" /> Terlambat
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <CalendarClock className="h-3.5 w-3.5" /> Segera / Mendekati
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Aman
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {prioritizedReports.map((rep) => {
            const v = rep.vehicle;
            const srvMeta = SERVICE_STATUS_META[rep.serviceStatus];
            const stnkMeta = STNK_STATUS_META[rep.stnkStatus];
            const isSelected = selectedReport?.vehicle.id === v.id;

            return (
              <div
                key={v.id}
                onClick={() => setSelectedVehicleId(v.id)}
                className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                  isSelected
                    ? 'border-[#092653] bg-[#F3F7FD] dark:border-[#D9AA43] dark:bg-slate-800/70'
                    : `${srvMeta.surfaceClass} hover:border-[#183D6B]/40`
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#092653] dark:text-[#D9AA43]">
                        {v.nopol}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                        {v.kode}
                      </span>
                    </div>
                    <h3 className="mt-0.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                      {v.nama}
                    </h3>
                  </div>

                  <div className="text-right">
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${srvMeta.textClass}`}>
                      {rep.serviceStatus === 'AMAN' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {srvMeta.label}
                    </span>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                      Odometer {rep.currentOdometerKm.toLocaleString('id-ID')} km
                    </p>
                  </div>
                </div>

                {/* Progress Bar Batas Servis */}
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#64748B] dark:text-slate-400">
                      Interval {rep.intervalServisKm.toLocaleString('id-ID')} km (terakhir{' '}
                      <span className="font-mono tabular-nums">{rep.lastServiceKm.toLocaleString('id-ID')}</span> km)
                    </span>
                    <span className={`font-mono font-semibold tabular-nums ${srvMeta.textClass}`}>
                      {rep.kmRemainingToService <= 0
                        ? `Lewat ${Math.abs(rep.kmRemainingToService).toLocaleString('id-ID')} km (batas ${rep.nextServiceKm.toLocaleString('id-ID')})`
                        : `Sisa ${rep.kmRemainingToService.toLocaleString('id-ID')} km (target ${rep.nextServiceKm.toLocaleString('id-ID')})`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full transition-all ${srvMeta.barClass}`}
                      style={{ width: `${rep.serviceProgressPct}%` }}
                    />
                  </div>
                </div>

                {/* Status Pajak / STNK + Aksi Pengelola */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5EAF1]/80 pt-2.5 text-xs dark:border-slate-700/70">
                  <div className="flex items-center gap-1.5">
                    <CalendarClock className={`h-3.5 w-3.5 ${stnkMeta.textClass}`} />
                    <span className={`font-semibold ${stnkMeta.textClass}`}>{stnkMeta.label}:</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {rep.stnkJatuhTempo ? formatTanggalId(rep.stnkJatuhTempo) : 'Belum diisi'}
                    </span>
                    {rep.stnkDaysRemaining !== null && (
                      <span className={`font-mono text-[11px] tabular-nums ${stnkMeta.textClass}`}>
                        (
                        {rep.stnkDaysRemaining < 0
                          ? `lewat ${Math.abs(rep.stnkDaysRemaining)} hr`
                          : `${rep.stnkDaysRemaining} hr lagi`}
                        )
                      </span>
                    )}
                  </div>

                  {canManage && onScheduleService && (
                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onScheduleService(
                            v.id,
                            'SERVIS_BERKALA',
                            rep.currentOdometerKm,
                            rep.stnkJatuhTempo
                          )
                        }
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#092653]/30 bg-white px-2.5 text-[11px] font-semibold text-[#092653] hover:bg-[#092653] hover:text-white dark:border-slate-600 dark:bg-slate-900 dark:text-[#D9AA43] dark:hover:bg-[#D9AA43] dark:hover:text-[#092653]"
                      >
                        <Wrench className="h-3 w-3" />
                        <span>Catat Servis</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onScheduleService(
                            v.id,
                            'PAJAK_STNK',
                            rep.currentOdometerKm,
                            rep.stnkJatuhTempo
                          )
                        }
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <CalendarClock className="h-3 w-3" />
                        <span>Perpanjang STNK</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Dua Grafik Utama: Rasio Konsumsi BBM (km/L) & Total Biaya Operasional per Kendaraan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Grafik Rasio Konsumsi BBM Semua Kendaraan */}
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Rasio Konsumsi BBM Semua Kendaraan (km/liter)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Semakin tinggi rasio km/liter semakin efisien · Klik batang untuk detail armada
              </p>
            </div>
            {fleetTotals.avgKmPerLiter !== null && (
              <span className="font-mono text-xs font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                Rata-rata: {fleetTotals.avgKmPerLiter.toLocaleString('id-ID')} km/L
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${fuelChartW} ${fuelChartH}`}
              className="h-56 w-full min-w-[460px]"
              role="img"
              aria-label="Grafik Rasio Konsumsi BBM Semua Kendaraan"
            >
              {/* Grid horizontal */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                const val = (maxKmPerLiter * t).toFixed(0);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={fuelChartW - padR}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray={t === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Garis benchmark rata-rata armada */}
              {fleetTotals.avgKmPerLiter !== null && (
                <g>
                  <line
                    x1={padL}
                    y1={padT + plotH * (1 - fleetTotals.avgKmPerLiter / maxKmPerLiter)}
                    x2={fuelChartW - padR}
                    y2={padT + plotH * (1 - fleetTotals.avgKmPerLiter / maxKmPerLiter)}
                    stroke="#D9AA43"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                  />
                </g>
              )}

              {/* Batang per kendaraan */}
              {reports.map((rep, idx) => {
                const cx = padL + colSlot * idx + colSlot / 2;
                const val = rep.kmPerLiter ?? 0;
                const barH = Math.max(4, (val / maxKmPerLiter) * plotH);
                const x = cx - barW / 2;
                const y = padT + plotH - barH;
                const isSelected = selectedReport?.vehicle.id === rep.vehicle.id;
                const lbl = shortVehicleLabel(rep.vehicle.nama, rep.vehicle.nopol);

                return (
                  <g
                    key={rep.vehicle.id}
                    onClick={() => setSelectedVehicleId(rep.vehicle.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={rep.kmPerLiter !== null ? y : padT + plotH - 4}
                      width={barW}
                      height={rep.kmPerLiter !== null ? barH : 4}
                      rx={6}
                      fill={
                        rep.kmPerLiter === null
                          ? '#CBD5E1'
                          : isSelected
                          ? '#D9AA43'
                          : '#092653'
                      }
                    />
                    <text
                      x={cx}
                      y={rep.kmPerLiter !== null ? y - 6 : padT + plotH - 10}
                      textAnchor="middle"
                      className={`font-mono text-[11px] font-bold tabular-nums ${
                        isSelected
                          ? 'fill-[#092653] dark:fill-[#D9AA43]'
                          : 'fill-slate-700 dark:fill-slate-200'
                      }`}
                    >
                      {rep.kmPerLiter !== null ? `${rep.kmPerLiter}` : 'N/A'}
                    </text>
                    <text
                      x={cx}
                      y={padT + plotH + 16}
                      textAnchor="middle"
                      className="fill-slate-700 text-[10px] font-semibold dark:fill-slate-200"
                    >
                      {lbl.line1}
                    </text>
                    <text
                      x={cx}
                      y={padT + plotH + 30}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[9.5px] dark:fill-slate-400"
                    >
                      {lbl.line2}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#64748B] dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#092653]" /> Rasio km/L kendaraan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#D9AA43]" /> Kendaraan dipilih / Garis rata-rata
            </span>
          </div>
        </div>

        {/* Grafik Total Biaya Operasional per Kendaraan (BBM + Pemeliharaan) */}
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Total Biaya Operasional per Kendaraan
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Akumulasi biaya BBM, servis berkala &amp; perpanjangan STNK · Klik untuk detail
              </p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
              Total: {formatRupiah(fleetTotals.totalOperationalCost)}
            </span>
          </div>

          <div className="space-y-3.5 pt-1">
            {reports.map((rep) => {
              const fuelPct = (rep.totalFuelCost / maxOperationalCost) * 100;
              const maintPct = (rep.totalMaintenanceCost / maxOperationalCost) * 100;
              const isSelected = selectedReport?.vehicle.id === rep.vehicle.id;

              return (
                <button
                  key={rep.vehicle.id}
                  type="button"
                  onClick={() => setSelectedVehicleId(rep.vehicle.id)}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#092653] bg-[#F3F7FD] dark:border-[#D9AA43] dark:bg-slate-800/70'
                      : 'border-[#E5EAF1] bg-[#F8FAFC]/60 hover:bg-[#F3F5F9] dark:border-slate-800 dark:bg-slate-800/30 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {rep.vehicle.nama}
                      </span>{' '}
                      <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                        ({rep.vehicle.nopol})
                      </span>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                      {formatRupiah(rep.totalOperationalCost)}
                    </span>
                  </div>

                  {/* Stacked bar BBM + Pemeliharaan */}
                  <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
                    {fuelPct > 0 && (
                      <div
                        className="h-full bg-[#092653] dark:bg-sky-500"
                        style={{ width: `${Math.min(100, fuelPct)}%` }}
                        title={`BBM: ${formatRupiah(rep.totalFuelCost)}`}
                      />
                    )}
                    {maintPct > 0 && (
                      <div
                        className="h-full bg-[#D9AA43]"
                        style={{ width: `${Math.min(100 - Math.min(100, fuelPct), maintPct)}%` }}
                        title={`Servis & STNK: ${formatRupiah(rep.totalMaintenanceCost)}`}
                      />
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                    <span>
                      BBM: {formatRupiah(rep.totalFuelCost)} · Servis/STNK: {formatRupiah(rep.totalMaintenanceCost)}
                    </span>
                    <span>
                      {rep.costPerKm !== null ? `${formatRupiah(rep.costPerKm)}/km` : 'Biaya/km: -'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[#64748B] dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#092653] dark:bg-sky-500" /> Biaya BBM
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#D9AA43]" /> Biaya Servis, Perbaikan &amp; STNK
            </span>
          </div>
        </div>
      </div>

      {/* 4. Detail Per Kendaraan: Efisiensi BBM, Tren Pengisian & Rincian Biaya Operasional */}
      {selectedReport && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-col justify-between gap-3 border-b border-[#E5EAF1] pb-4 sm:flex-row sm:items-center dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Detail Efisiensi &amp; Biaya Operasional per Kendaraan
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {selectedReport.vehicle.nama} ({selectedReport.vehicle.nopol}) · {selectedReport.vehicle.jenis} · Tahun{' '}
                {selectedReport.vehicle.tahun}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="detail-vehicle-select"
                className="text-xs font-medium text-[#64748B] dark:text-slate-400"
              >
                Pilih Kendaraan:
              </label>
              <select
                id="detail-vehicle-select"
                value={selectedReport.vehicle.id}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {reports.map((r) => (
                  <option key={r.vehicle.id} value={r.vehicle.id}>
                    {r.vehicle.nama} ({r.vehicle.nopol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 5 Metrik Inti Kendaraan Terpilih */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Rasio Konsumsi BBM</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                {selectedReport.kmPerLiter !== null ? `${selectedReport.kmPerLiter} km/L` : 'Belum cukup'}
              </p>
              <p className="mt-0.5 text-[10px] text-[#64748B] dark:text-slate-400">
                {selectedReport.efficiencyMethod === 'ODOMETER_BBM'
                  ? `Dari ${selectedReport.measuredFuelDistanceKm.toLocaleString('id-ID')} km / ${selectedReport.measuredConsumedLiter} L`
                  : selectedReport.efficiencyMethod === 'ESTIMASI_TRIP'
                  ? 'Estimasi jarak trip & BBM'
                  : 'Butuh min. 2 catatan BBM'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Total Biaya BBM</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-white">
                {formatRupiah(selectedReport.totalFuelCost)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B] dark:text-slate-400">
                {selectedReport.fuelLogsCount}x isi · {selectedReport.totalFuelLiter} liter
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Biaya Servis &amp; STNK</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-white">
                {formatRupiah(selectedReport.totalMaintenanceCost)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B] dark:text-slate-400">
                {selectedReport.maintenanceCount} catatan pemeliharaan
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Total Biaya Operasional</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                {formatRupiah(selectedReport.totalOperationalCost)}
              </p>
              <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B] dark:text-slate-400">
                {selectedReport.costPerKm !== null
                  ? `${formatRupiah(selectedReport.costPerKm)} / km`
                  : 'Biaya/km belum tersedia'}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">Odometer &amp; Target Servis</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-white">
                {selectedReport.currentOdometerKm.toLocaleString('id-ID')} <span className="text-xs font-normal">km</span>
              </p>
              <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B] dark:text-slate-400">
                Target servis: {selectedReport.nextServiceKm.toLocaleString('id-ID')} km
              </p>
            </div>
          </div>

          {/* Tren Efisiensi Per Pengisian & Riwayat BBM/Pemeliharaan */}
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Tren Efisiensi per Pengisian BBM */}
            <div className="rounded-xl border border-[#E5EAF1] p-4 lg:col-span-5 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                    Tren Rasio BBM per Pengisian
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Perbandingan jarak tempuh &amp; volume tiap pengisian
                  </p>
                </div>
                <TrendingUp className="h-4 w-4 text-[#D9AA43]" />
              </div>

              {selectedEfficiencySegments.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
                  Diperlukan minimal 2 catatan pengisian BBM dengan odometer berbeda untuk menghitung rasio per segmen.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedEfficiencySegments.map((seg) => {
                    const segMax = Math.max(15, ...selectedEfficiencySegments.map((s) => s.kmPerLiter ?? 0));
                    const wPct = Math.min(100, Math.round(((seg.kmPerLiter ?? 0) / segMax) * 100));
                    return (
                      <div key={seg.logId} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                            {formatTanggalId(seg.tanggal)} · +{seg.deltaKm} km / {seg.liter} L
                          </span>
                          <span className="font-mono font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                            {seg.kmPerLiter} km/L
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F5F9] dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-[#183D6B] dark:bg-[#D9AA43]"
                            style={{ width: `${wPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Riwayat BBM & Pemeliharaan Kendaraan Terpilih */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-xl border border-[#E5EAF1] p-4 dark:border-slate-800">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                    Riwayat Pengisian BBM
                  </h3>
                  <Fuel className="h-4 w-4 text-[#D9AA43]" />
                </div>
                {selectedReport.vehicleFuelLogs.length === 0 ? (
                  <p className="py-4 text-xs text-[#64748B] dark:text-slate-400">
                    Belum ada catatan pengisian BBM untuk kendaraan ini.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5EAF1] text-xs dark:divide-slate-800">
                    {selectedReport.vehicleFuelLogs.slice(0, 5).map((fl) => (
                      <div key={fl.id} className="py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                            {formatTanggalId(fl.tanggal)}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatRupiah(fl.nominalBiaya)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                          {FUEL_TYPE_LABELS[fl.jenisBbm] ?? fl.jenisBbm} · {fl.liter} L · Odo{' '}
                          <span className="font-mono tabular-nums">
                            {Number(fl.odometerKm || 0).toLocaleString('id-ID')} km
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E5EAF1] p-4 dark:border-slate-800">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                    Riwayat Servis &amp; Pajak STNK
                  </h3>
                  <Wrench className="h-4 w-4 text-[#D9AA43]" />
                </div>
                {selectedReport.vehicleMaintenance.length === 0 ? (
                  <p className="py-4 text-xs text-[#64748B] dark:text-slate-400">
                    Belum ada catatan servis atau perpanjangan STNK untuk kendaraan ini.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5EAF1] text-xs dark:divide-slate-800">
                    {selectedReport.vehicleMaintenance.slice(0, 5).map((m) => (
                      <div key={m.id} className="py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                            {formatTanggalId(m.tanggalMulai)}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatRupiah(m.biaya)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-800 dark:text-slate-200">
                          {MAINTENANCE_TYPE_LABELS[m.jenisPemeliharaan ?? 'PERBAIKAN'] ?? 'Pemeliharaan'} ·{' '}
                          {m.status}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
                          {m.deskripsi}
                          {m.odometerServis ? ` · ${Number(m.odometerServis).toLocaleString('id-ID')} km` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
