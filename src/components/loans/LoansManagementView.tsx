import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ClipboardList,
  Fuel,
  Gauge,
  Laptop,
  MessageCircle,
  Plus,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { detectLoanConflicts } from '../../services/conflictEngine';
import {
  buildAdminNewLoanWaLink,
  buildApplicantDecisionWaLink,
  buildDriverAssignmentWaLink,
} from '../../services/whatsapp';
import { FUEL_TYPE_LABELS, FuelType, Loan, LoanStatus, MaintenanceType } from '../../types/nayaka';
import { formatTanggalId, nowWibTime, todayWib } from '../../utils/dateWib';
import { buildAllFleetReports } from '../../utils/fleetAnalytics';
import { getImageCandidateUrls } from '../../utils/imageUtils';
import {
  canAccessFleetOperationalTabs,
  canApproveEquipmentLoan,
  canApproveLoan,
  canApproveVehicleLoan,
  canCancelOwnLoan,
  canManageDrivers,
  canManageEquipment,
  canManageVehicles,
  canRecordFuel,
  canSubmitLoan,
} from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { LoanStatusLabel } from '../common/StatusBadge';
import { paginateItems, TablePagination } from '../common/TablePagination';
import { FleetComplianceAndFuelPanel } from '../fleet/FleetComplianceAndFuelPanel';
import { LoanRequestModal } from './LoanRequestModal';

export const LoansManagementView: React.FC = () => {
  const {
    currentUser,
    data,
    globalSearch,
    approveOrRejectLoan,
    cancelLoan,
    recordDriverStartTrip,
    recordDriverCompleteTrip,
    recordEquipmentHandover,
    saveMaintenance,
    saveFuelLog,
    deleteFuelLog,
    pushToast,
    setActiveMenu,
  } = useNayaka();

  const [subTab, setSubTab] = useState<'PERMOHONAN' | 'KETERSEDIAAN' | 'OPERASIONAL' | 'BBM' | 'SERVIS_ANALITIK'>('PERMOHONAN');
  const [statusFilter, setStatusFilter] = useState<'SEMUA' | LoanStatus>('SEMUA');
  const [requestOpen, setRequestOpen] = useState(false);

  // Approval Modal state
  const [approvingLoan, setApprovingLoan] = useState<Loan | null>(null);
  const [apVehicleId, setApVehicleId] = useState('');
  const [apDriverId, setApDriverId] = useState('');
  const [apEqIds, setApEqIds] = useState<string[]>([]);
  const [apNote, setApNote] = useState('');
  const [apError, setApError] = useState('');

  // Availability checker state
  const [checkDate, setCheckDate] = useState(todayWib());
  const [checkStart, setCheckStart] = useState('08:30');
  const [checkEnd, setCheckEnd] = useState('16:00');

  // Driver trip forms
  const [activeTripLoan, setActiveTripLoan] = useState<Loan | null>(null);
  const [tripMode, setTripMode] = useState<'START' | 'COMPLETE'>('START');
  const [odoVal, setOdoVal] = useState<number>(25000);
  const [kondisiVal, setKondisiVal] = useState('Baik, bersih, BBM penuh');
  const [kendalaVal, setKendalaVal] = useState('');
  const [fotoBukti, setFotoBukti] = useState<File | null>(null);

  // Maintenance form
  const [mntOpen, setMntOpen] = useState(false);
  const [mntTipe, setMntTipe] = useState<'KENDARAAN' | 'PERALATAN'>('KENDARAAN');
  const [mntAsetId, setMntAsetId] = useState(data.vehicles[0]?.id ?? '');
  const [mntJenis, setMntJenis] = useState<MaintenanceType>('SERVIS_BERKALA');
  const [mntOdo, setMntOdo] = useState<number>(0);
  const [mntStatus, setMntStatus] = useState<'PROSES' | 'SELESAI'>('SELESAI');
  const [mntNewStnkDate, setMntNewStnkDate] = useState('');
  const [mntDesc, setMntDesc] = useState('');
  const [mntBiaya, setMntBiaya] = useState(0);

  // Fuel (Pengisian BBM) form & filter state
  const [fuelVehicleId, setFuelVehicleId] = useState(data.vehicles[0]?.id ?? '');
  const [fuelDate, setFuelDate] = useState(todayWib());
  const [fuelTime, setFuelTime] = useState(() => nowWibTime().slice(0, 5));
  const [fuelOdometer, setFuelOdometer] = useState<string>('');
  const [fuelType, setFuelType] = useState<FuelType>('PERTAMAX');
  const [fuelLiter, setFuelLiter] = useState<string>('');
  const [fuelCost, setFuelCost] = useState<string>('');
  const [fuelSpbu, setFuelSpbu] = useState('');
  const [fuelDriverId, setFuelDriverId] = useState('');
  const [fuelNote, setFuelNote] = useState('');
  const [fuelFile, setFuelFile] = useState<File | null>(null);
  const [fuelError, setFuelError] = useState('');
  const [fuelSubmitting, setFuelSubmitting] = useState(false);
  const [fuelVehicleFilter, setFuelVehicleFilter] = useState<string>('SEMUA');
  const [previewFuelPhoto, setPreviewFuelPhoto] = useState<string | null>(null);
  const [fuelPhotoAttempt, setFuelPhotoAttempt] = useState(0);
  const [fuelPhotoFailed, setFuelPhotoFailed] = useState(false);
  const [loansPage, setLoansPage] = useState(1);
  const [fuelPage, setFuelPage] = useState(1);

  useEffect(() => {
    setFuelPhotoAttempt(0);
    setFuelPhotoFailed(false);
  }, [previewFuelPhoto]);

  const fuelPhotoCandidates = useMemo(
    () => (previewFuelPhoto ? getImageCandidateUrls(previewFuelPhoto) : []),
    [previewFuelPhoto]
  );
  const activeFuelPhotoSrc = fuelPhotoCandidates[fuelPhotoAttempt];

  const openApproval = (loan: Loan) => {
    setApprovingLoan(loan);
    setApVehicleId(loan.vehicleId || '');
    setApDriverId(loan.driverId || loan.usulanDriverId || '');
    setApEqIds(loan.equipmentIds || []);
    setApNote(loan.catatanApproval || '');
    setApError('');
  };

  const handleDecision = async (decision: 'DISETUJUI' | 'DITOLAK') => {
    if (!approvingLoan) return;
    setApError('');
    const res = await approveOrRejectLoan(approvingLoan.id, decision, {
      vehicleId: apVehicleId || undefined,
      driverId: apDriverId || undefined,
      equipmentIds: apEqIds,
      catatanApproval: apNote || (decision === 'DISETUJUI' ? 'Disetujui pengelola aset.' : 'Belum dapat disetujui.'),
    });
    if (!res.ok) {
      setApError(res.error || 'Terjadi benturan jadwal aset/driver.');
      return;
    }
    setApprovingLoan(null);
  };

  // Filter loans (Driver hanya lihat penugasannya; Pegawai lihat semua atau miliknya)
  const visibleLoans = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return data.loans
      .filter((l) => {
        if (currentUser?.role === 'PENGEMUDI') {
          const myDriver = data.drivers.find((d) => d.userId === currentUser.id);
          if (!myDriver || (l.driverId !== myDriver.id && l.usulanDriverId !== myDriver.id)) {
            return false;
          }
        }
        if (statusFilter !== 'SEMUA' && l.status !== statusFilter) return false;
        if (q) {
          const applicant = (data.users.find((u) => u.id === l.pemohonId)?.nama ?? '').toLowerCase();
          return (
            String(l.tujuanDaerah ?? '').toLowerCase().includes(q) ||
            String(l.alasanPenggunaan ?? '').toLowerCase().includes(q) ||
            applicant.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => String(b.tanggal ?? '').localeCompare(String(a.tanggal ?? '')));
  }, [currentUser, data.drivers, data.loans, data.users, globalSearch, statusFilter]);

  // KPI Operasional
  const waitingCount = data.loans.filter((l) => l.status === 'MENUNGGU').length;
  const activeLoanCount = data.loans.filter((l) => ['DISETUJUI', 'BERJALAN'].includes(l.status)).length;
  const readyVehicles = data.vehicles.filter((v) => v.kondisi === 'BAIK' && v.statusOperasional === 'TERSEDIA').length;
  const readyEquipment = data.equipment.filter((e) => e.kondisi === 'BAIK' && e.statusOperasional === 'TERSEDIA').length;

  const fleetComplianceSummary = useMemo(() => {
    const reports = buildAllFleetReports(
      data.vehicles,
      data.fuelLogs,
      data.maintenance,
      data.loans,
      data.handovers
    );
    const serviceAlerts = reports.filter(
      (r) => r.serviceStatus === 'TERLAMBAT' || r.serviceStatus === 'MENDEKATI'
    );
    const stnkAlerts = reports.filter(
      (r) => r.stnkStatus === 'TERLAMBAT' || r.stnkStatus === 'SEGERA'
    );
    return {
      serviceCount: serviceAlerts.length,
      stnkCount: stnkAlerts.length,
      totalAlerts: serviceAlerts.length + stnkAlerts.length,
    };
  }, [data.fuelLogs, data.handovers, data.loans, data.maintenance, data.vehicles]);

  const openMaintenanceForVehicle = (
    vehicleId: string,
    kind: 'SERVIS_BERKALA' | 'PAJAK_STNK',
    defaultOdo: number,
    currentStnk?: string
  ) => {
    setMntTipe('KENDARAAN');
    setMntAsetId(vehicleId);
    setMntJenis(kind);
    setMntOdo(defaultOdo);
    setMntStatus('SELESAI');
    if (kind === 'PAJAK_STNK') {
      const base = currentStnk && /^\d{4}-\d{2}-\d{2}$/.test(currentStnk) ? currentStnk : todayWib();
      const [y, m, d] = base.split('-').map(Number);
      const nextYear = `${y + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      setMntNewStnkDate(nextYear);
      setMntDesc('Perpanjangan Pajak & Pengesahan STNK Tahunan');
    } else {
      setMntNewStnkDate('');
      setMntDesc('Servis berkala rutin (ganti oli, filter & pengecekan menyeluruh)');
    }
    setMntBiaya(0);
    setMntOpen(true);
  };

  const isDriverRole = currentUser?.role === 'PENGEMUDI';
  const allowFleetOperationalTabs = canAccessFleetOperationalTabs(currentUser);
  const allowFuelForm = allowFleetOperationalTabs && canRecordFuel(currentUser);

  useEffect(() => {
    if (!allowFleetOperationalTabs && ['OPERASIONAL', 'BBM', 'SERVIS_ANALITIK'].includes(subTab)) {
      setSubTab('PERMOHONAN');
    }
  }, [allowFleetOperationalTabs, subTab]);

  const filteredFuelLogs = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return data.fuelLogs.filter((f) => {
      if (fuelVehicleFilter !== 'SEMUA' && f.vehicleId !== fuelVehicleFilter) return false;
      if (q) {
        const veh = data.vehicles.find((v) => v.id === f.vehicleId);
        const drv = data.drivers.find((d) => d.id === f.driverId);
        return (
          String(f.spbu ?? '').toLowerCase().includes(q) ||
          String(f.catatan ?? '').toLowerCase().includes(q) ||
          String(f.dicatatOlehNama ?? '').toLowerCase().includes(q) ||
          (veh?.nama ? veh.nama.toLowerCase().includes(q) : false) ||
          (veh?.nopol ? veh.nopol.toLowerCase().includes(q) : false) ||
          (drv?.nama ? drv.nama.toLowerCase().includes(q) : false)
        );
      }
      return true;
    });
  }, [data.drivers, data.fuelLogs, data.vehicles, fuelVehicleFilter, globalSearch]);

  const totalFuelLiter = useMemo(
    () => filteredFuelLogs.reduce((acc, item) => acc + (Number(item.liter) || 0), 0),
    [filteredFuelLogs]
  );
  const totalFuelCost = useMemo(
    () => filteredFuelLogs.reduce((acc, item) => acc + (Number(item.nominalBiaya) || 0), 0),
    [filteredFuelLogs]
  );

  useEffect(() => {
    setLoansPage(1);
  }, [globalSearch, statusFilter]);

  useEffect(() => {
    setFuelPage(1);
  }, [fuelVehicleFilter, globalSearch]);

  const {
    pagedItems: pagedLoans,
    safePage: safeLoansPage,
    totalPages: totalLoansPages,
  } = useMemo(() => paginateItems(visibleLoans, loansPage), [loansPage, visibleLoans]);

  const {
    pagedItems: pagedFuelLogs,
    safePage: safeFuelPage,
    totalPages: totalFuelPages,
  } = useMemo(() => paginateItems(filteredFuelLogs, fuelPage), [filteredFuelLogs, fuelPage]);

  const handleSubmitFuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowFuelForm) return;
    setFuelError('');
    setFuelSubmitting(true);
    try {
      const hasSelectedVehicle = data.vehicles.some((v) => v.id === fuelVehicleId);
      const targetVehicleId = hasSelectedVehicle ? fuelVehicleId : data.vehicles[0]?.id || '';
      const res = await saveFuelLog({
        vehicleId: targetVehicleId,
        tanggal: fuelDate,
        jam: fuelTime,
        odometerKm: Number(fuelOdometer),
        jenisBbm: fuelType,
        liter: Number(fuelLiter),
        nominalBiaya: Number(fuelCost),
        spbu: fuelSpbu,
        driverId: fuelDriverId || undefined,
        catatan: fuelNote,
        fotoFile: fuelFile,
      });
      if (!res.ok) {
        setFuelError(res.error || 'Gagal menyimpan catatan pengisian BBM.');
        return;
      }
      setFuelOdometer('');
      setFuelLiter('');
      setFuelCost('');
      setFuelSpbu('');
      setFuelNote('');
      setFuelFile(null);
      setFuelDate(todayWib());
      setFuelTime(nowWibTime().slice(0, 5));
    } finally {
      setFuelSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & CTA */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Peminjaman Mobil Dinas & Peralatan Elektronik
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Pengendalian kendaraan, laptop, kamera, proyektor, driver, serah terima, BBM & WhatsApp Gateway
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(canManageVehicles(currentUser) || canManageEquipment(currentUser)) && (
            <button
              type="button"
              onClick={() => setActiveMenu('inventaris-baru')}
              className="h-10 whitespace-nowrap rounded-xl border border-[#092653] px-3.5 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200"
            >
              + Tambah Inventaris
            </button>
          )}
          {canManageDrivers(currentUser) && (
            <button
              type="button"
              onClick={() => setActiveMenu('kelola-driver')}
              className="h-10 whitespace-nowrap rounded-xl border border-[#092653] px-3.5 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200"
            >
              Kelola Driver
            </button>
          )}
          {allowFuelForm && (
            <button
              type="button"
              onClick={() => setSubTab('BBM')}
              className="inline-flex h-10 whitespace-nowrap items-center gap-1.5 rounded-xl border border-[#092653] px-3.5 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Fuel className="h-4 w-4 text-[#D9AA43]" />
              <span>Pengisian BBM</span>
            </button>
          )}
          {canSubmitLoan(currentUser) && (
            <button
              type="button"
              onClick={() => setRequestOpen(true)}
              className="inline-flex h-10 whitespace-nowrap items-center gap-2 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
            >
              <Plus className="h-4 w-4 text-[#D9AA43]" />
              <span>Ajukan Peminjaman</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Operasional */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Menunggu Persetujuan', value: waitingCount, icon: ClipboardList },
          { label: 'Disetujui / Berjalan', value: activeLoanCount, icon: ShieldCheck },
          { label: 'Kendaraan Siap Pakai', value: `${readyVehicles}/${data.vehicles.length}`, icon: Car },
          { label: 'Peralatan Siap Pakai', value: `${readyEquipment}/${data.equipment.length}`, icon: Laptop },
        ].map((k) => (
          <div
            key={k.label}
            className="flex items-center justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">{k.label}</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
                {k.value}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]">
              <k.icon className="h-5 w-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Peringatan Otomatis Servis Berkala & STNK */}
      {allowFleetOperationalTabs && fleetComplianceSummary.totalAlerts > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <p>
              <strong>Peringatan Kepatuhan Armada:</strong>{' '}
              {fleetComplianceSummary.serviceCount} kendaraan mendekati/melewati batas km servis berkala dan{' '}
              {fleetComplianceSummary.stnkCount} kendaraan mendekati/melewati jatuh tempo pajak STNK.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('SERVIS_ANALITIK')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-[#092653] px-3 text-[11px] font-semibold text-white hover:bg-[#183D6B]"
          >
            <Gauge className="h-3.5 w-3.5 text-[#D9AA43]" />
            <span>Lihat Detail &amp; Grafik BBM</span>
          </button>
        </div>
      )}

      {/* Sub-Tab Terpadu */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E5EAF1] bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'PERMOHONAN', label: '1. Daftar Permohonan & Persetujuan' },
          { id: 'KETERSEDIAAN', label: '2. Cek Ketersediaan Real-Time' },
          ...(allowFleetOperationalTabs
            ? [
                { id: 'OPERASIONAL', label: '3. Tugas Driver, Serah Terima & Pemeliharaan' },
                { id: 'BBM', label: '4. Pengisian BBM' },
                {
                  id: 'SERVIS_ANALITIK',
                  label:
                    fleetComplianceSummary.totalAlerts > 0
                      ? `5. Servis, STNK & Efisiensi BBM (${fleetComplianceSummary.totalAlerts})`
                      : '5. Servis, STNK & Efisiensi BBM',
                },
              ]
            : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
              subTab === t.id
                ? 'bg-[#092653] text-white'
                : 'text-slate-600 hover:bg-[#F3F5F9] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: DAFTAR PERMOHONAN */}
      {subTab === 'PERMOHONAN' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
              {(['SEMUA', 'MENUNGGU', 'DISETUJUI', 'BERJALAN', 'SELESAI', 'DITOLAK'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    statusFilter === st
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st === 'SEMUA' ? 'Semua' : st}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Admin TURT WhatsApp: <strong>{data.settings.waAdminName}</strong> ·{' '}
                <span className="font-mono tabular-nums">{visibleLoans.length}</span> data
              </p>
              <TablePagination
                page={safeLoansPage}
                totalPages={totalLoansPages}
                onPageChange={setLoansPage}
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Tanggal & Jam</th>
                  <th className="py-2.5 pr-4 font-medium">Pemohon / Unit</th>
                  <th className="py-2.5 pr-4 font-medium">Aset & Pengemudi</th>
                  <th className="py-2.5 pr-4 font-medium">Tujuan & Keperluan</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium">Aksi & WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {pagedLoans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Belum ada data permohonan peminjaman pada filter ini.
                    </td>
                  </tr>
                ) : (
                  pagedLoans.map((l) => {
                  const applicant = data.users.find((u) => u.id === l.pemohonId);
                  const unit = data.units.find((u) => u.id === l.unitId);
                  const veh = data.vehicles.find((v) => v.id === l.vehicleId);
                  const safeEqIds = Array.isArray(l.equipmentIds) ? l.equipmentIds : [];
                  const eqs = safeEqIds
                    .map((id) => data.equipment.find((e) => e.id === id))
                    .filter((x): x is NonNullable<typeof x> => !!x);
                  const drv = data.drivers.find((d) => d.id === (l.driverId || l.usulanDriverId));

                  const waAdmin = buildAdminNewLoanWaLink(
                    data.settings,
                    l,
                    applicant?.nama ?? 'Pegawai',
                    unit?.nama ?? '-',
                    [veh?.nama, ...eqs.map((e) => e.nama)].filter(Boolean).join(', ')
                  );
                  const waPemohon = buildApplicantDecisionWaLink(applicant, l, veh, eqs, drv);
                  const waDriver = buildDriverAssignmentWaLink(drv, l, veh, applicant?.nama ?? 'Pegawai');

                  return (
                    <tr key={l.id} className="odd:bg-white even:bg-[#F8FAFC] dark:odd:bg-slate-900 dark:even:bg-slate-900/60">
                      <td className="py-3 pr-4 align-top">
                        <p className="font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                          {formatTanggalId(l.tanggal)}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500">
                          {l.waktuMulai}–{l.waktuSelesai} WIB
                        </p>
                      </td>
                      <td className="py-3 pr-4 align-top">
                        <p className="font-semibold text-slate-900 dark:text-white">{applicant?.nama ?? '-'}</p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">{unit?.nama ?? '-'}</p>
                      </td>
                      <td className="py-3 pr-4 align-top space-y-0.5">
                        {veh && (
                          <p className="font-medium text-[#092653] dark:text-white">
                            {veh.nama} ({veh.nopol})
                          </p>
                        )}
                        {eqs.length > 0 && (
                          <p className="text-slate-700 dark:text-slate-300">
                            Alat: {eqs.map((e) => e.nama).join(', ')}
                          </p>
                        )}
                        {drv && (
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                            Driver: {drv.nama} {l.driverId ? '(Terkonfirmasi)' : '(Usulan)'}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4 align-top max-w-[230px]">
                        <p className="font-medium text-slate-900 dark:text-white">{l.tujuanDaerah}</p>
                        <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
                          {l.alasanPenggunaan}
                        </p>
                      </td>
                      <td className="py-3 pr-4 align-top">
                        <LoanStatusLabel status={l.status} />
                      </td>
                      <td className="py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {l.status === 'MENUNGGU' && canApproveLoan(currentUser, l) && (
                            <button
                              type="button"
                              onClick={() => openApproval(l)}
                              className="h-8 rounded-lg bg-[#092653] px-2.5 text-[11px] font-semibold text-white hover:bg-[#183D6B]"
                            >
                              Proses / Setujui
                            </button>
                          )}

                          {canCancelOwnLoan(currentUser, l) && (
                            <button
                              type="button"
                              onClick={() => cancelLoan(l.id)}
                              className="h-8 rounded-lg border border-red-200 px-2.5 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                            >
                              Batalkan
                            </button>
                          )}

                          {l.status === 'MENUNGGU' && (
                            <a
                              href={waAdmin}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Kirim WA ke Admin TURT"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>WA Admin</span>
                            </a>
                          )}

                          {['DISETUJUI', 'DITOLAK'].includes(l.status) && waPemohon && (
                            <a
                              href={waPemohon}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-medium text-emerald-700"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>WA Pemohon</span>
                            </a>
                          )}

                          {l.status === 'DISETUJUI' && l.driverId && waDriver && (
                            <a
                              href={waDriver}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-[11px] font-medium text-blue-700"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>WA Driver</span>
                            </a>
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

      {/* SUB-TAB 2: KETERSEDIAAN REAL-TIME */}
      {subTab === 'KETERSEDIAAN' && (
        <div className="space-y-5 rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-end gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
            <div>
              <label className="mb-1 block text-xs font-medium">Tanggal Cek</label>
              <input
                type="date"
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jam Mulai</label>
              <input
                type="time"
                value={checkStart}
                onChange={(e) => setCheckStart(e.target.value)}
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Jam Selesai</label>
              <input
                type="time"
                value={checkEnd}
                onChange={(e) => setCheckEnd(e.target.value)}
                className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Kendaraan */}
            <div>
              <h3 className="mb-3 font-display text-sm font-bold text-[#092653] dark:text-white">
                Status Ketersediaan Kendaraan Dinas
              </h3>
              <div className="space-y-2">
                {data.vehicles.map((v) => {
                  const conflict = detectLoanConflicts(
                    { dates: [checkDate], waktuMulai: checkStart, waktuSelesai: checkEnd, vehicleId: v.id, equipmentIds: [] },
                    data.loans,
                    data.vehicles,
                    data.equipment,
                    data.drivers,
                    data.availabilities
                  )[0];
                  const isMaint = v.kondisi !== 'BAIK' || v.statusOperasional === 'MAINTENANCE';
                  return (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {v.nama} ({v.nopol})
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                          {v.jenis} · Kapasitas {v.kapasitas} org
                        </p>
                      </div>
                      <span
                        className={`font-semibold ${
                          isMaint
                            ? 'text-amber-600'
                            : conflict
                            ? 'text-red-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {isMaint ? 'Pemeliharaan' : conflict ? `Terpakai (${conflict.waktu})` : 'Tersedia'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Peralatan Elektronik */}
            <div>
              <h3 className="mb-3 font-display text-sm font-bold text-[#092653] dark:text-white">
                Status Ketersediaan Peralatan Elektronik
              </h3>
              <div className="space-y-2">
                {data.equipment.map((eq) => {
                  const conflict = detectLoanConflicts(
                    { dates: [checkDate], waktuMulai: checkStart, waktuSelesai: checkEnd, equipmentIds: [eq.id] },
                    data.loans,
                    data.vehicles,
                    data.equipment,
                    data.drivers,
                    data.availabilities
                  )[0];
                  const isMaint = eq.kondisi !== 'BAIK' || eq.statusOperasional === 'MAINTENANCE';
                  return (
                    <div
                      key={eq.id}
                      className="flex items-center justify-between rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{eq.nama}</p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                          {eq.kategori} · {eq.kode}
                        </p>
                      </div>
                      <span
                        className={`font-semibold ${
                          isMaint
                            ? 'text-amber-600'
                            : conflict
                            ? 'text-red-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {isMaint ? 'Pemeliharaan' : conflict ? `Dipinjam (${conflict.waktu})` : 'Tersedia'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Ketersediaan Pengemudi Dinas (Sinkron Kalender Cuti & Dinas Luar) */}
          <div className="border-t border-[#E5EAF1] pt-4 dark:border-slate-800">
            <h3 className="mb-3 font-display text-sm font-bold text-[#092653] dark:text-white">
              Status Ketersediaan Pengemudi Dinas
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {data.drivers.map((d) => {
                const conflict = detectLoanConflicts(
                  { dates: [checkDate], waktuMulai: checkStart, waktuSelesai: checkEnd, driverId: d.id, equipmentIds: [] },
                  data.loans,
                  data.vehicles,
                  data.equipment,
                  data.drivers,
                  data.availabilities
                )[0];
                const isLibur = d.status === 'LIBUR';
                const statusText = conflict
                  ? conflict.alasan.includes('sedang')
                    ? conflict.alasan.replace(`Pengemudi ${d.nama} `, '')
                    : `Bertugas (${conflict.waktu})`
                  : isLibur
                  ? 'Libur'
                  : 'Tersedia';
                const statusCls = conflict
                  ? conflict.alasan.includes('sedang')
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
                  : isLibur
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400';

                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">{d.nama}</p>
                      <p className="truncate font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                        {d.noHp}
                      </p>
                    </div>
                    <span className={`shrink-0 font-semibold ${statusCls}`}>{statusText}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: TUGAS DRIVER, SERAH TERIMA & PEMELIHARAAN */}
      {subTab === 'OPERASIONAL' && allowFleetOperationalTabs && (
        <div className="space-y-6">
          {/* Panel Penugasan & Serah Terima */}
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-base font-bold text-[#092653] dark:text-white">
              Penugasan Perjalanan, Serah Terima & Pengembalian Aset
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Pengemudi mencatat odometer awal/akhir & kondisi kendaraan; Pengelola Peralatan mencatat serah terima laptop/kamera/proyektor.
            </p>

            <div className="mt-4 space-y-3">
              {visibleLoans
                .filter((l) => ['DISETUJUI', 'BERJALAN', 'SELESAI'].includes(l.status))
                .map((l) => {
                  const veh = data.vehicles.find((v) => v.id === l.vehicleId);
                  const drv = data.drivers.find((d) => d.id === l.driverId);
                  const handover = data.handovers.find((h) => h.loanId === l.id);
                  const applicant = data.users.find((u) => u.id === l.pemohonId);

                  return (
                    <div
                      key={l.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5EAF1] p-4 sm:flex-row sm:items-center dark:border-slate-800"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                            {formatTanggalId(l.tanggal)} · {l.waktuMulai}–{l.waktuSelesai}
                          </span>
                          <LoanStatusLabel status={l.status} />
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {l.tujuanDaerah} — {l.alasanPenggunaan}
                        </p>
                        <p className="text-[#64748B] dark:text-slate-400">
                          Pemohon: {applicant?.nama} ({l.jumlahPenumpang} org)
                          {veh ? ` · ${veh.nama} (${veh.nopol})` : ''}
                          {drv ? ` · Driver: ${drv.nama}` : ''}
                        </p>
                        {handover && (
                          <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            Odometer: {handover.odometerAwal ?? '-'} → {handover.odometerAkhir ?? '-'} km · Kondisi:{' '}
                            {handover.kondisiAkhir || handover.kondisiAwal}
                            {handover.kendala ? ` · Kendala: ${handover.kendala}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(isDriverRole || canApproveVehicleLoan(currentUser)) && l.vehicleId && (
                          <>
                            {l.status === 'DISETUJUI' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTripLoan(l);
                                  setTripMode('START');
                                  setOdoVal(25000);
                                  setKondisiVal('Bersih, BBM penuh, siap jalan');
                                }}
                                className="h-9 rounded-xl bg-[#092653] px-3 text-xs font-semibold text-white"
                              >
                                Konfirmasi & Catat Odometer Awal
                              </button>
                            )}
                            {l.status === 'BERJALAN' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTripLoan(l);
                                  setTripMode('COMPLETE');
                                  setOdoVal((handover?.odometerAwal ?? 25000) + 45);
                                  setKondisiVal('Baik, kendaraan bersih');
                                  setKendalaVal('');
                                  setFotoBukti(null);
                                }}
                                className="h-9 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white"
                              >
                                Selesaikan & Odometer Akhir
                              </button>
                            )}
                          </>
                        )}

                        {canApproveEquipmentLoan(currentUser) && (Array.isArray(l.equipmentIds) ? l.equipmentIds.length : 0) > 0 && !l.vehicleId && (
                          <>
                            {l.status === 'DISETUJUI' && (
                              <button
                                type="button"
                                onClick={() => recordEquipmentHandover(l.id, 'SERAH', 'Lengkap, baterai terisi penuh')}
                                className="h-9 rounded-xl bg-[#092653] px-3 text-xs font-semibold text-white"
                              >
                                Serahkan Peralatan
                              </button>
                            )}
                            {l.status === 'BERJALAN' && (
                              <button
                                type="button"
                                onClick={() => recordEquipmentHandover(l.id, 'KEMBALI', 'Kembali lengkap & berfungsi normal')}
                                className="h-9 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white"
                              >
                                Terima Pengembalian Alat
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Panel Pemeliharaan Aset */}
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#092653] dark:text-white">
                  Catatan Pemeliharaan Kendaraan & Peralatan
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Jadwal servis berkala kendaraan dan perbaikan peralatan elektronik
                </p>
              </div>
              {(canManageVehicles(currentUser) || canManageEquipment(currentUser)) && (
                <button
                  type="button"
                  onClick={() => {
                    const list = mntTipe === 'KENDARAAN' ? data.vehicles : data.equipment;
                    if (!list.some((item) => item.id === mntAsetId)) {
                      setMntAsetId(list[0]?.id ?? '');
                    }
                    setMntOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white"
                >
                  <Wrench className="h-3.5 w-3.5 text-[#D9AA43]" />
                  <span>Catat Pemeliharaan</span>
                </button>
              )}
            </div>

            <div className="mt-4 divide-y divide-[#E5EAF1] text-xs dark:divide-slate-800">
              {data.maintenance.map((m) => {
                const assetName =
                  m.asetTipe === 'KENDARAAN'
                    ? data.vehicles.find((v) => v.id === m.asetId)?.nama
                    : data.equipment.find((e) => e.id === m.asetId)?.nama;
                return (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {assetName ?? m.asetId} ({m.asetTipe})
                      </p>
                      <p className="text-[#64748B] dark:text-slate-400">
                        {formatTanggalId(m.tanggalMulai)} · {m.deskripsi} · Oleh {m.dicatatOleh}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                        Rp {Number(m.biaya || 0).toLocaleString('id-ID')}
                      </p>
                      <p className="text-[11px] text-amber-600">{m.status}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: PENGISIAN BBM (FORM KHUSUS ADMIN & PENGELOLA ASET & RUMAH TANGGA) */}
      {subTab === 'BBM' && allowFleetOperationalTabs && (
        <div className="space-y-6">
          {allowFuelForm ? (
            <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                    Form Pengisian BBM Kendaraan Dinas
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                    Pencatatan resmi pengisian bahan bakar armada · Khusus Role Admin &amp; Pengelola Kendaraan dan Peralatan
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Petugas: <strong className="text-[#092653] dark:text-white">{currentUser?.nama}</strong>
                </span>
              </div>

              <form onSubmit={handleSubmitFuel} className="space-y-4 text-xs">
                {fuelError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                    {fuelError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Kendaraan Dinas *
                    </label>
                    <select
                      required
                      value={fuelVehicleId || data.vehicles[0]?.id || ''}
                      onChange={(e) => setFuelVehicleId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="">-- Pilih Kendaraan Dinas --</option>
                      {data.vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nama} ({v.nopol}) · {v.kode}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Tanggal Pengisian *
                    </label>
                    <input
                      type="date"
                      required
                      value={fuelDate}
                      onChange={(e) => setFuelDate(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Jam Pengisian (WIB) *
                    </label>
                    <input
                      type="time"
                      required
                      value={fuelTime}
                      onChange={(e) => setFuelTime(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Jenis BBM *
                    </label>
                    <select
                      required
                      value={fuelType}
                      onChange={(e) => setFuelType(e.target.value as FuelType)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      {(Object.keys(FUEL_TYPE_LABELS) as FuelType[]).map((ft) => (
                        <option key={ft} value={ft}>
                          {FUEL_TYPE_LABELS[ft]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Jumlah Pengisian (Liter) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0.1}
                      step="0.01"
                      placeholder="Contoh: 35.5"
                      value={fuelLiter}
                      onChange={(e) => setFuelLiter(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono tabular-nums text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Nominal Biaya (Rp) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1000}
                      step="100"
                      placeholder="Contoh: 450000"
                      value={fuelCost}
                      onChange={(e) => setFuelCost(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono tabular-nums text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Odometer Saat Pengisian (km) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step={1}
                      placeholder="Contoh: 24850"
                      value={fuelOdometer}
                      onChange={(e) => setFuelOdometer(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono tabular-nums text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Nama / Lokasi SPBU *
                    </label>
                    <input
                      type="text"
                      required
                      value={fuelSpbu}
                      onChange={(e) => setFuelSpbu(e.target.value)}
                      placeholder="Contoh: SPBU Pertamina Jl. P. Antasari"
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Pengemudi Bertugas (Opsional)
                    </label>
                    <select
                      value={fuelDriverId}
                      onChange={(e) => setFuelDriverId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <option value="">-- Tidak Ditentukan --</option>
                      {data.drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Foto Struk BBM / Meteran (Opsional)
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setFuelFile(e.target.files?.[0] || null)}
                      className="block h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 py-2 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#F3F5F9] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label className="mb-1 block font-medium text-slate-700 dark:text-slate-200">
                      Catatan Tambahan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={fuelNote}
                      onChange={(e) => setFuelNote(e.target.value)}
                      placeholder="Contoh: Pengisian penuh sebelum perjalanan dinas ke KPPN Metro"
                      className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-slate-900 focus:border-[#092653] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFuelOdometer('');
                        setFuelLiter('');
                        setFuelCost('');
                        setFuelSpbu('');
                        setFuelNote('');
                        setFuelDriverId('');
                        setFuelFile(null);
                        setFuelError('');
                      }}
                      className="h-10 whitespace-nowrap rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Reset
                    </button>
                    <button
                      type="submit"
                      disabled={fuelSubmitting}
                      className="inline-flex h-10 whitespace-nowrap items-center gap-2 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-60"
                    >
                      <Fuel className="h-4 w-4 text-[#D9AA43]" />
                      <span>{fuelSubmitting ? 'Menyimpan...' : 'Simpan Pengisian BBM'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="font-semibold">Akses Pengisian Form BBM Terbatas</p>
              <p className="mt-1 text-amber-800 dark:text-amber-300">
                Form pengisian BBM kendaraan dinas hanya dapat diisi oleh <strong>Role Administrator</strong> dan{' '}
                <strong>Role Pengelola Kendaraan &amp; Peralatan</strong>. Anda dapat memantau riwayat pengisian BBM pada tabel di bawah ini.
              </p>
            </div>
          )}

          {/* Riwayat Pengisian BBM */}
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
              <div>
                <h3 className="font-display text-base font-bold text-[#092653] dark:text-white">
                  Riwayat Pengisian BBM Kendaraan Dinas
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  <span className="font-mono tabular-nums">{filteredFuelLogs.length}</span> transaksi · Total{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#092653] dark:text-white">
                    {totalFuelLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} L
                  </span>{' '}
                  · Total Biaya{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                    Rp {totalFuelCost.toLocaleString('id-ID')}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-[#64748B] dark:text-slate-400">Filter Armada:</label>
                  <select
                    value={fuelVehicleFilter}
                    onChange={(e) => setFuelVehicleFilter(e.target.value)}
                    className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="SEMUA">Semua Kendaraan</option>
                    {data.vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nama} ({v.nopol})
                      </option>
                    ))}
                  </select>
                </div>
                <TablePagination
                  page={safeFuelPage}
                  totalPages={totalFuelPages}
                  onPageChange={setFuelPage}
                />
              </div>
            </div>

            {filteredFuelLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#64748B] dark:text-slate-400">
                Belum ada catatan pengisian BBM untuk filter yang dipilih.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Tanggal &amp; Jam</th>
                      <th className="py-2.5 pr-4 font-medium">Kendaraan Dinas</th>
                      <th className="py-2.5 pr-4 font-medium">Jenis BBM &amp; Volume</th>
                      <th className="py-2.5 pr-4 text-right font-medium">Biaya (Rp)</th>
                      <th className="py-2.5 pr-4 text-right font-medium">Odometer</th>
                      <th className="py-2.5 pr-4 font-medium">SPBU &amp; Pengemudi</th>
                      <th className="py-2.5 font-medium">Pencatat &amp; Struk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                    {pagedFuelLogs.map((item) => {
                      const veh = data.vehicles.find((v) => v.id === item.vehicleId);
                      const drv = data.drivers.find((d) => d.id === item.driverId);
                      return (
                        <tr
                          key={item.id}
                          className="odd:bg-white even:bg-[#F8FAFC] dark:odd:bg-slate-900 dark:even:bg-slate-900/60"
                        >
                          <td className="py-3 pr-4 align-top">
                            <p className="font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                              {formatTanggalId(item.tanggal)}
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-slate-500">
                              {item.jam} WIB
                            </p>
                          </td>
                          <td className="py-3 pr-4 align-top">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {veh?.nama ?? item.vehicleId}
                            </p>
                            <p className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                              {veh ? `${veh.nopol} · ${veh.kode}` : '-'}
                            </p>
                          </td>
                          <td className="py-3 pr-4 align-top">
                            <p className="font-medium text-slate-900 dark:text-white">
                              {FUEL_TYPE_LABELS[item.jenisBbm] ?? item.jenisBbm}
                            </p>
                            <p className="font-mono text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
                              {Number(item.liter || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 })} Liter
                            </p>
                          </td>
                          <td className="py-3 pr-4 text-right align-top font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                            Rp {Number(item.nominalBiaya || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="py-3 pr-4 text-right align-top font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {Number(item.odometerKm || 0).toLocaleString('id-ID')} km
                          </td>
                          <td className="max-w-[240px] py-3 pr-4 align-top">
                            <p className="font-medium text-slate-900 dark:text-white">{item.spbu}</p>
                            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                              {drv ? `Driver: ${drv.nama}` : 'Driver: -'}
                              {item.catatan ? ` · ${item.catatan}` : ''}
                            </p>
                          </td>
                          <td className="py-3 align-top">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-slate-700 dark:text-slate-300">{item.dicatatOlehNama}</span>
                              {item.buktiFotoUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewFuelPhoto(item.buktiFotoUrl!)}
                                  className="h-7 rounded-lg border border-[#E5EAF1] px-2 text-[11px] font-medium text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:text-[#D9AA43]"
                                >
                                  Lihat Struk
                                </button>
                              )}
                              {allowFuelForm && (
                                <button
                                  type="button"
                                  onClick={() => deleteFuelLog(item.id)}
                                  title="Hapus catatan BBM"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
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

      {/* SUB-TAB 5: PERINGATAN SERVIS, PAJAK STNK & ANALISIS EFISIENSI BBM */}
      {subTab === 'SERVIS_ANALITIK' && allowFleetOperationalTabs && (
        <FleetComplianceAndFuelPanel
          canManage={canManageVehicles(currentUser)}
          onScheduleService={openMaintenanceForVehicle}
        />
      )}

      {/* Modal Approval Pengelola Kendaraan/Peralatan */}
      <ModalShell
        isOpen={!!approvingLoan}
        onClose={() => setApprovingLoan(null)}
        title="Proses Persetujuan Peminjaman"
        subtitle={
          approvingLoan
            ? `${formatTanggalId(approvingLoan.tanggal, true)} · ${approvingLoan.waktuMulai}–${approvingLoan.waktuSelesai} WIB`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        {approvingLoan && (
          <div className="space-y-4 text-xs">
            {apError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {apError}
              </div>
            )}

            {canApproveVehicleLoan(currentUser) && approvingLoan.jenisPeminjaman !== 'PERALATAN' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Tetapkan / Ganti Kendaraan</label>
                  <select
                    value={apVehicleId}
                    onChange={(e) => setApVehicleId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">-- Tanpa Kendaraan --</option>
                    {data.vehicles
                      .filter((v) => v.kondisi === 'BAIK')
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nama} ({v.nopol})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Konfirmasi / Ganti Pengemudi</label>
                  <select
                    value={apDriverId}
                    onChange={(e) => setApDriverId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">-- Pilih Pengemudi --</option>
                    {data.drivers.map((d) => {
                      const dConflicts = detectLoanConflicts(
                        {
                          ignoreLoanId: approvingLoan.id,
                          dates: [approvingLoan.tanggal],
                          waktuMulai: approvingLoan.waktuMulai,
                          waktuSelesai: approvingLoan.waktuSelesai,
                          driverId: d.id,
                          equipmentIds: [],
                        },
                        data.loans,
                        data.vehicles,
                        data.equipment,
                        data.drivers,
                        data.availabilities
                      );
                      const label =
                        dConflicts.length > 0
                          ? dConflicts[0].alasan.includes('sedang')
                            ? dConflicts[0].alasan.replace(`Pengemudi ${d.nama} `, '')
                            : 'Bentrok jam ini'
                          : d.status;
                      return (
                        <option key={d.id} value={d.id}>
                          {d.nama} ({label})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            )}

            {canApproveEquipmentLoan(currentUser) && approvingLoan.jenisPeminjaman !== 'KENDARAAN' && (
              <div>
                <label className="mb-1.5 block font-medium">Peralatan yang Disetujui</label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {data.equipment
                    .filter((e) => e.kondisi === 'BAIK')
                    .map((eq) => {
                      const active = apEqIds.includes(eq.id);
                      return (
                        <button
                          key={eq.id}
                          type="button"
                          onClick={() =>
                            setApEqIds((prev) =>
                              prev.includes(eq.id) ? prev.filter((x) => x !== eq.id) : [...prev, eq.id]
                            )
                          }
                          className={`rounded-xl border px-3 py-2 text-left ${
                            active
                              ? 'border-[#092653] bg-[#092653] text-white'
                              : 'border-[#E5EAF1] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {eq.nama} ({eq.kode})
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block font-medium">Catatan Persetujuan / Penolakan</label>
              <input
                type="text"
                value={apNote}
                onChange={(e) => setApNote(e.target.value)}
                placeholder="Catatan untuk pemohon dan pengemudi..."
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setApprovingLoan(null)}
                className="h-10 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653] dark:border-slate-600 dark:text-slate-200"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDecision('DITOLAK')}
                className="h-10 rounded-xl bg-red-600 px-4 font-semibold text-white hover:bg-red-700"
              >
                Tolak
              </button>
              <button
                type="button"
                onClick={() => handleDecision('DISETUJUI')}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Setujui Peminjaman</span>
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal Input Odometer & Kondisi Driver */}
      <ModalShell
        isOpen={!!activeTripLoan}
        onClose={() => setActiveTripLoan(null)}
        title={tripMode === 'START' ? 'Mulai Perjalanan & Odometer Awal' : 'Selesaikan Perjalanan & Odometer Akhir'}
        maxWidthClass="max-w-md"
      >
        {activeTripLoan && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (tripMode === 'START') {
                await recordDriverStartTrip(activeTripLoan.id, odoVal, kondisiVal);
              } else {
                await recordDriverCompleteTrip(activeTripLoan.id, odoVal, kondisiVal, kendalaVal, fotoBukti);
              }
              setActiveTripLoan(null);
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="mb-1 block font-medium">
                {tripMode === 'START' ? 'Odometer Awal (km) *' : 'Odometer Akhir (km) *'}
              </label>
              <input
                type="number"
                required
                value={odoVal}
                onChange={(e) => setOdoVal(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Kondisi Kendaraan *</label>
              <input
                type="text"
                required
                value={kondisiVal}
                onChange={(e) => setKondisiVal(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            {tripMode === 'COMPLETE' && (
              <>
                <div>
                  <label className="mb-1 block font-medium">Laporan Kendala Perjalanan (Opsional)</label>
                  <input
                    type="text"
                    value={kendalaVal}
                    onChange={(e) => setKendalaVal(e.target.value)}
                    placeholder="Kosongkan jika perjalanan lancar"
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Foto Bukti Kondisi / Odometer (Opsional)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFotoBukti(e.target.files?.[0] || null)}
                    className="w-full text-xs"
                  />
                </div>
              </>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveTripLoan(null)}
                className="h-10 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653]"
              >
                Batal
              </button>
              <button type="submit" className="h-10 rounded-xl bg-[#092653] px-4 font-semibold text-white">
                Simpan Catatan
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal Tambah Pemeliharaan, Servis Berkala & STNK */}
      <ModalShell
        isOpen={mntOpen}
        onClose={() => setMntOpen(false)}
        title="Catat Pemeliharaan, Servis & Pajak STNK"
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!mntAsetId) {
              pushToast({ title: 'Pilih Aset', message: 'Pilih aset yang dirawat.', variant: 'warning' });
              return;
            }
            const today = todayWib();
            await saveMaintenance({
              asetTipe: mntTipe,
              asetId: mntAsetId,
              jenisPemeliharaan: mntTipe === 'KENDARAAN' ? mntJenis : 'PERBAIKAN',
              odometerServis: mntTipe === 'KENDARAAN' && mntOdo > 0 ? mntOdo : undefined,
              tanggalMulai: today,
              tanggalSelesai: mntStatus === 'SELESAI' ? today : undefined,
              deskripsi: mntDesc,
              biaya: mntBiaya,
              status: mntStatus,
              newStnkJatuhTempo:
                mntTipe === 'KENDARAAN' && mntJenis === 'PAJAK_STNK' && mntNewStnkDate
                  ? mntNewStnkDate
                  : undefined,
            });
            setMntDesc('');
            setMntBiaya(0);
            setMntOdo(0);
            setMntNewStnkDate('');
            setMntOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Jenis Aset</label>
              <select
                value={mntTipe}
                onChange={(e) => {
                  const t = e.target.value as 'KENDARAAN' | 'PERALATAN';
                  setMntTipe(t);
                  setMntAsetId(t === 'KENDARAAN' ? data.vehicles[0]?.id ?? '' : data.equipment[0]?.id ?? '');
                }}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="KENDARAAN">Kendaraan Dinas</option>
                <option value="PERALATAN">Peralatan Elektronik</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Status Pekerjaan</label>
              <select
                value={mntStatus}
                onChange={(e) => setMntStatus(e.target.value as 'PROSES' | 'SELESAI')}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="SELESAI">Selesai (Update Data Kendaraan)</option>
                <option value="PROSES">Sedang Proses / Bengkel</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium">Pilih Unit Aset</label>
            <select
              value={mntAsetId}
              onChange={(e) => {
                const vid = e.target.value;
                setMntAsetId(vid);
                const veh = data.vehicles.find((v) => v.id === vid);
                if (veh && veh.odometerSaatIni) {
                  setMntOdo(veh.odometerSaatIni);
                }
              }}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            >
              {(mntTipe === 'KENDARAAN' ? data.vehicles : data.equipment).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nama} ({item.kode})
                </option>
              ))}
            </select>
          </div>

          {mntTipe === 'KENDARAAN' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium">Kategori Pemeliharaan</label>
                <select
                  value={mntJenis}
                  onChange={(e) => setMntJenis(e.target.value as MaintenanceType)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="SERVIS_BERKALA">Servis Berkala (KM)</option>
                  <option value="PAJAK_STNK">Pajak / STNK</option>
                  <option value="PERBAIKAN">Perbaikan Lainnya</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium">Odometer (km)</label>
                <input
                  type="number"
                  min={0}
                  value={mntOdo}
                  onChange={(e) => setMntOdo(Number(e.target.value))}
                  placeholder="Contoh: 25000"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          )}

          {mntTipe === 'KENDARAAN' && mntJenis === 'PAJAK_STNK' && (
            <div>
              <label className="mb-1 block font-medium">Jatuh Tempo STNK Baru *</label>
              <input
                type="date"
                required
                value={mntNewStnkDate}
                onChange={(e) => setMntNewStnkDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block font-medium">Deskripsi Pekerjaan *</label>
            <input
              type="text"
              required
              value={mntDesc}
              onChange={(e) => setMntDesc(e.target.value)}
              placeholder="Contoh: Servis berkala 25.000 km & ganti oli"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium">Total Biaya (Rp)</label>
            <input
              type="number"
              min={0}
              value={mntBiaya}
              onChange={(e) => setMntBiaya(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMntOpen(false)}
              className="h-10 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653] dark:border-slate-600 dark:text-slate-200"
            >
              Batal
            </button>
            <button type="submit" className="h-10 rounded-xl bg-[#092653] px-4 font-semibold text-white">
              Simpan
            </button>
          </div>
        </form>
      </ModalShell>

      <ModalShell
        isOpen={!!previewFuelPhoto}
        onClose={() => setPreviewFuelPhoto(null)}
        title="Bukti Struk / Meteran BBM"
        maxWidthClass="max-w-lg"
      >
        {previewFuelPhoto && (
          <div className="space-y-3">
            {activeFuelPhotoSrc && !fuelPhotoFailed ? (
              <img
                src={activeFuelPhotoSrc}
                alt="Bukti pengisian BBM"
                referrerPolicy="no-referrer"
                onError={() => {
                  if (fuelPhotoAttempt + 1 < fuelPhotoCandidates.length) {
                    setFuelPhotoAttempt((i) => i + 1);
                  } else {
                    setFuelPhotoFailed(true);
                  }
                }}
                className="max-h-[420px] w-full rounded-xl border border-[#E5EAF1] object-contain dark:border-slate-700"
              />
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                Foto bukti tidak dapat dimuat secara langsung. Pastikan file di Google Drive memiliki akses &ldquo;Siapa saja yang memiliki link&rdquo;.
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewFuelPhoto(null)}
                className="h-10 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      <LoanRequestModal isOpen={requestOpen} onClose={() => setRequestOpen(false)} />
    </div>
  );
};
