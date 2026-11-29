import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  Home,
  Landmark,
  UserCheck,
  Users,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import {
  AVAILABILITY_KIND_LABELS,
  BudgetPlan,
  BudgetRealization,
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_CATEGORY_SHORT_LABELS,
  ExpenseCategoryCode,
  QuarterNumber,
  RESIDENCE_GRADE_LABELS,
  ResidenceStatus,
  resolveExpenseCategory,
} from '../../types/nayaka';
import { formatTanggalId } from '../../utils/dateWib';
import { ModalShell } from '../common/ModalShell';

interface DashboardInsightsSectionProps {
  today: string;
}

type FinancePeriodMode = 'BULANAN' | 'TRIWULAN' | 'SEMESTER' | 'TAHUNAN';
type AvailabilityModalFilter = 'SEMUA' | 'CUTI_IZIN' | 'DL_DIKLAT' | 'PLH_PLT';
type ResidenceModalFilter = 'SEMUA' | ResidenceStatus;

const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

const QUARTER_LABELS: Record<QuarterNumber, string> = {
  1: 'Triwulan I (Jan–Mar)',
  2: 'Triwulan II (Apr–Jun)',
  3: 'Triwulan III (Jul–Sep)',
  4: 'Triwulan IV (Okt–Des)',
};

const RESIDENCE_STATUS_LABELS: Record<ResidenceStatus, string> = {
  DIHUNI: 'Dihuni',
  TERSEDIA: 'Tersedia',
  PERBAIKAN: 'Perbaikan',
};

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount || 0).toLocaleString('id-ID')}`;
}

function formatCompactRupiah(amount: number): string {
  const abs = Math.abs(amount || 0);
  if (abs >= 1_000_000_000) {
    return `Rp ${(amount / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} M`;
  }
  if (abs >= 1_000_000) {
    return `Rp ${(amount / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} Jt`;
  }
  return formatRupiah(amount);
}

function getPlanQuarterValue(plan: BudgetPlan, q: QuarterNumber): number {
  if (q === 1) return Number(plan.rencanaQ1) || 0;
  if (q === 2) return Number(plan.rencanaQ2) || 0;
  if (q === 3) return Number(plan.rencanaQ3) || 0;
  return Number(plan.rencanaQ4) || 0;
}

function getPlanTotalValue(plan: BudgetPlan): number {
  const pagu = Number(plan.paguTotal) || 0;
  if (pagu > 0) return pagu;
  return (
    (Number(plan.rencanaQ1) || 0) +
    (Number(plan.rencanaQ2) || 0) +
    (Number(plan.rencanaQ3) || 0) +
    (Number(plan.rencanaQ4) || 0)
  );
}

function getRealizationMonth(r: BudgetRealization): number {
  const parsed = Number(String(r.tanggal || '').slice(5, 7));
  if (parsed >= 1 && parsed <= 12) return parsed;
  const q = Number(r.triwulan) || 1;
  return (q - 1) * 3 + 1;
}

function getRealizationQuarter(r: BudgetRealization): QuarterNumber {
  const q = Number(r.triwulan);
  if (q === 1 || q === 2 || q === 3 || q === 4) return q;
  const month = getRealizationMonth(r);
  return Math.min(4, Math.max(1, Math.ceil(month / 3))) as QuarterNumber;
}

function formatReplacementLabel(rawName: string): string {
  const trimmed = rawName.trim();
  if (/\bplt\b/i.test(trimmed)) return trimmed;
  if (/\bplh\b/i.test(trimmed)) return trimmed;
  return `${trimmed} (Plh/Plt)`;
}

export const DashboardInsightsSection: React.FC<DashboardInsightsSectionProps> = ({ today }) => {
  const { data } = useNayaka();

  const currentYear = Number(today.slice(0, 4)) || 2026;
  const currentMonth = Number(today.slice(5, 7)) || 1;
  const currentQuarter = (Math.min(4, Math.max(1, Math.ceil(currentMonth / 3))) as QuarterNumber) || 1;
  const currentSemester: 1 | 2 = currentMonth <= 6 ? 1 : 2;

  // Modal states (terbuka untuk seluruh role)
  const [availabilityModalOpen, setAvailabilityModalOpen] = useState(false);
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityModalFilter>('SEMUA');

  const [residenceModalOpen, setResidenceModalOpen] = useState(false);
  const [residenceFilter, setResidenceFilter] = useState<ResidenceModalFilter>('SEMUA');

  const [financeModalOpen, setFinanceModalOpen] = useState(false);
  const [financeModalUnitId, setFinanceModalUnitId] = useState<string>('ALL');

  // Filter Showcase Rencana & Realisasi Belanja
  const [periodMode, setPeriodMode] = useState<FinancePeriodMode>('TRIWULAN');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState<QuarterNumber>(currentQuarter);
  const [selectedSemester, setSelectedSemester] = useState<1 | 2>(currentSemester);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('ALL');

  // Filter Card Pagu, Realisasi & Penyerapan Menurut Jenis Belanja (51, 52, 53) Triwulanan Akumulatif
  const [expenseYear, setExpenseYear] = useState<number>(currentYear);
  const [expenseQuarterCutoff, setExpenseQuarterCutoff] = useState<QuarterNumber>(currentQuarter);
  const [expenseUnitId, setExpenseUnitId] = useState<string>('ALL');
  const [expenseDetailJenis, setExpenseDetailJenis] = useState<ExpenseCategoryCode | null>(null);

  // 1. Pegawai Cuti / Izin / Dinas Luar & Plh / Plt Hari Berjalan
  const todayAbsences = useMemo(() => {
    return data.availabilities
      .filter(
        (av) =>
          av.status === 'DISETUJUI' &&
          today >= av.tanggalMulai &&
          today <= av.tanggalSelesai
      )
      .slice()
      .sort((a, b) => {
        const aHasPlh = a.penggantiNama?.trim() ? 0 : 1;
        const bHasPlh = b.penggantiNama?.trim() ? 0 : 1;
        if (aHasPlh !== bHasPlh) return aHasPlh - bHasPlh;
        return a.subjekNama.localeCompare(b.subjekNama);
      });
  }, [data.availabilities, today]);

  const plhEntries = useMemo(
    () => todayAbsences.filter((av) => Boolean(av.penggantiNama && av.penggantiNama.trim())),
    [todayAbsences]
  );

  const absenceBreakdown = useMemo(() => {
    let cuti = 0;
    let izin = 0;
    let dinasLuar = 0;
    let diklat = 0;
    todayAbsences.forEach((av) => {
      if (av.jenis === 'CUTI') cuti += 1;
      else if (av.jenis === 'IZIN') izin += 1;
      else if (av.jenis === 'DINAS_LUAR') dinasLuar += 1;
      else if (av.jenis === 'DIKLAT') diklat += 1;
    });
    return { cuti, izin, dinasLuar, diklat };
  }, [todayAbsences]);

  const modalFilteredAbsences = useMemo(() => {
    switch (availabilityFilter) {
      case 'CUTI_IZIN':
        return todayAbsences.filter((av) => av.jenis === 'CUTI' || av.jenis === 'IZIN');
      case 'DL_DIKLAT':
        return todayAbsences.filter((av) => av.jenis === 'DINAS_LUAR' || av.jenis === 'DIKLAT');
      case 'PLH_PLT':
        return plhEntries;
      default:
        return todayAbsences;
    }
  }, [availabilityFilter, plhEntries, todayAbsences]);

  // 2. Penghunian Rumah Dinas
  const residenceStats = useMemo(() => {
    const all = data.officialResidences;
    const occupied = all.filter((r) => r.status === 'DIHUNI');
    const available = all.filter((r) => r.status === 'TERSEDIA');
    const repair = all.filter((r) => r.status === 'PERBAIKAN');
    const occupancyPct = all.length > 0 ? Math.round((occupied.length / all.length) * 100) : 0;
    return {
      all,
      occupied,
      available,
      repair,
      occupancyPct,
    };
  }, [data.officialResidences]);

  const modalFilteredResidences = useMemo(() => {
    if (residenceFilter === 'SEMUA') return residenceStats.all;
    return residenceStats.all.filter((r) => r.status === residenceFilter);
  }, [residenceFilter, residenceStats.all]);

  // 3. Showcase Rencana & Realisasi Belanja
  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    data.budgetPlans.forEach((p) => {
      if (p.tahunAnggaran) years.add(p.tahunAnggaran);
    });
    data.budgetRealizations.forEach((r) => {
      if (r.tahunAnggaran) years.add(r.tahunAnggaran);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [currentYear, data.budgetPlans, data.budgetRealizations]);

  const workUnits = useMemo(() => {
    const filtered = data.units.filter((u) => u.isActive && u.id !== 'unit-kanwil');
    return filtered.length > 0 ? filtered : data.units.filter((u) => u.id !== 'unit-kanwil');
  }, [data.units]);

  const computePlanForPeriod = (plan: BudgetPlan): number => {
    if (periodMode === 'TAHUNAN') return getPlanTotalValue(plan);
    if (periodMode === 'SEMESTER') {
      return selectedSemester === 1
        ? (Number(plan.rencanaQ1) || 0) + (Number(plan.rencanaQ2) || 0)
        : (Number(plan.rencanaQ3) || 0) + (Number(plan.rencanaQ4) || 0);
    }
    if (periodMode === 'TRIWULAN') {
      return getPlanQuarterValue(plan, selectedQuarter);
    }
    const q = Math.min(4, Math.max(1, Math.ceil(selectedMonth / 3))) as QuarterNumber;
    return Math.round(getPlanQuarterValue(plan, q) / 3);
  };

  const isRealizationInPeriod = (r: BudgetRealization): boolean => {
    if (r.tahunAnggaran !== selectedYear) return false;
    if (periodMode === 'TAHUNAN') return true;
    if (periodMode === 'SEMESTER') {
      const q = getRealizationQuarter(r);
      return selectedSemester === 1 ? q <= 2 : q >= 3;
    }
    if (periodMode === 'TRIWULAN') {
      return getRealizationQuarter(r) === selectedQuarter;
    }
    return getRealizationMonth(r) === selectedMonth;
  };

  const periodLabel = useMemo(() => {
    if (periodMode === 'TAHUNAN') return `Tahun Anggaran ${selectedYear}`;
    if (periodMode === 'SEMESTER') {
      return `${selectedSemester === 1 ? 'Semester I (Jan–Jun)' : 'Semester II (Jul–Des)'} ${selectedYear}`;
    }
    if (periodMode === 'TRIWULAN') {
      return `${QUARTER_LABELS[selectedQuarter]} ${selectedYear}`;
    }
    const monthName = MONTH_OPTIONS.find((m) => m.value === selectedMonth)?.label || `Bulan ${selectedMonth}`;
    return `${monthName} ${selectedYear} (Target 1/3 TW)`;
  }, [periodMode, selectedMonth, selectedQuarter, selectedSemester, selectedYear]);

  const financeSummary = useMemo(() => {
    const unitScope = selectedUnitId === 'ALL' ? null : selectedUnitId;

    const scopedPlans = data.budgetPlans.filter(
      (p) => p.tahunAnggaran === selectedYear && (!unitScope || p.unitId === unitScope)
    );
    const scopedRealizations = data.budgetRealizations.filter(
      (r) => isRealizationInPeriod(r) && (!unitScope || r.unitId === unitScope)
    );

    const totalPlan = scopedPlans.reduce((sum, p) => sum + computePlanForPeriod(p), 0);
    const totalRealization = scopedRealizations.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);
    const totalAnnualPagu = scopedPlans.reduce((sum, p) => sum + getPlanTotalValue(p), 0);
    const pct = totalPlan > 0 ? Math.round((totalRealization / totalPlan) * 1000) / 10 : 0;
    const remaining = totalPlan - totalRealization;

    const displayUnits = unitScope
      ? workUnits.filter((u) => u.id === unitScope)
      : workUnits;

    const unitRows = displayUnits
      .map((u) => {
        const uPlans = data.budgetPlans.filter(
          (p) => p.tahunAnggaran === selectedYear && p.unitId === u.id
        );
        const uReal = data.budgetRealizations.filter(
          (r) => isRealizationInPeriod(r) && r.unitId === u.id
        );
        const rencana = uPlans.reduce((sum, p) => sum + computePlanForPeriod(p), 0);
        const realisasi = uReal.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);
        const pagu = uPlans.reduce((sum, p) => sum + getPlanTotalValue(p), 0);
        const serapanPct = rencana > 0 ? Math.round((realisasi / rencana) * 1000) / 10 : 0;
        return {
          unit: u,
          planCount: uPlans.length,
          realCount: uReal.length,
          pagu,
          rencana,
          realisasi,
          sisa: rencana - realisasi,
          serapanPct,
        };
      })
      .filter((row) => row.planCount > 0 || row.realCount > 0 || unitScope !== null);

    return {
      totalPlan,
      totalRealization,
      totalAnnualPagu,
      pct,
      remaining,
      unitRows,
      scopedPlans,
      scopedRealizations,
    };
  }, [
    data.budgetPlans,
    data.budgetRealizations,
    periodMode,
    selectedMonth,
    selectedQuarter,
    selectedSemester,
    selectedUnitId,
    selectedYear,
    workUnits,
  ]);

  const openFinanceDetailModal = (unitId: string) => {
    setFinanceModalUnitId(unitId);
    setFinanceModalOpen(true);
  };

  const modalFinanceData = useMemo(() => {
    const scope = financeModalUnitId === 'ALL' ? null : financeModalUnitId;
    const plans = data.budgetPlans.filter(
      (p) => p.tahunAnggaran === selectedYear && (!scope || p.unitId === scope)
    );
    const realizations = data.budgetRealizations
      .filter((r) => isRealizationInPeriod(r) && (!scope || r.unitId === scope))
      .slice()
      .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));

    const totalPlan = plans.reduce((sum, p) => sum + computePlanForPeriod(p), 0);
    const totalRealization = realizations.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);
    const pct = totalPlan > 0 ? Math.round((totalRealization / totalPlan) * 1000) / 10 : 0;
    return { plans, realizations, totalPlan, totalRealization, pct };
  }, [
    data.budgetPlans,
    data.budgetRealizations,
    financeModalUnitId,
    periodMode,
    selectedMonth,
    selectedQuarter,
    selectedSemester,
    selectedYear,
  ]);

  // 4. Pagu, Realisasi Anggaran & Tingkat Penyerapan Menurut Jenis Belanja (51, 52, 53) Triwulanan Akumulatif
  const expenseTypeSummary = useMemo(() => {
    const unitScope = expenseUnitId === 'ALL' ? null : expenseUnitId;
    const planMap = new Map<string, BudgetPlan>();
    data.budgetPlans.forEach((p) => {
      planMap.set(p.id, p);
    });

    const scopedPlans = data.budgetPlans.filter(
      (p) => p.tahunAnggaran === expenseYear && (!unitScope || p.unitId === unitScope)
    );
    const scopedRealizations = data.budgetRealizations.filter(
      (r) => r.tahunAnggaran === expenseYear && (!unitScope || r.unitId === unitScope)
    );

    const categories: ExpenseCategoryCode[] = ['51', '52', '53'];
    const rows = categories.map((code) => {
      const catPlans = scopedPlans.filter(
        (p) => resolveExpenseCategory(p.jenisBelanja, p.kodeAkun) === code
      );
      const catReals = scopedRealizations.filter((r) => {
        if (!r.planId) return false;
        const linked = planMap.get(r.planId);
        if (!linked) return false;
        return resolveExpenseCategory(linked.jenisBelanja, linked.kodeAkun) === code;
      });

      const pagu = catPlans.reduce((sum, p) => sum + getPlanTotalValue(p), 0);

      const renQ1 = catPlans.reduce((s, p) => s + (Number(p.rencanaQ1) || 0), 0);
      const renQ2 = catPlans.reduce((s, p) => s + (Number(p.rencanaQ2) || 0), 0);
      const renQ3 = catPlans.reduce((s, p) => s + (Number(p.rencanaQ3) || 0), 0);
      const renQ4 = catPlans.reduce((s, p) => s + (Number(p.rencanaQ4) || 0), 0);

      const planCum: Record<QuarterNumber, number> = {
        1: renQ1,
        2: renQ1 + renQ2,
        3: renQ1 + renQ2 + renQ3,
        4: renQ1 + renQ2 + renQ3 + renQ4,
      };

      const realPerQ: Record<QuarterNumber, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      catReals.forEach((r) => {
        const q = getRealizationQuarter(r);
        realPerQ[q] += Number(r.nominal) || 0;
      });

      const realCum: Record<QuarterNumber, number> = {
        1: realPerQ[1],
        2: realPerQ[1] + realPerQ[2],
        3: realPerQ[1] + realPerQ[2] + realPerQ[3],
        4: realPerQ[1] + realPerQ[2] + realPerQ[3] + realPerQ[4],
      };

      const pctCum: Record<QuarterNumber, number> = {
        1: pagu > 0 ? Math.round((realCum[1] / pagu) * 1000) / 10 : 0,
        2: pagu > 0 ? Math.round((realCum[2] / pagu) * 1000) / 10 : 0,
        3: pagu > 0 ? Math.round((realCum[3] / pagu) * 1000) / 10 : 0,
        4: pagu > 0 ? Math.round((realCum[4] / pagu) * 1000) / 10 : 0,
      };

      return {
        code,
        label: EXPENSE_CATEGORY_LABELS[code],
        shortLabel: EXPENSE_CATEGORY_SHORT_LABELS[code],
        pagu,
        planCum,
        realPerQ,
        realCum,
        pctCum,
        cutoffReal: realCum[expenseQuarterCutoff],
        cutoffPct: pctCum[expenseQuarterCutoff],
        sisaPagu: Math.max(0, pagu - realCum[expenseQuarterCutoff]),
        plans: catPlans,
        realizations: catReals,
      };
    });

    const unlinkedRealizationTotal = scopedRealizations
      .filter((r) => !r.planId || !planMap.has(r.planId))
      .filter((r) => getRealizationQuarter(r) <= expenseQuarterCutoff)
      .reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);

    const totalPagu = rows.reduce((s, r) => s + r.pagu, 0);
    const totalRealCum: Record<QuarterNumber, number> = {
      1: rows.reduce((s, r) => s + r.realCum[1], 0),
      2: rows.reduce((s, r) => s + r.realCum[2], 0),
      3: rows.reduce((s, r) => s + r.realCum[3], 0),
      4: rows.reduce((s, r) => s + r.realCum[4], 0),
    };
    const totalPctCum: Record<QuarterNumber, number> = {
      1: totalPagu > 0 ? Math.round((totalRealCum[1] / totalPagu) * 1000) / 10 : 0,
      2: totalPagu > 0 ? Math.round((totalRealCum[2] / totalPagu) * 1000) / 10 : 0,
      3: totalPagu > 0 ? Math.round((totalRealCum[3] / totalPagu) * 1000) / 10 : 0,
      4: totalPagu > 0 ? Math.round((totalRealCum[4] / totalPagu) * 1000) / 10 : 0,
    };

    return {
      rows,
      totalPagu,
      totalRealCum,
      totalPctCum,
      cutoffReal: totalRealCum[expenseQuarterCutoff],
      cutoffPct: totalPctCum[expenseQuarterCutoff],
      unlinkedRealizationTotal,
    };
  }, [data.budgetPlans, data.budgetRealizations, expenseQuarterCutoff, expenseUnitId, expenseYear]);

  const activeExpenseRow = useMemo(
    () =>
      expenseDetailJenis
        ? expenseTypeSummary.rows.find((row) => row.code === expenseDetailJenis) || null
        : null,
    [expenseDetailJenis, expenseTypeSummary.rows]
  );

  return (
    <div className="space-y-6">
      {/* Baris 1: 2 Card Interaktif Sejajar — Cuti/Izin/DL & Plh/Plt + Penghunian Rumah Dinas */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 1. Card Informasi Pegawai Cuti / Izin / Dinas Luar & Plh / Plt Hari Ini */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                  Pegawai Cuti / Izin / Dinas Luar &amp; Plh / Plt
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Hari berjalan ({formatTanggalId(today, false)}) · Dapat diakses semua peran
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAvailabilityFilter('SEMUA');
                  setAvailabilityModalOpen(true);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#092653] px-3 text-xs font-semibold text-[#092653] transition-colors hover:bg-[#F3F5F9] dark:border-slate-700 dark:text-[#D9AA43] dark:hover:bg-slate-800"
              >
                <span>Detail Informasi</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Ringkasan Angka Tabular Tanpa Pill */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setAvailabilityFilter('SEMUA');
                setAvailabilityModalOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setAvailabilityFilter('SEMUA');
                  setAvailabilityModalOpen(true);
                }
              }}
              className="mt-4 cursor-pointer rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 transition-colors hover:border-[#092653]/40 hover:bg-[#F3F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#092653] dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-[#D9AA43]/50"
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                    Pegawai Tidak Hadir / DL
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
                    {todayAbsences.length}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                    {absenceBreakdown.cuti} Cuti · {absenceBreakdown.izin} Izin · {absenceBreakdown.dinasLuar} DL · {absenceBreakdown.diklat} Diklat
                  </p>
                </div>
                <div className="border-l border-[#E5EAF1] pl-4 dark:border-slate-700">
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                    Penugasan Plh / Plt Aktif
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#183D6B] dark:text-[#D9AA43]">
                    {plhEntries.length}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                    {plhEntries.length > 0 ? 'Pejabat pengganti bertugas hari ini' : 'Tidak ada Plh/Plt hari ini'}
                  </p>
                </div>
              </div>
            </div>

            {/* Daftar Ringkas Hari Ini (Klik Baris Buka Detail Modal) */}
            <div className="mt-4 divide-y divide-[#E5EAF1] dark:divide-slate-800">
              {todayAbsences.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#64748B] dark:text-slate-400">
                  Seluruh pegawai dan pimpinan tercatat hadir pada hari ini.
                </div>
              ) : (
                todayAbsences.slice(0, 4).map((av) => {
                  const unit = data.units.find((u) => u.id === av.unitId);
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        setAvailabilityFilter('SEMUA');
                        setAvailabilityModalOpen(true);
                      }}
                      className="flex w-full items-start justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[#F8FAFC] sm:px-1.5 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {av.subjekNama}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#64748B] dark:text-slate-400">
                          {AVAILABILITY_KIND_LABELS[av.jenis] ?? av.jenis}
                          <span aria-hidden="true"> · </span>
                          {unit?.kode ?? 'Unit'}
                          {av.penggantiNama ? (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-semibold text-[#092653] dark:text-[#D9AA43]">
                                Plh/Plt: {av.penggantiNama}
                              </span>
                            </>
                          ) : null}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                        {av.tanggalMulai === av.tanggalSelesai
                          ? av.sepanjangHari
                            ? 'Seharian'
                            : `${av.waktuMulai || ''}-${av.waktuSelesai || ''}`
                          : `s.d. ${av.tanggalSelesai.slice(5)}`}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {todayAbsences.length > 4 && (
            <button
              type="button"
              onClick={() => {
                setAvailabilityFilter('SEMUA');
                setAvailabilityModalOpen(true);
              }}
              className="mt-3 w-full border-t border-[#E5EAF1] pt-3 text-center text-xs font-semibold text-[#183D6B] hover:underline dark:border-slate-800 dark:text-[#D9AA43]"
            >
              Lihat seluruh {todayAbsences.length} data cuti, izin, DL &amp; Plh/Plt hari ini
            </button>
          )}
        </div>

        {/* 3. Showcase Penghunian Rumah Dinas */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                  Penghunian Rumah Dinas
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Okupansi unit rumah dinas &amp; daftar penghuni pegawai aktif
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setResidenceFilter('SEMUA');
                  setResidenceModalOpen(true);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#092653] px-3 text-xs font-semibold text-[#092653] transition-colors hover:bg-[#F3F5F9] dark:border-slate-700 dark:text-[#D9AA43] dark:hover:bg-slate-800"
              >
                <span>Detail Hunian</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Persentase Tingkat Hunian (Clickable) */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setResidenceFilter('SEMUA');
                setResidenceModalOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setResidenceFilter('SEMUA');
                  setResidenceModalOpen(true);
                }
              }}
              className="mt-4 cursor-pointer rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 transition-colors hover:border-[#092653]/40 hover:bg-[#F3F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#092653] dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-[#D9AA43]/50"
            >
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                    Persentase Tingkat Hunian
                  </p>
                  <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#092653] dark:text-white">
                    {residenceStats.occupancyPct}%
                  </p>
                </div>
                <div className="text-right text-[11px] text-[#64748B] dark:text-slate-400">
                  <p className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {residenceStats.occupied.length} / {residenceStats.all.length} Unit Dihuni
                  </p>
                  <p className="mt-0.5">
                    {residenceStats.available.length} Tersedia · {residenceStats.repair.length} Perbaikan
                  </p>
                </div>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E5EAF1] dark:bg-slate-700">
                <div
                  className="h-full rounded-full bg-[#092653] transition-all dark:bg-[#D9AA43]"
                  style={{ width: `${residenceStats.occupancyPct}%` }}
                />
              </div>
            </div>

            {/* Daftar Rumah Dinas yang Dihuni Pegawai */}
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Rumah Dinas yang Dihuni Pegawai
              </p>
              <div className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {residenceStats.occupied.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#64748B] dark:text-slate-400">
                    Belum ada unit rumah dinas berstatus dihuni saat ini.
                  </div>
                ) : (
                  residenceStats.occupied.slice(0, 4).map((r) => {
                    const occupantUser = r.penghuniUserId
                      ? data.users.find((u) => u.id === r.penghuniUserId)
                      : undefined;
                    const occupantUnit = occupantUser
                      ? data.units.find((un) => un.id === occupantUser.unitId)
                      : undefined;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setResidenceFilter('DIHUNI');
                          setResidenceModalOpen(true);
                        }}
                        className="flex w-full items-start justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[#F8FAFC] sm:px-1.5 dark:hover:bg-slate-800/40"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-[#092653] dark:text-[#D9AA43]">{r.kode}</span>
                            <span aria-hidden="true"> · </span>
                            {r.namaUnit}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#64748B] dark:text-slate-400">
                            Penghuni: <strong className="font-medium text-slate-700 dark:text-slate-200">{r.penghuniNama || occupantUser?.nama || '-'}</strong>
                            {occupantUnit ? ` (${occupantUnit.kode})` : ''}
                            <span aria-hidden="true"> · </span>
                            {RESIDENCE_GRADE_LABELS[r.golongan]?.split(' ')[0] + ' ' + (RESIDENCE_GRADE_LABELS[r.golongan]?.split(' ')[1] || '')}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                          {r.tanggalMulaiHuni ? `Sejak ${r.tanggalMulaiHuni.slice(0, 7)}` : 'Aktif'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {residenceStats.all.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setResidenceFilter('SEMUA');
                setResidenceModalOpen(true);
              }}
              className="mt-3 w-full border-t border-[#E5EAF1] pt-3 text-center text-xs font-semibold text-[#183D6B] hover:underline dark:border-slate-800 dark:text-[#D9AA43]"
            >
              Klik untuk melihat seluruh {residenceStats.all.length} unit rumah dinas &amp; riwayat hunian
            </button>
          )}
        </div>
      </section>

      {/* 2. Showcase Data Rencana dan Realisasi Belanja (Bulanan, Triwulan, Semester, Tahunan + Filter Unit Kerja) */}
      <section className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5EAF1] pb-4 xl:flex-row xl:items-center dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Rencana &amp; Realisasi Belanja Anggaran
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              {periodLabel} · {selectedUnitId === 'ALL' ? 'Seluruh Bagian / Bidang' : workUnits.find((u) => u.id === selectedUnitId)?.nama || 'Unit Kerja'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Period Selector */}
            <div className="flex flex-wrap rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'BULANAN', label: 'Bulanan' },
                  { id: 'TRIWULAN', label: 'Triwulan' },
                  { id: 'SEMESTER', label: 'Semester' },
                  { id: 'TAHUNAN', label: 'Tahunan' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPeriodMode(m.id)}
                  className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    periodMode === m.id
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Sub-Period Selector */}
            {periodMode === 'BULANAN' && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                aria-label="Pilih bulan anggaran"
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {MONTH_OPTIONS.map((mo) => (
                  <option key={mo.value} value={mo.value}>
                    {mo.label}
                  </option>
                ))}
              </select>
            )}

            {periodMode === 'TRIWULAN' && (
              <select
                value={selectedQuarter}
                onChange={(e) => setSelectedQuarter(Number(e.target.value) as QuarterNumber)}
                aria-label="Pilih triwulan anggaran"
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value={1}>Triwulan I (Jan–Mar)</option>
                <option value={2}>Triwulan II (Apr–Jun)</option>
                <option value={3}>Triwulan III (Jul–Sep)</option>
                <option value={4}>Triwulan IV (Okt–Des)</option>
              </select>
            )}

            {periodMode === 'SEMESTER' && (
              <select
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(Number(e.target.value) as 1 | 2)}
                aria-label="Pilih semester anggaran"
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value={1}>Semester I (Jan–Jun)</option>
                <option value={2}>Semester II (Jul–Des)</option>
              </select>
            )}

            {/* Tahun Anggaran */}
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              aria-label="Pilih tahun anggaran"
              className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs font-semibold text-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  TA {yr}
                </option>
              ))}
            </select>

            {/* Filter Unit Kerja Bagian/Bidang */}
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              aria-label="Filter Unit Kerja Bagian atau Bidang"
              className="h-9 max-w-[220px] rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Semua Bagian / Bidang</option>
              {workUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.kode} · {u.nama}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => openFinanceDetailModal(selectedUnitId)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#092653] px-3 text-xs font-semibold text-[#092653] transition-colors hover:bg-[#F3F5F9] dark:border-slate-700 dark:text-[#D9AA43] dark:hover:bg-slate-800"
            >
              <span>Rincian Transaksi</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Ringkasan Metrik Belanja (Flat hairline grid, tanpa cards-in-cards) */}
        <div className="mt-4 grid grid-cols-2 divide-y divide-[#E5EAF1] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="p-4">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Rencana Belanja Periode
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#092653] dark:text-white">
              {formatCompactRupiah(financeSummary.totalPlan)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
              {formatRupiah(financeSummary.totalPlan)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Realisasi Belanja
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCompactRupiah(financeSummary.totalRealization)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
              {financeSummary.scopedRealizations.length} dokumen SP2D/transaksi
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Persentase Serapan
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#183D6B] dark:text-[#D9AA43]">
              {financeSummary.pct}%
            </p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAF1] dark:bg-slate-700">
              <div
                className="h-full rounded-full bg-[#092653] dark:bg-[#D9AA43]"
                style={{ width: `${Math.min(100, Math.max(0, financeSummary.pct))}%` }}
              />
            </div>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Sisa Rencana / Selisih
            </p>
            <p
              className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                financeSummary.remaining < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-800 dark:text-slate-100'
              }`}
            >
              {formatCompactRupiah(financeSummary.remaining)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
              Pagu TA {selectedYear}: {formatCompactRupiah(financeSummary.totalAnnualPagu)}
            </p>
          </div>
        </div>

        {/* Tabel Breakdown Per Bagian / Bidang */}
        <div className="mt-4 overflow-x-auto">
          {financeSummary.unitRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
              Belum ada data rencana atau realisasi belanja pada filter tahun dan unit kerja ini.
            </div>
          ) : (
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Bagian / Bidang</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Pagu Tahunan</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Rencana Periode</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Realisasi Periode</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Sisa Rencana</th>
                  <th className="py-2.5 text-right font-medium">Capaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {financeSummary.unitRows.map((row) => (
                  <tr
                    key={row.unit.id}
                    onClick={() => openFinanceDetailModal(row.unit.id)}
                    className="cursor-pointer transition-colors odd:bg-white even:bg-[#F8FAFC] hover:bg-[#EEF2F8] dark:odd:bg-slate-900 dark:even:bg-slate-900/60 dark:hover:bg-slate-800"
                  >
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {row.unit.kode} · {row.unit.nama}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        {row.planCount} program · {row.realCount} transaksi
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {formatRupiah(row.pagu)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums text-[#092653] dark:text-white">
                      {formatRupiah(row.rencana)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(row.realisasi)}
                    </td>
                    <td
                      className={`py-3 pr-4 text-right font-mono tabular-nums ${
                        row.sisa < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {formatRupiah(row.sisa)}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[#E5EAF1] sm:block dark:bg-slate-700">
                          <div
                            className="h-full rounded-full bg-[#092653] dark:bg-[#D9AA43]"
                            style={{ width: `${Math.min(100, Math.max(0, row.serapanPct))}%` }}
                          />
                        </div>
                        <span className="font-mono font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                          {row.serapanPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* 4. Card Pagu, Realisasi Anggaran & Tingkat Penyerapan Menurut Jenis Belanja (51, 52, 53) Triwulanan Akumulatif */}
      <section className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E5EAF1] pb-4 xl:flex-row xl:items-center dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Pagu, Realisasi &amp; Penyerapan Menurut Jenis Belanja (51, 52, 53)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Akumulatif triwulanan s.d. TW {expenseQuarterCutoff} TA {expenseYear} ·{' '}
              {expenseUnitId === 'ALL'
                ? 'Seluruh Bagian / Bidang'
                : workUnits.find((u) => u.id === expenseUnitId)?.nama || 'Unit Kerja'}{' '}
              · Klik jenis belanja untuk rincian program &amp; SP2D
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Cumulative Quarter Selector */}
            <div className="flex flex-wrap rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
              {([1, 2, 3, 4] as QuarterNumber[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setExpenseQuarterCutoff(q)}
                  className={`whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    expenseQuarterCutoff === q
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {q === 1 ? 's.d. TW I' : q === 2 ? 's.d. TW II' : q === 3 ? 's.d. TW III' : 's.d. TW IV'}
                </button>
              ))}
            </div>

            <select
              value={expenseYear}
              onChange={(e) => setExpenseYear(Number(e.target.value))}
              aria-label="Pilih tahun anggaran jenis belanja"
              className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs font-semibold text-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  TA {yr}
                </option>
              ))}
            </select>

            <select
              value={expenseUnitId}
              onChange={(e) => setExpenseUnitId(e.target.value)}
              aria-label="Filter unit kerja jenis belanja"
              className="h-9 max-w-[220px] rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Semua Bagian / Bidang</option>
              {workUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.kode} · {u.nama}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3 Ringkasan Jenis Belanja (51, 52, 53) dalam 1 Container Hairline */}
        <div className="mt-4 grid grid-cols-1 divide-y divide-[#E5EAF1] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
          {expenseTypeSummary.rows.map((row) => (
            <button
              key={row.code}
              type="button"
              onClick={() => setExpenseDetailJenis(row.code)}
              className="p-4 text-left transition-colors hover:bg-[#F3F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#092653] dark:hover:bg-slate-800/70"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#092653] dark:text-white">{row.label}</p>
                <span className="font-mono text-xs font-bold tabular-nums text-[#183D6B] dark:text-[#D9AA43]">
                  {row.cutoffPct}%
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAF1] dark:bg-slate-700">
                <div
                  className="h-full rounded-full bg-[#092653] dark:bg-[#D9AA43]"
                  style={{ width: `${Math.min(100, Math.max(0, row.cutoffPct))}%` }}
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">Pagu TA {expenseYear}</p>
                  <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatCompactRupiah(row.pagu)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Realisasi s.d. TW {expenseQuarterCutoff}
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatCompactRupiah(row.cutoffReal)}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Matriks Triwulanan Akumulatif 51, 52, 53 */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Jenis Belanja</th>
                <th className="px-2 py-2.5 text-right font-medium">Pagu TA {expenseYear}</th>
                {([1, 2, 3, 4] as QuarterNumber[]).map((q) => (
                  <th
                    key={q}
                    className={`px-2 py-2.5 text-right font-medium ${
                      q === expenseQuarterCutoff ? 'text-[#092653] dark:text-[#D9AA43]' : ''
                    }`}
                  >
                    {q === 1 ? 's.d. TW I' : q === 2 ? 's.d. TW II' : q === 3 ? 's.d. TW III' : 's.d. TW IV'}
                  </th>
                ))}
                <th className="py-2.5 pl-3 text-right font-medium">
                  Penyerapan s.d. TW {expenseQuarterCutoff}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
              {expenseTypeSummary.rows.map((row) => (
                <tr
                  key={row.code}
                  onClick={() => setExpenseDetailJenis(row.code)}
                  className="cursor-pointer transition-colors odd:bg-white even:bg-[#F8FAFC] hover:bg-[#EEF2F8] dark:odd:bg-slate-900 dark:even:bg-slate-900/60 dark:hover:bg-slate-800"
                >
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-[#092653] dark:text-white">{row.label}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      {row.plans.length} program · {row.realizations.length} dokumen SP2D
                    </p>
                  </td>
                  <td className="px-2 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatRupiah(row.pagu)}
                  </td>
                  {([1, 2, 3, 4] as QuarterNumber[]).map((q) => {
                    const isCutoff = q === expenseQuarterCutoff;
                    return (
                      <td
                        key={q}
                        className={`px-2 py-3 text-right font-mono tabular-nums ${
                          isCutoff ? 'bg-[#092653]/[0.04] dark:bg-slate-800/70' : ''
                        }`}
                      >
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(row.realCum[q])}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                          Serapan {row.pctCum[q]}%
                        </p>
                      </td>
                    );
                  })}
                  <td className="py-3 pl-3 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[#E5EAF1] sm:block dark:bg-slate-700">
                        <div
                          className="h-full rounded-full bg-[#092653] dark:bg-[#D9AA43]"
                          style={{ width: `${Math.min(100, Math.max(0, row.cutoffPct))}%` }}
                        />
                      </div>
                      <span className="font-mono font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                        {row.cutoffPct}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#092653]/20 bg-[#F8FAFC] font-semibold dark:border-slate-700 dark:bg-slate-800/80">
                <td className="py-3 pr-4 text-[#092653] dark:text-white">
                  Total Jenis Belanja (51 + 52 + 53)
                </td>
                <td className="px-2 py-3 text-right font-mono tabular-nums text-[#092653] dark:text-white">
                  {formatRupiah(expenseTypeSummary.totalPagu)}
                </td>
                {([1, 2, 3, 4] as QuarterNumber[]).map((q) => (
                  <td
                    key={q}
                    className={`px-2 py-3 text-right font-mono tabular-nums ${
                      q === expenseQuarterCutoff ? 'bg-[#092653]/[0.04] dark:bg-slate-800' : ''
                    }`}
                  >
                    <p className="text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(expenseTypeSummary.totalRealCum[q])}
                    </p>
                    <p className="text-[11px] font-normal text-[#64748B] dark:text-slate-400">
                      Serapan {expenseTypeSummary.totalPctCum[q]}%
                    </p>
                  </td>
                ))}
                <td className="py-3 pl-3 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {expenseTypeSummary.cutoffPct}%
                </td>
              </tr>
            </tfoot>
          </table>

          {expenseTypeSummary.unlinkedRealizationTotal > 0 && (
            <p className="mt-2.5 text-[11px] text-[#64748B] dark:text-slate-400">
              Catatan: Terdapat realisasi umum s.d. TW {expenseQuarterCutoff} sebesar{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                {formatRupiah(expenseTypeSummary.unlinkedRealizationTotal)}
              </span>{' '}
              yang belum ditautkan ke Program / Pagu tertentu.
            </p>
          )}
        </div>
      </section>

      {/* POP-UP MODAL 1: Detail Cuti / Izin / Dinas Luar & Plh / Plt Hari Berjalan */}
      <ModalShell
        isOpen={availabilityModalOpen}
        onClose={() => setAvailabilityModalOpen(false)}
        title="Detail Pegawai Cuti / Izin / Dinas Luar & Plh / Plt"
        subtitle={`Status ketersediaan disetujui pada ${formatTanggalId(today, true)} · Akses seluruh peran`}
        maxWidthClass="max-w-4xl"
        footer={
          <button
            type="button"
            onClick={() => setAvailabilityModalOpen(false)}
            className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
          >
            Tutup
          </button>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'SEMUA', label: `Semua (${todayAbsences.length})` },
                  {
                    id: 'CUTI_IZIN',
                    label: `Cuti & Izin (${absenceBreakdown.cuti + absenceBreakdown.izin})`,
                  },
                  {
                    id: 'DL_DIKLAT',
                    label: `Dinas Luar & Diklat (${absenceBreakdown.dinasLuar + absenceBreakdown.diklat})`,
                  },
                  { id: 'PLH_PLT', label: `Daftar Plh / Plt (${plhEntries.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAvailabilityFilter(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    availabilityFilter === tab.id
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Menampilkan {modalFilteredAbsences.length} catatan aktif hari ini
            </p>
          </div>

          {modalFilteredAbsences.length === 0 ? (
            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] py-10 text-center text-xs text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              Tidak ada pegawai pada kategori filter ini pada hari berjalan.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                    <th className="px-3.5 py-2.5 font-medium">Pegawai / Pimpinan</th>
                    <th className="px-3.5 py-2.5 font-medium">Status &amp; Periode</th>
                    <th className="px-3.5 py-2.5 font-medium">Pejabat Pengganti (Plh / Plt)</th>
                    <th className="px-3.5 py-2.5 font-medium">Keterangan &amp; Surat Tugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {modalFilteredAbsences.map((av) => {
                    const unit = data.units.find((u) => u.id === av.unitId);
                    return (
                      <tr key={av.id} className="odd:bg-white even:bg-[#F8FAFC]/60 dark:odd:bg-slate-900 dark:even:bg-slate-900/50">
                        <td className="px-3.5 py-3 align-top">
                          <p className="font-semibold text-slate-900 dark:text-white">{av.subjekNama}</p>
                          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                            {av.jabatan || '-'} · {unit?.nama || 'Umum'}
                          </p>
                        </td>
                        <td className="px-3.5 py-3 align-top">
                          <p className="font-semibold text-[#092653] dark:text-[#D9AA43]">
                            {AVAILABILITY_KIND_LABELS[av.jenis] ?? av.jenis}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                            {av.tanggalMulai === av.tanggalSelesai
                              ? av.tanggalMulai
                              : `${av.tanggalMulai} s.d. ${av.tanggalSelesai}`}
                            {!av.sepanjangHari && av.waktuMulai
                              ? ` · ${av.waktuMulai}–${av.waktuSelesai || ''} WIB`
                              : ' · Seharian'}
                          </p>
                        </td>
                        <td className="px-3.5 py-3 align-top">
                          {av.penggantiNama ? (
                            <div className="flex items-start gap-1.5">
                              <UserCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {formatReplacementLabel(av.penggantiNama)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[#64748B] dark:text-slate-500">Tidak ditunjuk</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 align-top">
                          <p className="text-slate-700 dark:text-slate-300">
                            {av.tujuanAtauKeterangan || '-'}
                          </p>
                          {av.nomorSuratTugas && (
                            <p className="mt-0.5 font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                              ST: {av.nomorSuratTugas}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ModalShell>

      {/* POP-UP MODAL 2: Detail Rencana & Realisasi Belanja */}
      <ModalShell
        isOpen={financeModalOpen}
        onClose={() => setFinanceModalOpen(false)}
        title="Rincian Rencana & Realisasi Belanja"
        subtitle={`${periodLabel} · ${financeModalUnitId === 'ALL' ? 'Seluruh Bagian / Bidang' : workUnits.find((u) => u.id === financeModalUnitId)?.nama || ''}`}
        maxWidthClass="max-w-5xl"
        footer={
          <button
            type="button"
            onClick={() => setFinanceModalOpen(false)}
            className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
          >
            Tutup
          </button>
        }
      >
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[#D9AA43]" />
              <span className="font-semibold text-[#092653] dark:text-white">
                Filter Unit Kerja:
              </span>
              <select
                value={financeModalUnitId}
                onChange={(e) => setFinanceModalUnitId(e.target.value)}
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="ALL">Semua Bagian / Bidang</option>
                {workUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.kode} · {u.nama}
                  </option>
                ))}
              </select>
            </div>
            <div className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
              Rencana: <strong>{formatRupiah(modalFinanceData.totalPlan)}</strong> · Realisasi:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {formatRupiah(modalFinanceData.totalRealization)}
              </strong>{' '}
              ({modalFinanceData.pct}%)
            </div>
          </div>

          {/* Daftar Program / Rencana Anggaran */}
          <div>
            <h4 className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#092653] dark:text-white">
              <Building2 className="h-4 w-4 text-[#D9AA43]" />
              <span>Daftar Rencana Anggaran ({modalFinanceData.plans.length})</span>
            </h4>
            {modalFinanceData.plans.length === 0 ? (
              <p className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 text-center text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40">
                Belum ada rencana anggaran tercatat untuk filter ini.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                    <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                      <th className="px-3 py-2 font-medium">Unit &amp; Kode Akun</th>
                      <th className="px-3 py-2 font-medium">Nama Program / Kegiatan</th>
                      <th className="px-3 py-2 text-right font-medium">Pagu Tahunan</th>
                      <th className="px-3 py-2 text-right font-medium">Target Periode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                    {modalFinanceData.plans.map((p) => {
                      const unit = data.units.find((u) => u.id === p.unitId);
                      return (
                        <tr key={p.id}>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900 dark:text-white">{unit?.kode ?? '-'}</p>
                            <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">{p.kodeAkun}</p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-800 dark:text-slate-200">{p.namaProgram}</p>
                            {p.catatan && (
                              <p className="text-[11px] text-[#64748B] dark:text-slate-400">{p.catatan}</p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {formatRupiah(getPlanTotalValue(p))}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                            {formatRupiah(computePlanForPeriod(p))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Daftar Transaksi Realisasi */}
          <div>
            <h4 className="mb-2 flex items-center gap-1.5 font-display text-sm font-bold text-[#092653] dark:text-white">
              <CalendarDays className="h-4 w-4 text-[#D9AA43]" />
              <span>Realisasi Belanja Periode Terpilih ({modalFinanceData.realizations.length})</span>
            </h4>
            {modalFinanceData.realizations.length === 0 ? (
              <p className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 text-center text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40">
                Belum ada realisasi belanja pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                    <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                      <th className="px-3 py-2 font-medium">Tanggal &amp; TW</th>
                      <th className="px-3 py-2 font-medium">No. Dokumen / SP2D</th>
                      <th className="px-3 py-2 font-medium">Unit &amp; Uraian</th>
                      <th className="px-3 py-2 text-right font-medium">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                    {modalFinanceData.realizations.map((r) => {
                      const unit = data.units.find((u) => u.id === r.unitId);
                      return (
                        <tr key={r.id}>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {r.tanggal} · TW {getRealizationQuarter(r)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-[#092653] dark:text-white">
                            {r.nomorDokumen}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-900 dark:text-white">{r.uraian}</p>
                            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                              {unit?.nama ?? '-'} · Dicatat oleh {r.dicatatOleh}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(r.nominal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </ModalShell>

      {/* POP-UP MODAL 3: Detail Penghunian Rumah Dinas */}
      <ModalShell
        isOpen={residenceModalOpen}
        onClose={() => setResidenceModalOpen(false)}
        title="Detail Penghunian Rumah Dinas"
        subtitle={`Tingkat hunian ${residenceStats.occupancyPct}% (${residenceStats.occupied.length} dari ${residenceStats.all.length} unit dihuni) · Akses seluruh peran`}
        maxWidthClass="max-w-4xl"
        footer={
          <button
            type="button"
            onClick={() => setResidenceModalOpen(false)}
            className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
          >
            Tutup
          </button>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'SEMUA', label: `Semua (${residenceStats.all.length})` },
                  { id: 'DIHUNI', label: `Dihuni (${residenceStats.occupied.length})` },
                  { id: 'TERSEDIA', label: `Tersedia (${residenceStats.available.length})` },
                  { id: 'PERBAIKAN', label: `Perbaikan (${residenceStats.repair.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setResidenceFilter(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    residenceFilter === tab.id
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[#092653] dark:text-[#D9AA43]">
              <Home className="h-4 w-4" />
              <span>Tingkat Hunian: {residenceStats.occupancyPct}%</span>
            </div>
          </div>

          {modalFilteredResidences.length === 0 ? (
            <div className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] py-10 text-center text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40">
              Tidak ada unit rumah dinas pada kategori status ini.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="px-3.5 py-2.5 font-medium">Kode &amp; Nama Rumah Dinas</th>
                    <th className="px-3.5 py-2.5 font-medium">Golongan &amp; Alamat</th>
                    <th className="px-3.5 py-2.5 font-medium">Status &amp; Kondisi</th>
                    <th className="px-3.5 py-2.5 font-medium">Penghuni Pegawai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {modalFilteredResidences.map((r) => {
                    const occupantUser = r.penghuniUserId
                      ? data.users.find((u) => u.id === r.penghuniUserId)
                      : undefined;
                    const occupantUnit = occupantUser
                      ? data.units.find((un) => un.id === occupantUser.unitId)
                      : undefined;
                    return (
                      <tr key={r.id} className="odd:bg-white even:bg-[#F8FAFC]/60 dark:odd:bg-slate-900 dark:even:bg-slate-900/50">
                        <td className="px-3.5 py-3 align-top">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-[#092653] dark:text-[#D9AA43]">{r.kode}</span> · {r.namaUnit}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                            {r.kapasitasKamar} kamar tidur
                          </p>
                        </td>
                        <td className="px-3.5 py-3 align-top">
                          <p className="font-medium text-slate-800 dark:text-slate-200">
                            {RESIDENCE_GRADE_LABELS[r.golongan] ?? r.golongan}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                            {r.alamat}
                          </p>
                        </td>
                        <td className="px-3.5 py-3 align-top">
                          <p
                            className={`font-semibold ${
                              r.status === 'DIHUNI'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : r.status === 'TERSEDIA'
                                ? 'text-blue-700 dark:text-blue-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {RESIDENCE_STATUS_LABELS[r.status]} · Kondisi {r.kondisi}
                          </p>
                          {r.catatan && (
                            <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                              {r.catatan}
                            </p>
                          )}
                        </td>
                        <td className="px-3.5 py-3 align-top">
                          {r.status === 'DIHUNI' ? (
                            <div className="flex items-start gap-1.5">
                              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#092653] dark:text-[#D9AA43]" />
                              <div>
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {r.penghuniNama || occupantUser?.nama || '-'}
                                </p>
                                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                                  {occupantUser?.jabatan || 'Pegawai'}
                                  {occupantUnit ? ` · ${occupantUnit.nama}` : ''}
                                </p>
                                {r.tanggalMulaiHuni && (
                                  <p className="font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                                    Huni sejak: {r.tanggalMulaiHuni}
                                  </p>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#64748B] dark:text-slate-500">Belum berpenghuni</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ModalShell>

      {/* POP-UP MODAL 4: Detail Pagu & Realisasi Menurut Jenis Belanja (51 / 52 / 53) */}
      <ModalShell
        isOpen={Boolean(activeExpenseRow)}
        onClose={() => setExpenseDetailJenis(null)}
        title={activeExpenseRow ? `Rincian ${activeExpenseRow.label}` : 'Rincian Jenis Belanja'}
        subtitle={`Akumulatif s.d. TW ${expenseQuarterCutoff} TA ${expenseYear} · ${
          expenseUnitId === 'ALL'
            ? 'Seluruh Bagian / Bidang'
            : workUnits.find((u) => u.id === expenseUnitId)?.nama || 'Unit Kerja'
        } · Akses seluruh peran`}
        maxWidthClass="max-w-4xl"
        footer={
          <button
            type="button"
            onClick={() => setExpenseDetailJenis(null)}
            className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
          >
            Tutup
          </button>
        }
      >
        {activeExpenseRow && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 divide-y divide-[#E5EAF1] rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="p-3.5">
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">Pagu TA {expenseYear}</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#092653] dark:text-white">
                  {formatRupiah(activeExpenseRow.pagu)}
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Realisasi Akumulatif s.d. TW {expenseQuarterCutoff}
                </p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(activeExpenseRow.cutoffReal)}
                </p>
              </div>
              <div className="p-3.5">
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">Tingkat Penyerapan</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#183D6B] dark:text-[#D9AA43]">
                  {activeExpenseRow.cutoffPct}%
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-display text-sm font-bold text-[#092653] dark:text-white">
                Program &amp; Pagu {activeExpenseRow.shortLabel} ({activeExpenseRow.plans.length})
              </h4>
              {activeExpenseRow.plans.length === 0 ? (
                <p className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 text-center text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40">
                  Belum ada program/pagu untuk jenis belanja {activeExpenseRow.code}.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                      <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                        <th className="px-3 py-2 font-medium">Unit &amp; Kode Akun</th>
                        <th className="px-3 py-2 font-medium">Nama Program / Komponen</th>
                        <th className="px-3 py-2 text-right font-medium">Pagu Tahunan</th>
                        <th className="px-3 py-2 text-right font-medium">
                          Realisasi s.d. TW {expenseQuarterCutoff}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                      {activeExpenseRow.plans.map((p) => {
                        const unit = data.units.find((u) => u.id === p.unitId);
                        const linkedReal = activeExpenseRow.realizations
                          .filter(
                            (r) =>
                              r.planId === p.id &&
                              getRealizationQuarter(r) <= expenseQuarterCutoff
                          )
                          .reduce((s, r) => s + (Number(r.nominal) || 0), 0);
                        return (
                          <tr key={p.id}>
                            <td className="px-3 py-2.5">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {unit?.kode ?? '-'}
                              </p>
                              <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                                {p.kodeAkun || '-'}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-slate-800 dark:text-slate-200">
                              {p.namaProgram}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {formatRupiah(getPlanTotalValue(p))}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatRupiah(linkedReal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-2 font-display text-sm font-bold text-[#092653] dark:text-white">
                Transaksi Realisasi s.d. TW {expenseQuarterCutoff}
              </h4>
              {activeExpenseRow.realizations.filter(
                (r) => getRealizationQuarter(r) <= expenseQuarterCutoff
              ).length === 0 ? (
                <p className="rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-4 text-center text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40">
                  Belum ada realisasi belanja s.d. TW {expenseQuarterCutoff}.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E5EAF1] dark:border-slate-800">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-[#F8FAFC] dark:bg-slate-800/60">
                      <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                        <th className="px-3 py-2 font-medium">Tanggal &amp; TW</th>
                        <th className="px-3 py-2 font-medium">No. SP2D</th>
                        <th className="px-3 py-2 font-medium">Uraian &amp; Unit</th>
                        <th className="px-3 py-2 text-right font-medium">Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                      {activeExpenseRow.realizations
                        .filter((r) => getRealizationQuarter(r) <= expenseQuarterCutoff)
                        .slice()
                        .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')))
                        .map((r) => {
                          const unit = data.units.find((u) => u.id === r.unitId);
                          return (
                            <tr key={r.id}>
                              <td className="px-3 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {r.tanggal} · TW {getRealizationQuarter(r)}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-[#092653] dark:text-white">
                                {r.nomorDokumen || '-'}
                              </td>
                              <td className="px-3 py-2.5">
                                <p className="font-medium text-slate-900 dark:text-white">{r.uraian}</p>
                                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                                  {unit?.nama ?? '-'}
                                </p>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                {formatRupiah(r.nominal)}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
