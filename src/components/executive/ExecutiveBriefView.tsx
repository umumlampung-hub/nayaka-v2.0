import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  ListTodo,
  MapPin,
  Plus,
  Send,
  Trash2,
  UserCheck,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { ActionItem, ActionItemStatus, Agenda, LeaderProposalStatus } from '../../types/nayaka';
import { evaluateAgendaReadiness } from '../../utils/agendaReadiness';
import { sanitizeExternalUrl } from '../../utils/crypto';
import { addDaysWib, formatTanggalId, nowWibTime, todayWib } from '../../utils/dateWib';
import {
  canApproveLeaderProposal,
  canDelegateAgenda,
  canEditMinutesOrActionItem,
  canUpdateActionItemStatus,
  isActionItemInUnitScope,
  isAgendaInUnitScope,
} from '../../utils/rbac';
import { AgendaDetailModal } from '../agenda/AgendaDetailModal';
import { RecordAgendaView } from '../agenda/RecordAgendaView';
import { ModalShell } from '../common/ModalShell';
import { AgendaStatusLabel, PriorityLabel, ProposalStatusLabel } from '../common/StatusBadge';
import { paginateItems, TablePagination } from '../common/TablePagination';

type ExecTab = 'BRIEF' | 'APPROVAL' | 'FOLLOWUP';

const ACTION_STATUS_STYLES: Record<ActionItemStatus, string> = {
  BELUM: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  PROSES: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  SELESAI: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
};

const ACTION_STATUS_LABELS: Record<ActionItemStatus, string> = {
  BELUM: 'Belum Dimulai',
  PROSES: 'Dalam Proses',
  SELESAI: 'Selesai',
};

export const ExecutiveBriefView: React.FC = () => {
  const {
    currentUser,
    data,
    globalSearch,
    decideLeaderProposal,
    delegateAgenda,
    saveActionItem,
    deleteActionItem,
  } = useNayaka();

  const [today, setToday] = useState(() => todayWib());
  const [timeWib, setTimeWib] = useState(() => nowWibTime());
  const tomorrow = addDaysWib(today, 1);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeWib(nowWibTime());
      const d = todayWib();
      setToday((prev) => (prev === d ? prev : d));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [activeTab, setActiveTab] = useState<ExecTab>('BRIEF');
  const [leaderScope, setLeaderScope] = useState<'KANWIL' | 'ALL'>(
    currentUser?.role === 'KEPALA_KANWIL' ? 'KANWIL' : 'ALL'
  );
  const [proposalFilter, setProposalFilter] = useState<LeaderProposalStatus>('USULAN');
  const [actionFilter, setActionFilter] = useState<'ALL' | ActionItemStatus | 'OVERDUE'>('ALL');
  const [actionPage, setActionPage] = useState(1);

  // Quick note & inline delegation state
  const [noteByAgenda, setNoteByAgenda] = useState<Record<string, string>>({});
  const [delegatingAgenda, setDelegatingAgenda] = useState<Agenda | null>(null);
  const [delegateUserId, setDelegateUserId] = useState('');
  const [delegateCustomName, setDelegateCustomName] = useState('');
  const [delegateNote, setDelegateNote] = useState('');

  // Modal detail / edit agenda
  const [selectedAgenda, setSelectedAgenda] = useState<Agenda | null>(null);
  const [editingAgenda, setEditingAgenda] = useState<Agenda | null>(null);

  // Modal tambah tindak lanjut baru
  const [newActionOpen, setNewActionOpen] = useState(false);
  const [newAgendaId, setNewAgendaId] = useState('');
  const [newJudulTugas, setNewJudulTugas] = useState('');
  const [newPicUserId, setNewPicUserId] = useState('');
  const [newPicNama, setNewPicNama] = useState('');
  const [newUnitId, setNewUnitId] = useState(currentUser?.unitId || data.units[1]?.id || 'unit-umum');
  const [newTenggat, setNewTenggat] = useState(() => addDaysWib(todayWib(), 3));
  const [newCatatan, setNewCatatan] = useState('');

  const isUnitLeader = currentUser?.role === 'KEPALA_BAGIAN';
  const currentUnit = useMemo(
    () => data.units.find((u) => u.id === currentUser?.unitId),
    [data.units, currentUser?.unitId]
  );

  const activeUsers = useMemo(
    () => data.users.filter((u) => u.status === 'AKTIF' && u.role !== 'TAMU'),
    [data.users]
  );

  const searchLower = globalSearch.trim().toLowerCase();

  const matchesSearch = (a: Agenda) => {
    if (!searchLower) return true;
    const unitName = data.units.find((u) => u.id === a.unitId)?.nama.toLowerCase() ?? '';
    return (
      a.judul.toLowerCase().includes(searchLower) ||
      a.lokasi.toLowerCase().includes(searchLower) ||
      unitName.includes(searchLower) ||
      (a.delegatedToName?.toLowerCase().includes(searchLower) ?? false)
    );
  };

  const scopedAgendas = useMemo(() => {
    if (!isUnitLeader) return data.agendas;
    return data.agendas.filter((a) => isAgendaInUnitScope(currentUser, a));
  }, [currentUser, data.agendas, isUnitLeader]);

  const matchesScope = (a: Agenda) => {
    if (isUnitLeader) return isAgendaInUnitScope(currentUser, a);
    if (leaderScope === 'ALL') return true;
    return a.pimpinanIds.includes('unit-kanwil');
  };

  // Ringkasan Pagi: Hari Ini & Besok
  const todayAgendas = useMemo(
    () =>
      scopedAgendas
        .filter((a) => a.tanggal === today && a.status !== 'DIBATALKAN' && matchesScope(a) && matchesSearch(a))
        .sort((a, b) => a.waktuMulai.localeCompare(b.waktuMulai)),
    [scopedAgendas, today, leaderScope, searchLower, isUnitLeader, currentUser]
  );

  const tomorrowAgendas = useMemo(
    () =>
      scopedAgendas
        .filter((a) => a.tanggal === tomorrow && a.status !== 'DIBATALKAN' && matchesScope(a) && matchesSearch(a))
        .sort((a, b) => a.waktuMulai.localeCompare(b.waktuMulai)),
    [scopedAgendas, tomorrow, leaderScope, searchLower, isUnitLeader, currentUser]
  );

  const pendingProposalsCount = useMemo(
    () =>
      scopedAgendas.filter(
        (a) => a.statusUsulanPimpinan === 'USULAN' && a.status !== 'DIBATALKAN'
      ).length,
    [scopedAgendas]
  );

  const incompleteBriefCount = useMemo(() => {
    return [...todayAgendas, ...tomorrowAgendas].filter(
      (a) => a.status === 'AKTIF' && !evaluateAgendaReadiness(a, data.loans).isReady
    ).length;
  }, [todayAgendas, tomorrowAgendas, data.loans]);

  const scopedActionItems = useMemo(() => {
    if (!isUnitLeader) return data.actionItems;
    return data.actionItems.filter((item) => {
      const ag = data.agendas.find((a) => a.id === item.agendaId);
      return isActionItemInUnitScope(currentUser, item, ag);
    });
  }, [currentUser, data.actionItems, data.agendas, isUnitLeader]);

  const openActionItemsCount = useMemo(
    () => scopedActionItems.filter((i) => i.status !== 'SELESAI').length,
    [scopedActionItems]
  );

  const proposalQueue = useMemo(() => {
    return scopedAgendas
      .filter(
        (a) =>
          a.statusUsulanPimpinan === proposalFilter &&
          a.status !== 'DIBATALKAN' &&
          matchesSearch(a)
      )
      .sort((a, b) => `${a.tanggal}T${a.waktuMulai}`.localeCompare(`${b.tanggal}T${b.waktuMulai}`));
  }, [scopedAgendas, proposalFilter, searchLower]);

  const filteredActionItems = useMemo(() => {
    return scopedActionItems
      .filter((item) => {
        if (actionFilter === 'OVERDUE') {
          if (item.status === 'SELESAI' || item.tenggat >= today) return false;
        } else if (actionFilter !== 'ALL' && item.status !== actionFilter) {
          return false;
        }
        if (!searchLower) return true;
        const ag = data.agendas.find((a) => a.id === item.agendaId);
        const unit = data.units.find((u) => u.id === item.unitId);
        return (
          item.judulTugas.toLowerCase().includes(searchLower) ||
          item.picNama.toLowerCase().includes(searchLower) ||
          (ag?.judul.toLowerCase().includes(searchLower) ?? false) ||
          (unit?.nama.toLowerCase().includes(searchLower) ?? false)
        );
      })
      .sort((a, b) => {
        if (a.status === 'SELESAI' && b.status !== 'SELESAI') return 1;
        if (a.status !== 'SELESAI' && b.status === 'SELESAI') return -1;
        return a.tenggat.localeCompare(b.tenggat);
      });
  }, [scopedActionItems, data.agendas, data.units, actionFilter, today, searchLower]);

  useEffect(() => {
    setActionPage(1);
  }, [actionFilter, searchLower]);

  const {
    safePage: safeActionPage,
    totalPages: actionTotalPages,
    pagedItems: pagedActionItems,
  } = paginateItems(filteredActionItems, actionPage);

  const openDelegationModal = (agenda: Agenda) => {
    setDelegatingAgenda(agenda);
    setDelegateUserId(agenda.delegatedToUserId ?? '');
    setDelegateCustomName(agenda.delegatedToUserId ? '' : agenda.delegatedToName ?? '');
    setDelegateNote(agenda.delegationNote ?? '');
  };

  const handleSaveDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delegatingAgenda) return;
    const pickedUser = activeUsers.find((u) => u.id === delegateUserId);
    const finalName = pickedUser ? pickedUser.nama : delegateCustomName.trim();
    if (!finalName) return;
    await delegateAgenda(delegatingAgenda.id, {
      delegatedToUserId: pickedUser?.id,
      delegatedToName: finalName,
      delegationNote: delegateNote.trim() || `Mewakili pimpinan (${pickedUser?.jabatan ?? 'Perwakilan'}).`,
    });
    setDelegatingAgenda(null);
  };

  const handleClearDelegation = async () => {
    if (!delegatingAgenda) return;
    await delegateAgenda(delegatingAgenda.id, {
      delegatedToUserId: undefined,
      delegatedToName: '',
      delegationNote: '',
    });
    setDelegatingAgenda(null);
  };

  const handleCreateActionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgendaId || !newJudulTugas.trim()) return;
    const pickedPic = activeUsers.find((u) => u.id === newPicUserId);
    const picName = pickedPic ? pickedPic.nama : newPicNama.trim() || 'Unit Terkait';
    await saveActionItem({
      agendaId: newAgendaId,
      judulTugas: newJudulTugas,
      picUserId: pickedPic?.id,
      picNama: picName,
      unitId: pickedPic?.unitId ?? newUnitId,
      tenggat: newTenggat,
      status: 'BELUM',
      catatan: newCatatan,
    });
    setNewJudulTugas('');
    setNewCatatan('');
    setNewActionOpen(false);
  };

  const findScheduleOverlap = (agenda: Agenda): Agenda | undefined => {
    return data.agendas.find(
      (other) =>
        other.id !== agenda.id &&
        other.tanggal === agenda.tanggal &&
        other.status !== 'DIBATALKAN' &&
        other.statusUsulanPimpinan === 'DISETUJUI' &&
        other.pimpinanIds.some((pid) => agenda.pimpinanIds.includes(pid)) &&
        agenda.waktuMulai < other.waktuSelesai &&
        other.waktuMulai < agenda.waktuSelesai
    );
  };

  const renderBriefCard = (agenda: Agenda) => {
    const unit = data.units.find((u) => u.id === agenda.unitId);
    const category = data.categories.find((c) => c.id === agenda.kategoriId);
    const readiness = evaluateAgendaReadiness(agenda, data.loans);
    const safeMater = sanitizeExternalUrl(agenda.tautanMateri);
    const safeMeet = sanitizeExternalUrl(agenda.tautanMeeting);
    const linkedLoan = agenda.linkedLoanId
      ? data.loans.find((l) => l.id === agenda.linkedLoanId)
      : undefined;
    const linkedVehicle = linkedLoan?.vehicleId
      ? data.vehicles.find((v) => v.id === linkedLoan.vehicleId)
      : undefined;
    const agendaActions = data.actionItems.filter((i) => i.agendaId === agenda.id);
    const openActions = agendaActions.filter((i) => i.status !== 'SELESAI').length;

    return (
      <div
        key={agenda.id}
        className="rounded-2xl border border-[#E5EAF1] bg-white p-4 transition-colors hover:border-[#CBD5E1] sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1 space-y-2">
            {/* Metadata Line */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                <Clock className="h-3.5 w-3.5" />
                {agenda.waktuMulai}–{agenda.waktuSelesai} WIB
              </span>
              <span aria-hidden="true">·</span>
              <span>{unit?.kode ?? 'Unit'}</span>
              <span aria-hidden="true">·</span>
              <span>{category?.nama ?? 'Umum'}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" />
                {agenda.lokasi}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedAgenda(agenda)}
              className="text-left font-display text-base font-bold text-slate-900 hover:text-[#092653] hover:underline dark:text-white dark:hover:text-[#D9AA43]"
            >
              {agenda.judul}
            </button>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <AgendaStatusLabel status={agenda.status} />
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <PriorityLabel priority={agenda.prioritas} status={agenda.status} />
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <ProposalStatusLabel status={agenda.statusUsulanPimpinan} />
            </div>

            {/* Indikator Kesiapan Agenda */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  readiness.isReady
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {readiness.isReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                <span className="font-mono tabular-nums">
                  Kesiapan {readiness.readyCount}/{readiness.totalCount}
                </span>
                <span>({readiness.statusLabel})</span>
              </span>
              {readiness.items.map((chk) => (
                <span
                  key={chk.key}
                  className={`inline-flex items-center gap-1 ${
                    chk.ok ? 'text-slate-600 dark:text-slate-300' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <span aria-hidden="true">{chk.ok ? '✓' : '!'}</span>
                  <span>{chk.label}</span>
                </span>
              ))}
              {linkedVehicle && (
                <span className="text-slate-600 dark:text-slate-300">
                  · Mobil: {linkedVehicle.nopol}
                </span>
              )}
            </div>

            {/* Info Pendelegasian jika sudah ditunjuk */}
            {agenda.delegatedToName && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
                <span className="font-semibold">Diwakilkan kepada: {agenda.delegatedToName}</span>
                {agenda.delegationNote ? ` · ${agenda.delegationNote}` : ''}
              </div>
            )}

            {/* Ringkasan Notulensi / Tindak Lanjut */}
            {(agenda.notulensi || agendaActions.length > 0) && (
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {agenda.notulensi ? 'Notulensi tercatat' : 'Belum ada notulensi'}
                {agendaActions.length > 0 &&
                  ` · ${agendaActions.length} Tindak Lanjut (${openActions} terbuka)`}
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
            <div className="flex flex-wrap items-center gap-1.5">
              {safeMater && (
                <a
                  href={safeMater}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5EAF1] bg-white px-2.5 text-xs font-medium text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <FileText className="h-3.5 w-3.5 text-[#D9AA43]" />
                  <span>Materi</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {safeMeet && (
                <a
                  href={safeMeet}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#092653] px-2.5 text-xs font-medium text-white hover:bg-[#183D6B]"
                >
                  <Video className="h-3.5 w-3.5 text-[#D9AA43]" />
                  <span>Join</span>
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canDelegateAgenda(currentUser, agenda) && (
                <button
                  type="button"
                  onClick={() => openDelegationModal(agenda)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#092653] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-[#D9AA43]"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>{agenda.delegatedToName ? 'Ubah Perwakilan' : 'Delegasikan'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedAgenda(agenda)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#092653]/20 bg-white px-2.5 text-xs font-semibold text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <ClipboardList className="h-3.5 w-3.5 text-[#D9AA43]" />
                <span>Detail & Notulen</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-[#092653] p-5 text-white sm:flex-row sm:items-center sm:p-6 dark:border-slate-800">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#D9AA43]">
            <span>{formatTanggalId(today, true)}</span>
            <span className="text-white/40">·</span>
            <span className="font-mono font-semibold tabular-nums">{timeWib} WIB</span>
          </p>
          <h1 className="mt-1 flex items-center gap-2.5 font-display text-2xl font-bold">
            <Briefcase className="h-6 w-6 text-[#D9AA43]" />
            <span>Ruang Pimpinan & Ringkasan Eksekutif</span>
          </h1>
          <p className="mt-1 text-xs text-slate-200 sm:text-sm">
            Morning brief harian, persetujuan cepat usulan kehadiran, pendelegasian perwakilan, dan pemantauan tindak lanjut rapat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isUnitLeader ? (
            <div className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white">
              <Building2 className="h-4 w-4 text-[#D9AA43]" />
              <span>Lingkup: {currentUnit?.nama ?? 'Bagian/Bidang'}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLeaderScope((s) => (s === 'KANWIL' ? 'ALL' : 'KANWIL'))}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <UserCheck className="h-4 w-4 text-[#D9AA43]" />
              <span>{leaderScope === 'KANWIL' ? 'Fokus: Kepala Kanwil' : 'Tampilan: Semua Pimpinan'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Agenda Hari Ini',
            value: todayAgendas.length,
            note: `${tomorrowAgendas.length} agenda terjadwal besok`,
            icon: CalendarCheck2,
            onClick: () => setActiveTab('BRIEF'),
          },
          {
            label: 'Usulan Menunggu',
            value: pendingProposalsCount,
            note: 'Menunggu persetujuan kehadiran',
            icon: Send,
            onClick: () => setActiveTab('APPROVAL'),
          },
          {
            label: 'Perlu Kelengkapan',
            value: incompleteBriefCount,
            note: 'Materi / link / mobil hari ini–besok',
            icon: AlertTriangle,
            onClick: () => setActiveTab('BRIEF'),
          },
          {
            label: 'Tindak Lanjut Terbuka',
            value: openActionItemsCount,
            note: 'Arahan rapat belum selesai',
            icon: ListTodo,
            onClick: () => setActiveTab('FOLLOWUP'),
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="flex flex-col justify-between rounded-2xl border border-[#E5EAF1] bg-white p-4 text-left transition-colors hover:border-[#D9AA43] dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">{card.label}</span>
              <card.icon className="h-4 w-4 shrink-0 text-[#D9AA43]" />
            </div>
            <div className="mt-2">
              <p className="font-mono text-2xl font-bold tabular-nums text-[#092653] dark:text-white">
                {card.value}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">{card.note}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E5EAF1] bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'BRIEF' as ExecTab, label: 'Ringkasan Pagi (Hari Ini & Esok)' },
          {
            id: 'APPROVAL' as ExecTab,
            label: `Antrean Persetujuan (${pendingProposalsCount})`,
          },
          {
            id: 'FOLLOWUP' as ExecTab,
            label: `Notulensi & Tindak Lanjut (${openActionItemsCount})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === t.id
                ? 'bg-[#092653] text-white'
                : 'text-slate-600 hover:bg-[#F3F5F9] dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: MORNING BRIEF */}
      {activeTab === 'BRIEF' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Agenda Hari Ini · {formatTanggalId(today, true)}
              </h2>
              <span className="font-mono text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                {todayAgendas.length} kegiatan
              </span>
            </div>
            {todayAgendas.length === 0 ? (
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                Tidak ada agenda terjadwal hari ini untuk cakupan yang dipilih.
              </div>
            ) : (
              <div className="space-y-3">{todayAgendas.map(renderBriefCard)}</div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Agenda Besok · {formatTanggalId(tomorrow, true)}
              </h2>
              <span className="font-mono text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                {tomorrowAgendas.length} kegiatan
              </span>
            </div>
            {tomorrowAgendas.length === 0 ? (
              <div className="rounded-2xl border border-[#E5EAF1] bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                Belum ada agenda terjadwal untuk esok hari.
              </div>
            ) : (
              <div className="space-y-3">{tomorrowAgendas.map(renderBriefCard)}</div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: ANTREAN PERSETUJUAN 1-KLIK */}
      {activeTab === 'APPROVAL' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-white p-1 border border-[#E5EAF1] dark:border-slate-800 dark:bg-slate-900">
              {(['USULAN', 'REVISI', 'DISETUJUI', 'DITOLAK'] as LeaderProposalStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setProposalFilter(st)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    proposalFilter === st
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {st === 'USULAN'
                    ? 'Menunggu Persetujuan'
                    : st === 'REVISI'
                    ? 'Perlu Revisi'
                    : st === 'DISETUJUI'
                    ? 'Disetujui'
                    : 'Ditolak'}
                </button>
              ))}
            </div>
          </div>

          {proposalQueue.length === 0 ? (
            <div className="rounded-2xl border border-[#E5EAF1] bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Tidak ada agenda pada status usulan ini.
            </div>
          ) : (
            <div className="space-y-3">
              {proposalQueue.map((agenda) => {
                const unit = data.units.find((u) => u.id === agenda.unitId);
                const overlap = findScheduleOverlap(agenda);
                const readiness = evaluateAgendaReadiness(agenda, data.loans);
                const noteVal = noteByAgenda[agenda.id] ?? '';

                return (
                  <div
                    key={agenda.id}
                    className="rounded-2xl border border-[#E5EAF1] bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
                          <span className="font-mono font-semibold tabular-nums text-[#092653] dark:text-[#D9AA43]">
                            {formatTanggalId(agenda.tanggal, true)} · {agenda.waktuMulai}–{agenda.waktuSelesai} WIB
                          </span>
                          <span>·</span>
                          <span>Pengusul: {unit?.nama ?? '-'}</span>
                          <span>·</span>
                          <span>{agenda.lokasi}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedAgenda(agenda)}
                          className="text-left font-display text-base font-bold text-slate-900 hover:underline dark:text-white"
                        >
                          {agenda.judul}
                        </button>
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <PriorityLabel priority={agenda.prioritas} status={agenda.status} />
                          <span>·</span>
                          <ProposalStatusLabel status={agenda.statusUsulanPimpinan} />
                          <span>·</span>
                          <span className={readiness.isReady ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                            Kesiapan {readiness.readyCount}/{readiness.totalCount}
                            {readiness.missingLabels.length > 0 ? ` (Belum: ${readiness.missingLabels.join(', ')})` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    {overlap && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <span>
                          Beririsan waktu dengan agenda disetujui: <strong>{overlap.judul}</strong> ({overlap.waktuMulai}–{overlap.waktuSelesai} WIB). Anda dapat menunjuk perwakilan melalui tombol <strong>Delegasikan</strong>.
                        </span>
                      </div>
                    )}

                    {agenda.catatanSekretaris && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">Catatan: </span>
                        {agenda.catatanSekretaris}
                      </p>
                    )}

                    {canApproveLeaderProposal(currentUser, agenda) && (
                      <div className="flex flex-col gap-2.5 border-t border-[#E5EAF1] pt-3 sm:flex-row sm:items-center dark:border-slate-800">
                        <input
                          type="text"
                          value={noteVal}
                          onChange={(e) =>
                            setNoteByAgenda((prev) => ({ ...prev, [agenda.id]: e.target.value }))
                          }
                          placeholder="Catatan singkat keputusan (opsional)..."
                          className="h-9 flex-1 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3 text-xs outline-none focus:border-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              decideLeaderProposal(
                                agenda.id,
                                'DISETUJUI',
                                noteVal || 'Kehadiran pimpinan disetujui.'
                              )
                            }
                            className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Setujui</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              decideLeaderProposal(
                                agenda.id,
                                'REVISI',
                                noteVal || 'Mohon lengkapi bahan paparan/konfirmasi jadwal.'
                              )
                            }
                            className="inline-flex h-9 items-center gap-1 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <span>Revisi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              decideLeaderProposal(
                                agenda.id,
                                'DITOLAK',
                                noteVal || 'Jadwal pimpinan bentrok / tidak dapat menghadiri.'
                              )
                            }
                            className="inline-flex h-9 items-center gap-1 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Tolak</span>
                          </button>
                          {canDelegateAgenda(currentUser, agenda) && (
                            <button
                              type="button"
                              onClick={() => openDelegationModal(agenda)}
                              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#092653] bg-white px-3 text-xs font-semibold text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-600 dark:bg-slate-800 dark:text-[#D9AA43]"
                            >
                              <Users className="h-3.5 w-3.5" />
                              <span>Delegasikan</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: NOTULENSI & TINDAK LANJUT RAPAT */}
      {activeTab === 'FOLLOWUP' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Pemantauan Tindak Lanjut Rapat (Action Items)
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Menampilkan {filteredActionItems.length} arahan/tindak lanjut (10 item per halaman)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'BELUM', label: 'Belum' },
                    { id: 'PROSES', label: 'Proses' },
                    { id: 'SELESAI', label: 'Selesai' },
                    { id: 'OVERDUE', label: 'Lewat Tenggat' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActionFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      actionFilter === f.id
                        ? 'bg-[#092653] text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {canEditMinutesOrActionItem(currentUser) && (
                <button
                  type="button"
                  onClick={() => {
                    const firstAgenda =
                      todayAgendas[0] ?? scopedAgendas.find((a) => a.status !== 'DIBATALKAN');
                    setNewAgendaId(firstAgenda?.id ?? '');
                    setNewUnitId(currentUser?.unitId || data.units[1]?.id || 'unit-umum');
                    setNewActionOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white hover:bg-[#183D6B]"
                >
                  <Plus className="h-4 w-4 text-[#D9AA43]" />
                  <span>Tambah Tindak Lanjut</span>
                </button>
              )}

              <TablePagination
                page={safeActionPage}
                totalPages={actionTotalPages}
                onPageChange={setActionPage}
              />
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Tenggat</th>
                  <th className="py-2.5 pr-4 font-medium">Tugas / Arahan Rapat</th>
                  <th className="py-2.5 pr-4 font-medium">Agenda Terkait</th>
                  <th className="py-2.5 pr-4 font-medium">PIC & Unit</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {pagedActionItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      Belum ada daftar tindak lanjut pada filter ini.
                    </td>
                  </tr>
                ) : (
                  pagedActionItems.map((item: ActionItem) => {
                    const ag = data.agendas.find((a) => a.id === item.agendaId);
                    const unit = data.units.find((u) => u.id === item.unitId);
                    const isOverdue = item.status !== 'SELESAI' && item.tenggat < today;
                    const canUpdate = canUpdateActionItemStatus(currentUser, item, ag);
                    const canDelete = canEditMinutesOrActionItem(currentUser, ag);

                    return (
                      <tr
                        key={item.id}
                        className="odd:bg-white even:bg-[#F8FAFC] dark:odd:bg-slate-900 dark:even:bg-slate-900/60"
                      >
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          <span
                            className={
                              isOverdue
                                ? 'font-bold text-red-600 dark:text-red-400'
                                : 'font-semibold text-[#092653] dark:text-[#D9AA43]'
                            }
                          >
                            {item.tenggat}
                          </span>
                          {isOverdue && (
                            <span className="block text-[10px] font-sans font-semibold text-red-600 dark:text-red-400">
                              Lewat tenggat
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900 dark:text-white">{item.judulTugas}</p>
                          {item.catatan && (
                            <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                              {item.catatan}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          {ag ? (
                            <button
                              type="button"
                              onClick={() => setSelectedAgenda(ag)}
                              className="text-left font-medium text-[#183D6B] hover:underline dark:text-[#D9AA43]"
                            >
                              {ag.judul}
                            </button>
                          ) : (
                            <span className="text-slate-400">Agenda dihapus</span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-800 dark:text-slate-200">{item.picNama}</p>
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                            {unit?.kode ?? '-'}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          {canUpdate ? (
                            <select
                              value={item.status}
                              onChange={(e) =>
                                saveActionItem({
                                  ...item,
                                  status: e.target.value as ActionItemStatus,
                                })
                              }
                              aria-label={`Ubah status ${item.judulTugas}`}
                              className={`h-8 rounded-lg px-2 text-xs font-semibold outline-none ${ACTION_STATUS_STYLES[item.status]}`}
                            >
                              <option value="BELUM">Belum Dimulai</option>
                              <option value="PROSES">Dalam Proses</option>
                              <option value="SELESAI">Selesai</option>
                            </select>
                          ) : (
                            <span
                              className={`inline-flex rounded-lg px-2 py-1 text-xs font-semibold ${ACTION_STATUS_STYLES[item.status]}`}
                            >
                              {ACTION_STATUS_LABELS[item.status]}
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => deleteActionItem(item.id)}
                              title="Hapus tindak lanjut"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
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

      {/* Modal Delegasi Perwakilan */}
      <ModalShell
        isOpen={!!delegatingAgenda}
        onClose={() => setDelegatingAgenda(null)}
        title="Delegasikan Kehadiran Pimpinan"
        subtitle={delegatingAgenda?.judul}
        maxWidthClass="max-w-lg"
      >
        {delegatingAgenda && (
          <form onSubmit={handleSaveDelegation} className="space-y-4 text-xs">
            <div>
              <label className="mb-1.5 block font-semibold text-[#092653] dark:text-slate-200">
                Pilih Pejabat / Pegawai Perwakilan
              </label>
              <select
                value={delegateUserId}
                onChange={(e) => setDelegateUserId(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">-- Ketik nama perwakilan manual --</option>
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama} · {u.jabatan}
                  </option>
                ))}
              </select>
            </div>

            {!delegateUserId && (
              <div>
                <label className="mb-1.5 block font-semibold text-[#092653] dark:text-slate-200">
                  Nama Perwakilan (Manual)
                </label>
                <input
                  type="text"
                  required
                  value={delegateCustomName}
                  onChange={(e) => setDelegateCustomName(e.target.value)}
                  placeholder="Contoh: Kepala Bidang PPA I"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block font-semibold text-[#092653] dark:text-slate-200">
                Arahan / Catatan Disposisi
              </label>
              <textarea
                rows={3}
                value={delegateNote}
                onChange={(e) => setDelegateNote(e.target.value)}
                placeholder="Contoh: Mohon hadiri dan laporkan poin kesepakatan rapat ke Kakanwil."
                className="w-full rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {delegatingAgenda.delegatedToName ? (
                <button
                  type="button"
                  onClick={handleClearDelegation}
                  className="h-9 rounded-xl border border-red-200 px-3 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                >
                  Hapus Delegasi
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDelegatingAgenda(null)}
                  className="h-9 rounded-xl border border-slate-300 px-3.5 text-xs font-medium dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
                >
                  Simpan Delegasi
                </button>
              </div>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal Tambah Tindak Lanjut Baru */}
      <ModalShell
        isOpen={newActionOpen}
        onClose={() => setNewActionOpen(false)}
        title="Tambah Tindak Lanjut Rapat"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateActionItem} className="space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-[#092653] dark:text-slate-200">
              Agenda Rapat Terkait
            </label>
            <select
              required
              value={newAgendaId}
              onChange={(e) => setNewAgendaId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {scopedAgendas
                .filter((a) => a.status !== 'DIBATALKAN')
                .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
                .slice(0, 40)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.tanggal} · {a.judul}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[#092653] dark:text-slate-200">
              Uraian Tugas / Arahan Pimpinan
            </label>
            <input
              type="text"
              required
              value={newJudulTugas}
              onChange={(e) => setNewJudulTugas(e.target.value)}
              placeholder="Contoh: Susun nota dinas tindak lanjut hasil monev KPPN..."
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[#092653] dark:text-slate-200">
                PIC (Penanggung Jawab)
              </label>
              <select
                value={newPicUserId}
                onChange={(e) => {
                  const uidVal = e.target.value;
                  setNewPicUserId(uidVal);
                  const found = activeUsers.find((u) => u.id === uidVal);
                  if (found) setNewUnitId(found.unitId);
                }}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">-- Input nama manual --</option>
                {activeUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama} ({data.units.find((un) => un.id === u.unitId)?.kode ?? '-'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-[#092653] dark:text-slate-200">
                Batas Tenggat
              </label>
              <input
                type="date"
                required
                value={newTenggat}
                onChange={(e) => setNewTenggat(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {!newPicUserId && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-[#092653] dark:text-slate-200">
                  Nama PIC (Manual)
                </label>
                <input
                  type="text"
                  required
                  value={newPicNama}
                  onChange={(e) => setNewPicNama(e.target.value)}
                  placeholder="Nama penanggung jawab"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#092653] dark:text-slate-200">
                  Unit Terkait
                </label>
                <select
                  value={newUnitId}
                  onChange={(e) => setNewUnitId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {data.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block font-semibold text-[#092653] dark:text-slate-200">
              Catatan Tambahan
            </label>
            <textarea
              rows={2}
              value={newCatatan}
              onChange={(e) => setNewCatatan(e.target.value)}
              placeholder="Detail instruksi atau output yang diharapkan..."
              className="w-full rounded-xl border border-[#E5EAF1] p-3 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewActionOpen(false)}
              className="h-9 rounded-xl border border-slate-300 px-3.5 text-xs font-medium dark:border-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
            >
              Simpan Tindak Lanjut
            </button>
          </div>
        </form>
      </ModalShell>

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
          <RecordAgendaView
            initialAgenda={editingAgenda}
            onDone={() => setEditingAgenda(null)}
            onCancel={() => setEditingAgenda(null)}
          />
        )}
      </ModalShell>
    </div>
  );
};
