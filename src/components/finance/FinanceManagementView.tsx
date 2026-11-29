import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarRange,
  FileSpreadsheet,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import {
  BudgetPlan,
  BudgetRealization,
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategoryCode,
  QuarterNumber,
  resolveExpenseCategory,
} from '../../types/nayaka';
import { formatTanggalId, todayWib } from '../../utils/dateWib';
import { canManageFinance } from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { TablePagination } from '../common/TablePagination';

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

const QUARTER_LABELS: Record<QuarterNumber, string> = {
  1: 'TW I (Jan–Mar)',
  2: 'TW II (Apr–Jun)',
  3: 'TW III (Jul–Sep)',
  4: 'TW IV (Okt–Des)',
};

export const FinanceManagementView: React.FC = () => {
  const {
    currentUser,
    data,
    saveBudgetPlan,
    deleteBudgetPlan,
    saveBudgetRealization,
    deleteBudgetRealization,
  } = useNayaka();

  const canEdit = canManageFinance(currentUser);
  const currentYear = Number(todayWib().slice(0, 4)) || 2026;
  const currentMonth = Number(todayWib().slice(5, 7)) || 1;
  const defaultQuarter = (Math.min(4, Math.max(1, Math.ceil(currentMonth / 3))) as QuarterNumber) || 1;

  const [tab, setTab] = useState<'REKAP' | 'RENCANA' | 'REALISASI'>('REKAP');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedQuarterCutoff, setSelectedQuarterCutoff] = useState<QuarterNumber>(defaultQuarter);
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState(1);

  // Modal Rencana Anggaran
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<BudgetPlan | null>(null);
  const [pYear, setPYear] = useState<number>(currentYear);
  const [pUnitId, setPUnitId] = useState<string>('unit-umum');
  const [pJenisBelanja, setPJenisBelanja] = useState<ExpenseCategoryCode>('52');
  const [pKodeAkun, setPKodeAkun] = useState<string>('');
  const [pNamaProgram, setPNamaProgram] = useState<string>('');
  const [pPaguTotal, setPPaguTotal] = useState<number>(0);
  const [pQ1, setPQ1] = useState<number>(0);
  const [pQ2, setPQ2] = useState<number>(0);
  const [pQ3, setPQ3] = useState<number>(0);
  const [pQ4, setPQ4] = useState<number>(0);
  const [pCatatan, setPCatatan] = useState<string>('');
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState('');

  // Modal Realisasi Belanja
  const [realModalOpen, setRealModalOpen] = useState(false);
  const [editingReal, setEditingReal] = useState<BudgetRealization | null>(null);
  const [rYear, setRYear] = useState<number>(currentYear);
  const [rUnitId, setRUnitId] = useState<string>('unit-umum');
  const [rPlanId, setRPlanId] = useState<string>('');
  const [rTriwulan, setRTriwulan] = useState<QuarterNumber>(defaultQuarter);
  const [rTanggal, setRTanggal] = useState<string>(todayWib());
  const [rNomorDokumen, setRNomorDokumen] = useState<string>('');
  const [rNominal, setRNominal] = useState<number>(0);
  const [rUraian, setRUraian] = useState<string>('');
  const [realBusy, setRealBusy] = useState(false);
  const [realError, setRealError] = useState('');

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

  const activeUnits = useMemo(
    () => data.units.filter((u) => u.isActive && u.id !== 'unit-kanwil'),
    [data.units]
  );

  const yearPlans = useMemo(
    () => data.budgetPlans.filter((p) => p.tahunAnggaran === selectedYear),
    [data.budgetPlans, selectedYear]
  );

  const yearRealizations = useMemo(
    () => data.budgetRealizations.filter((r) => r.tahunAnggaran === selectedYear),
    [data.budgetRealizations, selectedYear]
  );

  const unitCumulativeMatrix = useMemo(() => {
    const unitsToShow =
      unitFilter === 'ALL'
        ? data.units.filter((u) => u.isActive && (u.id !== 'unit-kanwil' || yearPlans.some((p) => p.unitId === u.id) || yearRealizations.some((r) => r.unitId === u.id)))
        : data.units.filter((u) => u.id === unitFilter);

    return unitsToShow.map((unit) => {
      const plans = yearPlans.filter((p) => p.unitId === unit.id);
      const reals = yearRealizations.filter((r) => r.unitId === unit.id);

      const pagu = plans.reduce((s, p) => s + p.paguTotal, 0);
      const renQ1 = plans.reduce((s, p) => s + p.rencanaQ1, 0);
      const renQ2 = plans.reduce((s, p) => s + p.rencanaQ2, 0);
      const renQ3 = plans.reduce((s, p) => s + p.rencanaQ3, 0);
      const renQ4 = plans.reduce((s, p) => s + p.rencanaQ4, 0);

      const renCum = {
        1: renQ1,
        2: renQ1 + renQ2,
        3: renQ1 + renQ2 + renQ3,
        4: renQ1 + renQ2 + renQ3 + renQ4,
      };

      const realPerQ = {
        1: reals.filter((r) => r.triwulan === 1).reduce((s, r) => s + r.nominal, 0),
        2: reals.filter((r) => r.triwulan === 2).reduce((s, r) => s + r.nominal, 0),
        3: reals.filter((r) => r.triwulan === 3).reduce((s, r) => s + r.nominal, 0),
        4: reals.filter((r) => r.triwulan === 4).reduce((s, r) => s + r.nominal, 0),
      };

      const realCum = {
        1: realPerQ[1],
        2: realPerQ[1] + realPerQ[2],
        3: realPerQ[1] + realPerQ[2] + realPerQ[3],
        4: realPerQ[1] + realPerQ[2] + realPerQ[3] + realPerQ[4],
      };

      const cutoffReal = realCum[selectedQuarterCutoff];
      const cutoffPlan = renCum[selectedQuarterCutoff];
      const sisaPagu = Math.max(0, pagu - realCum[4]);
      const serapanPaguPct = pagu > 0 ? Math.round((cutoffReal / pagu) * 1000) / 10 : 0;
      const deviasiTargetPct = cutoffPlan > 0 ? Math.round((cutoffReal / cutoffPlan) * 1000) / 10 : 0;

      return {
        unit,
        pagu,
        renCum,
        realPerQ,
        realCum,
        cutoffReal,
        cutoffPlan,
        sisaPagu,
        serapanPaguPct,
        deviasiTargetPct,
      };
    });
  }, [data.units, selectedQuarterCutoff, unitFilter, yearPlans, yearRealizations]);

  const officeSummary = useMemo(() => {
    const totalPagu = unitCumulativeMatrix.reduce((s, row) => s + row.pagu, 0);
    const renCum = {
      1: unitCumulativeMatrix.reduce((s, row) => s + row.renCum[1], 0),
      2: unitCumulativeMatrix.reduce((s, row) => s + row.renCum[2], 0),
      3: unitCumulativeMatrix.reduce((s, row) => s + row.renCum[3], 0),
      4: unitCumulativeMatrix.reduce((s, row) => s + row.renCum[4], 0),
    };
    const realCum = {
      1: unitCumulativeMatrix.reduce((s, row) => s + row.realCum[1], 0),
      2: unitCumulativeMatrix.reduce((s, row) => s + row.realCum[2], 0),
      3: unitCumulativeMatrix.reduce((s, row) => s + row.realCum[3], 0),
      4: unitCumulativeMatrix.reduce((s, row) => s + row.realCum[4], 0),
    };
    const cutoffReal = realCum[selectedQuarterCutoff];
    const cutoffPlan = renCum[selectedQuarterCutoff];
    const sisaPagu = Math.max(0, totalPagu - realCum[4]);
    const serapanPct = totalPagu > 0 ? Math.round((cutoffReal / totalPagu) * 1000) / 10 : 0;
    const capaianTargetPct = cutoffPlan > 0 ? Math.round((cutoffReal / cutoffPlan) * 1000) / 10 : 0;
    return { totalPagu, renCum, realCum, cutoffReal, cutoffPlan, sisaPagu, serapanPct, capaianTargetPct };
  }, [selectedQuarterCutoff, unitCumulativeMatrix]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearPlans.filter((p) => {
      if (unitFilter !== 'ALL' && p.unitId !== unitFilter) return false;
      if (!q) return true;
      const unitName = data.units.find((u) => u.id === p.unitId)?.nama.toLowerCase() || '';
      const jenis = resolveExpenseCategory(p.jenisBelanja, p.kodeAkun);
      const jenisLabel = EXPENSE_CATEGORY_LABELS[jenis].toLowerCase();
      return (
        p.namaProgram.toLowerCase().includes(q) ||
        p.kodeAkun.toLowerCase().includes(q) ||
        jenisLabel.includes(q) ||
        unitName.includes(q)
      );
    });
  }, [data.units, searchQuery, unitFilter, yearPlans]);

  const filteredRealizations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearRealizations.filter((r) => {
      if (unitFilter !== 'ALL' && r.unitId !== unitFilter) return false;
      if (!q) return true;
      const unitName = data.units.find((u) => u.id === r.unitId)?.nama.toLowerCase() || '';
      return (
        r.uraian.toLowerCase().includes(q) ||
        r.nomorDokumen.toLowerCase().includes(q) ||
        unitName.includes(q)
      );
    });
  }, [data.units, searchQuery, unitFilter, yearRealizations]);

  const pageSize = 10;
  const activeListLength = tab === 'RENCANA' ? filteredPlans.length : filteredRealizations.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedPlans = filteredPlans.slice((safePage - 1) * pageSize, safePage * pageSize);
  const pagedRealizations = filteredRealizations.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openCreatePlanModal = () => {
    setEditingPlan(null);
    setPYear(selectedYear);
    setPUnitId(unitFilter !== 'ALL' ? unitFilter : activeUnits[0]?.id || 'unit-umum');
    setPJenisBelanja('52');
    setPKodeAkun('');
    setPNamaProgram('');
    setPPaguTotal(0);
    setPQ1(0);
    setPQ2(0);
    setPQ3(0);
    setPQ4(0);
    setPCatatan('');
    setPlanError('');
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan: BudgetPlan) => {
    setEditingPlan(plan);
    setPYear(plan.tahunAnggaran);
    setPUnitId(plan.unitId);
    setPJenisBelanja(resolveExpenseCategory(plan.jenisBelanja, plan.kodeAkun));
    setPKodeAkun(plan.kodeAkun);
    setPNamaProgram(plan.namaProgram);
    setPPaguTotal(plan.paguTotal);
    setPQ1(plan.rencanaQ1);
    setPQ2(plan.rencanaQ2);
    setPQ3(plan.rencanaQ3);
    setPQ4(plan.rencanaQ4);
    setPCatatan(plan.catatan);
    setPlanError('');
    setPlanModalOpen(true);
  };

  const handleSubmitPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanError('');
    if (!pNamaProgram.trim() || pPaguTotal <= 0) {
      setPlanError('Nama program/kegiatan dan Pagu Setahun (> 0) wajib diisi.');
      return;
    }
    setPlanBusy(true);
    try {
      const res = await saveBudgetPlan({
        id: editingPlan?.id,
        tahunAnggaran: Number(pYear) || selectedYear,
        unitId: pUnitId,
        jenisBelanja: pJenisBelanja,
        kodeAkun: pKodeAkun.trim() || '-',
        namaProgram: pNamaProgram.trim(),
        paguTotal: Number(pPaguTotal) || 0,
        rencanaQ1: Number(pQ1) || 0,
        rencanaQ2: Number(pQ2) || 0,
        rencanaQ3: Number(pQ3) || 0,
        rencanaQ4: Number(pQ4) || 0,
        catatan: pCatatan.trim(),
      });
      if (!res.ok) {
        setPlanError(res.error || 'Gagal menyimpan rencana anggaran.');
        return;
      }
      setPlanModalOpen(false);
    } finally {
      setPlanBusy(false);
    }
  };

  const openCreateRealModal = () => {
    setEditingReal(null);
    const defaultUnit = unitFilter !== 'ALL' ? unitFilter : activeUnits[0]?.id || 'unit-umum';
    const matchingPlan = yearPlans.find((p) => p.unitId === defaultUnit);
    setRYear(selectedYear);
    setRUnitId(defaultUnit);
    setRPlanId(matchingPlan?.id || '');
    setRTriwulan(selectedQuarterCutoff);
    setRTanggal(todayWib());
    setRNomorDokumen('');
    setRNominal(0);
    setRUraian('');
    setRealError('');
    setRealModalOpen(true);
  };

  const openEditRealModal = (real: BudgetRealization) => {
    setEditingReal(real);
    setRYear(real.tahunAnggaran);
    setRUnitId(real.unitId);
    setRPlanId(real.planId || '');
    setRTriwulan(real.triwulan);
    setRTanggal(real.tanggal);
    setRNomorDokumen(real.nomorDokumen);
    setRNominal(real.nominal);
    setRUraian(real.uraian);
    setRealError('');
    setRealModalOpen(true);
  };

  const handleSubmitReal = async (e: React.FormEvent) => {
    e.preventDefault();
    setRealError('');
    if (!rUraian.trim() || rNominal <= 0) {
      setRealError('Uraian belanja dan nominal realisasi (> 0) wajib diisi.');
      return;
    }
    setRealBusy(true);
    try {
      const res = await saveBudgetRealization({
        id: editingReal?.id,
        tahunAnggaran: Number(rYear) || selectedYear,
        unitId: rUnitId,
        planId: rPlanId || undefined,
        triwulan: rTriwulan,
        tanggal: rTanggal || todayWib(),
        nomorDokumen: rNomorDokumen.trim() || '-',
        nominal: Number(rNominal) || 0,
        uraian: rUraian.trim(),
      });
      if (!res.ok) {
        setRealError(res.error || 'Gagal menyimpan realisasi belanja.');
        return;
      }
      setRealModalOpen(false);
    } finally {
      setRealBusy(false);
    }
  };

  const planQuarterSum = (Number(pQ1) || 0) + (Number(pQ2) || 0) + (Number(pQ3) || 0) + (Number(pQ4) || 0);

  const selectedLinkedPlan = useMemo(
    () => (rPlanId ? data.budgetPlans.find((p) => p.id === rPlanId) || null : null),
    [data.budgetPlans, rPlanId]
  );

  const selectedLinkedPlanJenis = selectedLinkedPlan
    ? resolveExpenseCategory(selectedLinkedPlan.jenisBelanja, selectedLinkedPlan.kodeAkun)
    : null;

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Pengelolaan Keuangan Triwulanan (Akumulatif)
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Rencana penarikan dana dan realisasi belanja per Bagian/Bidang secara akumulatif s.d. Triwulan {selectedQuarterCutoff} TA {selectedYear}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Tahun Anggaran"
            className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs font-semibold text-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                TA {yr}
              </option>
            ))}
          </select>

          <select
            value={selectedQuarterCutoff}
            onChange={(e) => setSelectedQuarterCutoff(Number(e.target.value) as QuarterNumber)}
            aria-label="Batas Triwulan Akumulatif"
            className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-semibold text-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value={1}>Akumulatif s.d. TW I</option>
            <option value={2}>Akumulatif s.d. TW II</option>
            <option value={3}>Akumulatif s.d. TW III</option>
            <option value={4}>Akumulatif s.d. TW IV</option>
          </select>

          <select
            value={unitFilter}
            onChange={(e) => {
              setUnitFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter Bagian/Bidang"
            className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="ALL">Semua Bagian / Bidang</option>
            {data.units
              .filter((u) => u.isActive)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.kode} · {u.nama}
                </option>
              ))}
          </select>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={openCreatePlanModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#092653] bg-white px-3.5 text-xs font-semibold text-[#092653] transition-colors hover:bg-[#F3F5F9] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              >
                <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Rekam Rencana/Pagu</span>
              </button>
              <button
                type="button"
                onClick={openCreateRealModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#183D6B]"
              >
                <Receipt className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Catat Realisasi</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 Kartu KPI Keuangan (Zero Pill, Tabular Nums) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Total Pagu TA {selectedYear}</p>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-white">
                {formatCompactRupiah(officeSummary.totalPagu)}
              </p>
              <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {formatRupiah(officeSummary.totalPagu)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Rencana Akumulatif s.d. TW {selectedQuarterCutoff}
              </p>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-white">
                {formatCompactRupiah(officeSummary.cutoffPlan)}
              </p>
              <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {formatRupiah(officeSummary.cutoffPlan)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
              <CalendarRange className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Realisasi Akumulatif s.d. TW {selectedQuarterCutoff}
              </p>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatCompactRupiah(officeSummary.cutoffReal)}
              </p>
              <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {officeSummary.serapanPct}% pagu · {officeSummary.capaianTargetPct}% target TW {selectedQuarterCutoff}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Sisa Pagu TA {selectedYear}</p>
              <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#092653] dark:text-white">
                {formatCompactRupiah(officeSummary.sisaPagu)}
              </p>
              <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {formatRupiah(officeSummary.sisaPagu)}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
              <Building2 className="h-5 w-5" />
            </div>
          </div>
        </div>
      </section>

      {/* Tab Switcher + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('REKAP')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'REKAP' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Matriks Akumulatif Triwulanan
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('RENCANA');
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'RENCANA' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Rencana &amp; Pagu ({filteredPlans.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('REALISASI');
              setPage(1);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'REALISASI' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Rincian Realisasi ({filteredRealizations.length})
          </button>
        </div>

        {tab !== 'REKAP' && (
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari program, akun, SP2D, atau unit..."
              className="h-9 w-full rounded-xl border border-[#E5EAF1] bg-[#F3F5F9] pl-9 pr-3 text-xs outline-none focus:border-[#092653] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        )}
      </div>

      {/* TAB 1: MATRIKS AKUMULATIF TRIWULANAN PER BAGIAN/BIDANG */}
      {tab === 'REKAP' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Matriks Akumulatif Rencana vs Realisasi Belanja per Bagian/Bidang (TA {selectedYear})
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Setiap kolom Triwulan menampilkan nilai akumulatif dari awal tahun anggaran (baris atas: Realisasi Akumulatif · baris bawah: Target Rencana Akumulatif)
              </p>
            </div>
          </div>

          {unitCumulativeMatrix.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Belum ada unit kerja aktif atau data anggaran pada Tahun Anggaran {selectedYear}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Bagian / Bidang</th>
                    <th className="py-2.5 px-2 text-right font-medium">Pagu Setahun</th>
                    <th className="py-2.5 px-2 text-right font-medium">s.d. TW I</th>
                    <th className="py-2.5 px-2 text-right font-medium">s.d. TW II</th>
                    <th className="py-2.5 px-2 text-right font-medium">s.d. TW III</th>
                    <th className="py-2.5 px-2 text-right font-medium">s.d. TW IV</th>
                    <th className="py-2.5 px-2 text-right font-medium">Sisa Pagu</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Serapan s.d. TW {selectedQuarterCutoff}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {unitCumulativeMatrix.map((row) => (
                    <tr key={row.unit.id} className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#092653] dark:text-white">{row.unit.nama}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {row.unit.kode} · {row.unit.namaPimpinan}
                        </p>
                      </td>
                      <td className="py-3 px-2 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatRupiah(row.pagu)}
                      </td>
                      {([1, 2, 3, 4] as QuarterNumber[]).map((q) => {
                        const isCutoff = q === selectedQuarterCutoff;
                        return (
                          <td
                            key={q}
                            className={`py-3 px-2 text-right font-mono tabular-nums ${
                              isCutoff ? 'bg-[#092653]/[0.03] dark:bg-slate-800/60' : ''
                            }`}
                          >
                            <p className="font-semibold text-[#092653] dark:text-white">
                              {formatRupiah(row.realCum[q])}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              Renc: {formatRupiah(row.renCum[q])}
                            </p>
                          </td>
                        );
                      })}
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {formatRupiah(row.sisaPagu)}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <div className="inline-flex flex-col items-end">
                          <span className="font-mono font-bold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                            {row.serapanPaguPct}%
                          </span>
                          <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className="h-full bg-[#092653] dark:bg-[#D9AA43]"
                              style={{ width: `${Math.min(100, row.serapanPaguPct)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#092653]/20 bg-[#F8FAFC] font-semibold dark:border-slate-700 dark:bg-slate-800/80">
                    <td className="py-3 pr-3 text-[#092653] dark:text-white">Total Keseluruhan Kanwil</td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#092653] dark:text-white">
                      {formatRupiah(officeSummary.totalPagu)}
                    </td>
                    {([1, 2, 3, 4] as QuarterNumber[]).map((q) => (
                      <td key={q} className="py-3 px-2 text-right font-mono tabular-nums">
                        <p className="text-[#092653] dark:text-white">{formatRupiah(officeSummary.realCum[q])}</p>
                        <p className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                          Renc: {formatRupiah(officeSummary.renCum[q])}
                        </p>
                      </td>
                    ))}
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-[#092653] dark:text-white">
                      {formatRupiah(officeSummary.sisaPagu)}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {officeSummary.serapanPct}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DAFTAR RENCANA & PAGU */}
      {tab === 'RENCANA' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Daftar Pagu &amp; Rencana Penarikan Triwulanan (TA {selectedYear})
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Menampilkan {filteredPlans.length} item rencana anggaran
              </p>
            </div>
            <TablePagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
          </div>

          {pagedPlans.length === 0 ? (
            <div className="py-12 text-center">
              <FileSpreadsheet className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Belum ada rencana pagu anggaran untuk filter Tahun/Unit ini.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={openCreatePlanModal}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                  <span>Rekam Rencana/Pagu Pertama</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="py-2 pr-3 font-medium">Unit &amp; Program</th>
                    <th className="py-2 px-2 text-right font-medium">Pagu Total</th>
                    <th className="py-2 px-2 text-right font-medium">Rencana TW I</th>
                    <th className="py-2 px-2 text-right font-medium">Rencana TW II</th>
                    <th className="py-2 px-2 text-right font-medium">Rencana TW III</th>
                    <th className="py-2 px-2 text-right font-medium">Rencana TW IV</th>
                    {canEdit && <th className="py-2 pl-2 text-right font-medium">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {pagedPlans.map((plan) => {
                    const unit = data.units.find((u) => u.id === plan.unitId);
                    const jenisCode = resolveExpenseCategory(plan.jenisBelanja, plan.kodeAkun);
                    return (
                      <tr key={plan.id}>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[#092653] dark:text-white">{plan.namaProgram}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {unit?.nama || plan.unitId} · {EXPENSE_CATEGORY_LABELS[jenisCode]} · Akun{' '}
                            <span className="font-mono">{plan.kodeAkun || '-'}</span>
                          </p>
                          {plan.catatan && (
                            <p className="mt-0.5 text-[11px] text-slate-400">{plan.catatan}</p>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-semibold tabular-nums text-[#092653] dark:text-white">
                          {formatRupiah(plan.paguTotal)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums">{formatRupiah(plan.rencanaQ1)}</td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums">{formatRupiah(plan.rencanaQ2)}</td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums">{formatRupiah(plan.rencanaQ3)}</td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums">{formatRupiah(plan.rencanaQ4)}</td>
                        {canEdit && (
                          <td className="py-3 pl-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditPlanModal(plan)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 text-[11px] font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3 w-3 text-[#D9AA43]" />
                                <span>Ubah</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteBudgetPlan(plan.id)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 px-2.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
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

      {/* TAB 3: RINCIAN TRANSAKSI REALISASI BELANJA */}
      {tab === 'REALISASI' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Daftar Realisasi Belanja (TA {selectedYear})
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Menampilkan {filteredRealizations.length} dokumen realisasi SP2D / SPM
              </p>
            </div>
            <TablePagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
          </div>

          {pagedRealizations.length === 0 ? (
            <div className="py-12 text-center">
              <Receipt className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Belum ada transaksi realisasi belanja untuk filter Tahun/Unit ini.
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={openCreateRealModal}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#D9AA43]" />
                  <span>Catat Realisasi Pertama</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="py-2 pr-3 font-medium">Tanggal &amp; TW</th>
                    <th className="py-2 pr-3 font-medium">Bagian / Bidang</th>
                    <th className="py-2 pr-3 font-medium">Nomor SP2D &amp; Uraian</th>
                    <th className="py-2 px-2 text-right font-medium">Nominal Realisasi</th>
                    {canEdit && <th className="py-2 pl-2 text-right font-medium">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {pagedRealizations.map((real) => {
                    const unit = data.units.find((u) => u.id === real.unitId);
                    const linkedPlan = data.budgetPlans.find((p) => p.id === real.planId);
                    return (
                      <tr key={real.id}>
                        <td className="py-3 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          <p className="font-semibold text-[#092653] dark:text-[#D9AA43]">TW {real.triwulan}</p>
                          <p>{real.tanggal ? formatTanggalId(real.tanggal) : '-'}</p>
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{unit?.nama || real.unitId}</p>
                          {linkedPlan && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {linkedPlan.namaProgram} ·{' '}
                              {EXPENSE_CATEGORY_LABELS[resolveExpenseCategory(linkedPlan.jenisBelanja, linkedPlan.kodeAkun)]}{' '}
                              · Akun <span className="font-mono">{linkedPlan.kodeAkun || '-'}</span>
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{real.uraian}</p>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {real.nomorDokumen || '-'} · Dicatat oleh {real.dicatatOleh || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(real.nominal)}
                        </td>
                        {canEdit && (
                          <td className="py-3 pl-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditRealModal(real)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 text-[11px] font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3 w-3 text-[#D9AA43]" />
                                <span>Ubah</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteBudgetRealization(real.id)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 px-2.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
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

      {/* Modal Rekam / Ubah Rencana Anggaran */}
      <ModalShell
        isOpen={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title={editingPlan ? 'Ubah Rencana & Pagu Anggaran' : 'Rekam Rencana & Pagu Anggaran'}
        subtitle="Rencana penarikan dana per triwulan per Bagian/Bidang"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSubmitPlan} className="space-y-4 text-xs">
          {planError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {planError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium">Tahun Anggaran *</label>
              <input
                type="number"
                min={2020}
                max={2099}
                required
                value={pYear}
                onChange={(e) => setPYear(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium">Bagian / Bidang *</label>
              <select
                value={pUnitId}
                onChange={(e) => setPUnitId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                {data.units
                  .filter((u) => u.isActive)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.kode} · {u.nama}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium">Jenis Belanja *</label>
              <select
                value={pJenisBelanja}
                onChange={(e) => setPJenisBelanja(e.target.value as ExpenseCategoryCode)}
                required
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="51">{EXPENSE_CATEGORY_LABELS['51']}</option>
                <option value="52">{EXPENSE_CATEGORY_LABELS['52']}</option>
                <option value="53">{EXPENSE_CATEGORY_LABELS['53']}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Kode Akun / Output</label>
              <input
                type="text"
                value={pKodeAkun}
                onChange={(e) => setPKodeAkun(e.target.value)}
                placeholder={
                  pJenisBelanja === '51'
                    ? '511111 / 512211'
                    : pJenisBelanja === '53'
                    ? '532111 / 533111'
                    : '521111 / 524111'
                }
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium">Nama Program / Komponen Belanja *</label>
            <input
              type="text"
              required
              value={pNamaProgram}
              onChange={(e) => setPNamaProgram(e.target.value)}
              placeholder="Contoh: Operasional Perkantoran & Pemeliharaan"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium">Total Pagu Setahun (Rp) *</label>
            <input
              type="number"
              min={0}
              required
              value={pPaguTotal}
              onChange={(e) => setPPaguTotal(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-medium">Rencana TW I</label>
              <input
                type="number"
                min={0}
                value={pQ1}
                onChange={(e) => setPQ1(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Rencana TW II</label>
              <input
                type="number"
                min={0}
                value={pQ2}
                onChange={(e) => setPQ2(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Rencana TW III</label>
              <input
                type="number"
                min={0}
                value={pQ3}
                onChange={(e) => setPQ3(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Rencana TW IV</label>
              <input
                type="number"
                min={0}
                value={pQ4}
                onChange={(e) => setPQ4(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            Total Rencana TW I–IV: {formatRupiah(planQuarterSum)} · Selisih terhadap Pagu: {formatRupiah(pPaguTotal - planQuarterSum)}
          </p>

          <div>
            <label className="mb-1 block font-medium">Catatan</label>
            <input
              type="text"
              value={pCatatan}
              onChange={(e) => setPCatatan(e.target.value)}
              placeholder="Keterangan tambahan rencana belanja..."
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={planBusy}
              className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {planBusy ? 'Menyimpan...' : editingPlan ? 'Simpan Perubahan' : 'Simpan Rencana'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal Catat / Ubah Realisasi Belanja */}
      <ModalShell
        isOpen={realModalOpen}
        onClose={() => setRealModalOpen(false)}
        title={editingReal ? 'Ubah Catatan Realisasi Belanja' : 'Catat Realisasi Belanja'}
        subtitle="Pencatatan realisasi SPM/SP2D per Bagian/Bidang & Triwulan"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmitReal} className="space-y-4 text-xs">
          {realError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {realError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium">Bagian / Bidang *</label>
              <select
                value={rUnitId}
                onChange={(e) => {
                  const uid = e.target.value;
                  setRUnitId(uid);
                  const firstPlan = data.budgetPlans.find((p) => p.unitId === uid && p.tahunAnggaran === rYear);
                  setRPlanId(firstPlan?.id || '');
                }}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                {data.units
                  .filter((u) => u.isActive)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.kode} · {u.nama}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Triwulan *</label>
              <select
                value={rTriwulan}
                onChange={(e) => setRTriwulan(Number(e.target.value) as QuarterNumber)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                {([1, 2, 3, 4] as QuarterNumber[]).map((q) => (
                  <option key={q} value={q}>
                    {QUARTER_LABELS[q]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium">Tautkan ke Program / Pagu (Opsional)</label>
            <select
              value={rPlanId}
              onChange={(e) => setRPlanId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">-- Umum Bagian/Bidang --</option>
              {data.budgetPlans
                .filter((p) => p.unitId === rUnitId && p.tahunAnggaran === rYear)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.kodeAkun} · {p.namaProgram}
                  </option>
                ))}
            </select>

            {selectedLinkedPlan && selectedLinkedPlanJenis && (
              <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3 sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-800/60">
                <div>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                    Jenis Belanja (Otomatis)
                  </p>
                  <p className="mt-0.5 font-semibold text-[#092653] dark:text-[#D9AA43]">
                    {EXPENSE_CATEGORY_LABELS[selectedLinkedPlanJenis]}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                    Kode Akun (Otomatis)
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                    {selectedLinkedPlan.kodeAkun || '-'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-medium">Tanggal SP2D *</label>
              <input
                type="date"
                required
                value={rTanggal}
                onChange={(e) => setRTanggal(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium">Nomor Dokumen / SP2D</label>
              <input
                type="text"
                value={rNomorDokumen}
                onChange={(e) => setRNomorDokumen(e.target.value)}
                placeholder="SP2D-00142/08/2026"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium">Nominal Realisasi (Rp) *</label>
            <input
              type="number"
              min={1}
              required
              value={rNominal}
              onChange={(e) => setRNominal(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium">Uraian Realisasi Belanja *</label>
            <textarea
              rows={2}
              required
              value={rUraian}
              onChange={(e) => setRUraian(e.target.value)}
              placeholder="Contoh: Belanja operasional dan perjalanan dinas supervisi KPPN..."
              className="w-full rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setRealModalOpen(false)}
              className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={realBusy}
              className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
            >
              {realBusy ? 'Menyimpan...' : editingReal ? 'Simpan Perubahan' : 'Catat Realisasi'}
            </button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};
