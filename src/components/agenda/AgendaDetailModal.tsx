import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  ListTodo,
  MapPin,
  Pause,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { ActionItemStatus, Agenda } from '../../types/nayaka';
import { evaluateAgendaReadiness } from '../../utils/agendaReadiness';
import { sanitizeExternalUrl } from '../../utils/crypto';
import { addDaysWib, formatTanggalId, todayWib } from '../../utils/dateWib';
import {
  canApproveLeaderProposal,
  canDelegateAgenda,
  canDelegateKakanwilTodayOnDashboard,
  canEditMinutesOrActionItem,
  canModifyAgenda,
  canQuickFlagAgenda,
  canUpdateActionItemStatus,
  isAgendaLedByKakanwil,
} from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { AgendaStatusLabel, LoanStatusLabel, PriorityLabel, ProposalStatusLabel } from '../common/StatusBadge';

interface AgendaDetailModalProps {
  agenda: Agenda | null;
  onClose: () => void;
  onEdit: (agenda: Agenda) => void;
  fromDashboard?: boolean;
}

export const AgendaDetailModal: React.FC<AgendaDetailModalProps> = ({
  agenda,
  onClose,
  onEdit,
  fromDashboard = false,
}) => {
  const {
    currentUser,
    data,
    quickFlagAgenda,
    duplicateAgendaNextDay,
    deleteAgenda,
    decideLeaderProposal,
    delegateAgenda,
    saveAgendaMinutes,
    saveActionItem,
    deleteActionItem,
    pushToast,
  } = useNayaka();

  const liveAgenda = agenda ? data.agendas.find((a) => a.id === agenda.id) ?? agenda : null;

  const [proposalNote, setProposalNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');

  // Delegasi state
  const delegateSectionRef = useRef<HTMLDivElement>(null);
  const [showDelegateForm, setShowDelegateForm] = useState(false);
  const [delegateUserId, setDelegateUserId] = useState('');
  const [delegateCustomName, setDelegateCustomName] = useState('');
  const [delegateNote, setDelegateNote] = useState('');

  // Notulensi & Action Items state
  const [minutesDraft, setMinutesDraft] = useState('');
  const [showAddAction, setShowAddAction] = useState(false);
  const [actionTitle, setActionTitle] = useState('');
  const [actionPicUserId, setActionPicUserId] = useState('');
  const [actionPicNama, setActionPicNama] = useState('');
  const [actionTenggat, setActionTenggat] = useState(() => addDaysWib(todayWib(), 3));

  useEffect(() => {
    setProposalNote('');
    setConfirmDelete(false);
    setDeleteReason('');
    setShowDelegateForm(false);
    setDelegateUserId(liveAgenda?.delegatedToUserId ?? '');
    setDelegateCustomName(liveAgenda?.delegatedToUserId ? '' : liveAgenda?.delegatedToName ?? '');
    setDelegateNote(liveAgenda?.delegationNote ?? '');
    setMinutesDraft(liveAgenda?.notulensi ?? '');
    setShowAddAction(false);
    setActionTitle('');
    setActionPicUserId('');
    setActionPicNama('');
    setActionTenggat(addDaysWib(todayWib(), 3));
  }, [liveAgenda?.id]);

  if (!liveAgenda) return null;

  const activeUsers = data.users.filter((u) => u.status === 'AKTIF' && u.role !== 'TAMU');
  const kepalaBagianUsers = activeUsers.filter((u) => u.role === 'KEPALA_BAGIAN');
  const otherActiveUsers = activeUsers.filter((u) => u.role !== 'KEPALA_BAGIAN');
  const today = todayWib();
  const category = data.categories.find((c) => c.id === liveAgenda.kategoriId);
  const proposingUnit = data.units.find((u) => u.id === liveAgenda.unitId);
  const involvedLeaders = liveAgenda.pimpinanIds
    .map((pid) => data.units.find((u) => u.id === pid)?.namaPimpinan || pid)
    .join(', ');
  const linkedLoan = liveAgenda.linkedLoanId
    ? data.loans.find((l) => l.id === liveAgenda.linkedLoanId)
    : undefined;
  const linkedVehicle = linkedLoan?.vehicleId
    ? data.vehicles.find((v) => v.id === linkedLoan.vehicleId)
    : undefined;
  const linkedDriver = linkedLoan?.driverId
    ? data.drivers.find((d) => d.id === linkedLoan.driverId)
    : undefined;

  const safeMeetingUrl = sanitizeExternalUrl(liveAgenda.tautanMeeting);
  const safeMaterialUrl = sanitizeExternalUrl(liveAgenda.tautanMateri);
  const readiness = evaluateAgendaReadiness(liveAgenda, data.loans);
  const agendaActionItems = data.actionItems.filter((i) => i.agendaId === liveAgenda.id);

  const isKakanwilTodayDashboardModal = Boolean(
    fromDashboard && liveAgenda.tanggal === today && isAgendaLedByKakanwil(liveAgenda)
  );
  const allowDashboardKakanwilDelegate = canDelegateKakanwilTodayOnDashboard(
    currentUser,
    liveAgenda,
    today
  );

  const allowQuickFlag = canQuickFlagAgenda(currentUser, liveAgenda);
  const allowModify = canModifyAgenda(currentUser, liveAgenda);
  const allowProposalDecision =
    canApproveLeaderProposal(currentUser, liveAgenda) && liveAgenda.statusUsulanPimpinan === 'USULAN';
  const allowDelegate = isKakanwilTodayDashboardModal
    ? allowDashboardKakanwilDelegate
    : canDelegateAgenda(currentUser, liveAgenda);
  const allowMinutesEdit = canEditMinutesOrActionItem(currentUser, liveAgenda);

  const handleDuplicate = async () => {
    const res = await duplicateAgendaNextDay(liveAgenda.id);
    if (!res.ok) {
      pushToast({
        title: 'Gagal Duplikasi Agenda',
        message: res.error || 'Terjadi benturan pada hari berikutnya.',
        variant: 'error',
      });
    } else {
      onClose();
    }
  };

  const handleDelete = async () => {
    await deleteAgenda(liveAgenda.id, deleteReason || 'Dihapus melalui detail agenda.');
    setConfirmDelete(false);
    setDeleteReason('');
    onClose();
  };

  const handleOpenDashboardDelegation = () => {
    if (!delegateUserId && kepalaBagianUsers.length > 0) {
      const preferredKabag =
        kepalaBagianUsers.find((u) => u.unitId === liveAgenda.unitId) ||
        kepalaBagianUsers.find((u) => liveAgenda.pimpinanIds.includes(u.unitId)) ||
        kepalaBagianUsers[0];
      if (preferredKabag) {
        setDelegateUserId(preferredKabag.id);
      }
    }
    setShowDelegateForm(true);
    window.setTimeout(() => {
      delegateSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleSaveDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    const picked = activeUsers.find((u) => u.id === delegateUserId);
    const finalName = picked ? picked.nama : delegateCustomName.trim();
    if (!finalName) return;
    await delegateAgenda(liveAgenda.id, {
      delegatedToUserId: picked?.id,
      delegatedToName: finalName,
      delegationNote: delegateNote.trim() || `Mewakili pimpinan (${picked?.jabatan ?? 'Perwakilan'}).`,
    });
    setShowDelegateForm(false);
  };

  const handleAddActionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTitle.trim()) return;
    const picked = activeUsers.find((u) => u.id === actionPicUserId);
    await saveActionItem({
      agendaId: liveAgenda.id,
      judulTugas: actionTitle,
      picUserId: picked?.id,
      picNama: picked ? picked.nama : actionPicNama.trim() || 'Unit Terkait',
      unitId: picked?.unitId ?? liveAgenda.unitId,
      tenggat: actionTenggat,
      status: 'BELUM',
      catatan: '',
    });
    setActionTitle('');
    setActionPicUserId('');
    setActionPicNama('');
    setShowAddAction(false);
  };

  return (
    <ModalShell
      isOpen={!!liveAgenda}
      onClose={onClose}
      title={liveAgenda.judul}
      subtitle={`${formatTanggalId(liveAgenda.tanggal, true)} · ${liveAgenda.waktuMulai}–${liveAgenda.waktuSelesai} WIB`}
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {allowQuickFlag && (
              <>
                <button
                  type="button"
                  onClick={() => quickFlagAgenda(liveAgenda.id, 'SELESAI')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Selesai</span>
                </button>
                <button
                  type="button"
                  onClick={() => quickFlagAgenda(liveAgenda.id, 'DITUNDA')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-medium text-white hover:bg-amber-700"
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>Tunda</span>
                </button>
                <button
                  type="button"
                  onClick={() => quickFlagAgenda(liveAgenda.id, 'DIBATALKAN')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-600 px-3 text-xs font-medium text-white hover:bg-slate-700"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Batal</span>
                </button>
                <button
                  type="button"
                  onClick={() => quickFlagAgenda(liveAgenda.id, 'AKTIF')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isKakanwilTodayDashboardModal && allowDashboardKakanwilDelegate && (
              <button
                type="button"
                onClick={handleOpenDashboardDelegation}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D9AA43] px-3.5 text-xs font-bold text-[#092653] transition-colors hover:bg-[#e4b855]"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Delegasikan</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-lg border border-[#092653] px-3.5 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Tutup
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        {/* Status & Prioritas */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex flex-wrap items-center gap-4">
            <AgendaStatusLabel status={liveAgenda.status} />
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <PriorityLabel priority={liveAgenda.prioritas} status={liveAgenda.status} />
          </div>
          <ProposalStatusLabel status={liveAgenda.statusUsulanPimpinan} />
        </div>

        {/* Indikator Kesiapan Agenda */}
        <div className="rounded-xl border border-[#E5EAF1] p-3.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                readiness.isReady
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {readiness.isReady ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <AlertTriangle className="h-4 w-4" />
              )}
              <span>
                Kesiapan Agenda ({readiness.readyCount}/{readiness.totalCount} · {readiness.statusLabel})
              </span>
            </span>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {readiness.items.map((chk) => (
              <div
                key={chk.key}
                className="rounded-lg bg-[#F8FAFC] px-2.5 py-2 text-xs dark:bg-slate-800/60"
              >
                <p
                  className={`font-semibold ${
                    chk.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {chk.ok ? '✓' : '!'} {chk.label}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#64748B] dark:text-slate-400">
                  {chk.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Metadata Detail */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Tanggal & Jam</p>
            <p className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
              <Calendar className="h-4 w-4 text-[#183D6B] dark:text-[#D9AA43]" />
              <span>{formatTanggalId(liveAgenda.tanggal, true)}</span>
            </p>
            <p className="flex items-center gap-2 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>{liveAgenda.waktuMulai} – {liveAgenda.waktuSelesai} WIB</span>
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Lokasi / Ruangan</p>
            <p className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
              <MapPin className="h-4 w-4 text-[#183D6B] dark:text-[#D9AA43]" />
              <span>{liveAgenda.lokasi}</span>
            </p>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Kategori: {category?.nama ?? '-'} · Pengusul: {proposingUnit?.nama ?? '-'}
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Pejabat Pimpinan Terlibat
          </p>
          <p className="flex items-center gap-2 text-sm font-medium text-[#092653] dark:text-white">
            <UserCheck className="h-4 w-4 shrink-0 text-[#D9AA43]" />
            <span>{involvedLeaders || '-'}</span>
          </p>
        </div>

        {/* Pendelegasian Kehadiran (Mewakili Pimpinan) */}
        {(liveAgenda.delegatedToName || allowDelegate) && (
          <div ref={delegateSectionRef} className="rounded-xl border border-[#E5EAF1] p-3.5 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-[#092653] dark:text-white">
                <Users className="h-4 w-4 text-[#D9AA43]" />
                <span>Pendelegasian Kehadiran (Perwakilan)</span>
              </span>
              {allowDelegate && (
                <button
                  type="button"
                  onClick={() => {
                    if (showDelegateForm) {
                      setShowDelegateForm(false);
                    } else if (isKakanwilTodayDashboardModal) {
                      handleOpenDashboardDelegation();
                    } else {
                      setShowDelegateForm(true);
                    }
                  }}
                  className={
                    isKakanwilTodayDashboardModal && !showDelegateForm
                      ? 'inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#D9AA43] px-3 text-xs font-bold text-[#092653] transition-colors hover:bg-[#e4b855]'
                      : 'text-xs font-semibold text-[#183D6B] hover:underline dark:text-[#D9AA43]'
                  }
                >
                  {showDelegateForm
                    ? 'Tutup'
                    : isKakanwilTodayDashboardModal
                    ? 'Delegasikan'
                    : liveAgenda.delegatedToName
                    ? 'Ubah Perwakilan'
                    : 'Tunjuk Perwakilan'}
                </button>
              )}
            </div>

            {liveAgenda.delegatedToName ? (
              <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-200">
                Diwakilkan kepada: <strong>{liveAgenda.delegatedToName}</strong>
                {liveAgenda.delegationNote ? ` · ${liveAgenda.delegationNote}` : ''}
              </p>
            ) : (
              <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                Dihadiri langsung oleh pimpinan terkait (belum ada disposisi perwakilan).
              </p>
            )}

            {allowDelegate && showDelegateForm && (
              <form onSubmit={handleSaveDelegation} className="mt-3 space-y-2.5 border-t border-[#E5EAF1] pt-3 text-xs dark:border-slate-800">
                {isKakanwilTodayDashboardModal && (
                  <label className="block text-[11px] font-semibold text-[#092653] dark:text-[#D9AA43]">
                    Pilih Kepala Bagian / Bidang Penerima Delegasi *
                  </label>
                )}
                <select
                  value={delegateUserId}
                  onChange={(e) => setDelegateUserId(e.target.value)}
                  required={isKakanwilTodayDashboardModal && kepalaBagianUsers.length > 0}
                  className="h-9 w-full rounded-lg border border-[#E5EAF1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {!isKakanwilTodayDashboardModal || kepalaBagianUsers.length === 0 ? (
                    <option value="">-- Ketik nama perwakilan manual --</option>
                  ) : (
                    <option value="">-- Pilih Kepala Bagian / Bidang --</option>
                  )}
                  {kepalaBagianUsers.length > 0 && (
                    <optgroup label="Kepala Bagian / Bidang (Notifikasi In-App Otomatis)">
                      {kepalaBagianUsers.map((u) => {
                        const unitKode = data.units.find((un) => un.id === u.unitId)?.kode;
                        return (
                          <option key={u.id} value={u.id}>
                            {u.nama} · {u.jabatan}{unitKode ? ` (${unitKode})` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  {!isKakanwilTodayDashboardModal && otherActiveUsers.length > 0 && (
                    <optgroup label="Pejabat / Pegawai Lainnya">
                      {otherActiveUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nama} · {u.jabatan}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {!delegateUserId && (!isKakanwilTodayDashboardModal || kepalaBagianUsers.length === 0) && (
                  <input
                    type="text"
                    required
                    value={delegateCustomName}
                    onChange={(e) => setDelegateCustomName(e.target.value)}
                    placeholder="Nama pejabat/pegawai perwakilan..."
                    className="h-9 w-full rounded-lg border border-[#E5EAF1] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                )}
                <input
                  type="text"
                  value={delegateNote}
                  onChange={(e) => setDelegateNote(e.target.value)}
                  placeholder="Catatan disposisi perwakilan (opsional)..."
                  className="h-9 w-full rounded-lg border border-[#E5EAF1] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {liveAgenda.delegatedToName ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await delegateAgenda(liveAgenda.id, {
                          delegatedToUserId: undefined,
                          delegatedToName: '',
                          delegationNote: '',
                        });
                        setShowDelegateForm(false);
                      }}
                      className="h-8 rounded-lg border border-red-200 px-2.5 text-xs font-medium text-red-600 dark:border-red-900 dark:text-red-400"
                    >
                      Hapus Delegasi
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="submit"
                    className="h-8 rounded-lg bg-[#092653] px-3.5 text-xs font-semibold text-white hover:bg-[#183D6B]"
                  >
                    {isKakanwilTodayDashboardModal ? 'Kirim Delegasi & Notifikasi' : 'Simpan Delegasi'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {liveAgenda.catatanSekretaris && (
          <div className="rounded-xl border border-[#E5EAF1] p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
            <span className="font-semibold text-[#092653] dark:text-white">Catatan Sekretaris: </span>
            {liveAgenda.catatanSekretaris}
          </div>
        )}

        {/* Tautan Virtual & Bahan Rapat */}
        {(safeMeetingUrl || safeMaterialUrl) && (
          <div className="flex flex-wrap gap-2.5">
            {safeMeetingUrl && (
              <a
                href={safeMeetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
              >
                <Video className="h-4 w-4 text-[#D9AA43]" />
                <span>Buka Tautan Virtual Meeting</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {safeMaterialUrl && (
              <a
                href={safeMaterialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#092653] bg-white px-4 text-xs font-semibold text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              >
                <FileText className="h-4 w-4 text-[#D9AA43]" />
                <span>Buka Tautan Bahan Rapat</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Status Fasilitas Mobil Dinas Terhubung */}
        <div className="rounded-xl border border-[#E5EAF1] p-3.5 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#092653] dark:text-white">
              <Car className="h-4 w-4 text-[#D9AA43]" />
              <span>Fasilitas Mobil Dinas Terhubung</span>
            </span>
            {linkedLoan && <LoanStatusLabel status={linkedLoan.status} />}
          </div>
          {linkedLoan ? (
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              Kendaraan: <strong>{linkedVehicle ? `${linkedVehicle.nama} (${linkedVehicle.nopol})` : 'Menunggu alokasi'}</strong>
              {' · '}
              Pengemudi: <strong>{linkedDriver?.nama ?? 'Menunggu penugasan'}</strong>
            </p>
          ) : (
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              {liveAgenda.butuhMobilDinas
                ? 'Membutuhkan mobil dinas (belum terhubung ke nomor peminjaman).'
                : 'Agenda ini tidak memerlukan alokasi kendaraan dinas.'}
            </p>
          )}
        </div>

        {/* Notulensi & Tindak Lanjut Rapat */}
        <div className="space-y-3 rounded-xl border border-[#E5EAF1] p-3.5 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#092653] dark:text-white">
              <ClipboardList className="h-4 w-4 text-[#D9AA43]" />
              <span>Notulensi & Tindak Lanjut Rapat</span>
            </span>
            {allowMinutesEdit && (
              <button
                type="button"
                onClick={() => setShowAddAction((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#183D6B] hover:underline dark:text-[#D9AA43]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Tindak Lanjut</span>
              </button>
            )}
          </div>

          {allowMinutesEdit ? (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={minutesDraft}
                onChange={(e) => setMinutesDraft(e.target.value)}
                placeholder="Catat poin keputusan atau arahan pimpinan hasil rapat..."
                className="w-full rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-2.5 text-xs outline-none focus:border-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => saveAgendaMinutes(liveAgenda.id, minutesDraft)}
                  className="h-8 rounded-lg bg-[#092653] px-3 text-xs font-semibold text-white hover:bg-[#183D6B]"
                >
                  Simpan Notulensi
                </button>
              </div>
            </div>
          ) : liveAgenda.notulensi ? (
            <p className="whitespace-pre-line rounded-lg bg-[#F8FAFC] p-2.5 text-xs leading-relaxed text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              {liveAgenda.notulensi}
            </p>
          ) : (
            <p className="text-xs text-[#64748B] dark:text-slate-400">Belum ada notulensi rapat.</p>
          )}

          {showAddAction && allowMinutesEdit && (
            <form
              onSubmit={handleAddActionItem}
              className="space-y-2 rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/60"
            >
              <input
                type="text"
                required
                value={actionTitle}
                onChange={(e) => setActionTitle(e.target.value)}
                placeholder="Uraian tugas tindak lanjut rapat..."
                className="h-8 w-full rounded-lg border border-[#E5EAF1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={actionPicUserId}
                  onChange={(e) => setActionPicUserId(e.target.value)}
                  className="h-8 rounded-lg border border-[#E5EAF1] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">-- Ketik PIC manual --</option>
                  {activeUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nama}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={actionTenggat}
                  onChange={(e) => setActionTenggat(e.target.value)}
                  className="h-8 rounded-lg border border-[#E5EAF1] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              {!actionPicUserId && (
                <input
                  type="text"
                  required
                  value={actionPicNama}
                  onChange={(e) => setActionPicNama(e.target.value)}
                  placeholder="Nama PIC penanggung jawab"
                  className="h-8 w-full rounded-lg border border-[#E5EAF1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              )}
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddAction(false)}
                  className="h-8 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-8 rounded-lg bg-[#092653] px-3 text-xs font-semibold text-white"
                >
                  Simpan Tugas
                </button>
              </div>
            </form>
          )}

          {agendaActionItems.length > 0 && (
            <div className="space-y-1.5 border-t border-[#E5EAF1] pt-2 dark:border-slate-800">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                <ListTodo className="h-3.5 w-3.5" />
                <span>Daftar Tindak Lanjut ({agendaActionItems.length})</span>
              </p>
              {agendaActionItems.map((item) => {
                const canUpdate = canUpdateActionItemStatus(currentUser, item, liveAgenda);
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-2.5 py-2 text-xs dark:bg-slate-800/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 dark:text-white">{item.judulTugas}</p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        PIC: {item.picNama} · Tenggat: <span className="font-mono">{item.tenggat}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {canUpdate ? (
                        <select
                          value={item.status}
                          onChange={(e) =>
                            saveActionItem({ ...item, status: e.target.value as ActionItemStatus })
                          }
                          className="h-7 rounded-md border border-[#E5EAF1] bg-white px-2 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="BELUM">Belum</option>
                          <option value="PROSES">Proses</option>
                          <option value="SELESAI">Selesai</option>
                        </select>
                      ) : (
                        <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {item.status}
                        </span>
                      )}
                      {allowMinutesEdit && (
                        <button
                          type="button"
                          onClick={() => deleteActionItem(item.id)}
                          title="Hapus item"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-red-600 hover:bg-red-50 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Panel Persetujuan Usulan Kehadiran Pimpinan (untuk Sekretaris Kanwil / Kepala Kanwil) */}
        {allowProposalDecision && (
          <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/30">
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">
              Penilaian Usulan Kehadiran Pimpinan
            </p>
            <input
              type="text"
              value={proposalNote}
              onChange={(e) => setProposalNote(e.target.value)}
              placeholder="Catatan persetujuan / alasan penolakan atau revisi..."
              className="h-9 w-full rounded-lg border border-amber-200 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await decideLeaderProposal(liveAgenda.id, 'DISETUJUI', proposalNote || 'Disetujui hadir.');
                  onClose();
                }}
                className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Setujui Kehadiran
              </button>
              <button
                type="button"
                onClick={async () => {
                  await decideLeaderProposal(liveAgenda.id, 'REVISI', proposalNote || 'Mohon lengkapi bahan paparan.');
                  onClose();
                }}
                className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Kembalikan (Revisi)
              </button>
              <button
                type="button"
                onClick={async () => {
                  await decideLeaderProposal(liveAgenda.id, 'DITOLAK', proposalNote || 'Jadwal pimpinan padat.');
                  onClose();
                }}
                className="h-8 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
              >
                Tolak Usulan
              </button>
            </div>
          </div>
        )}

        {/* Aksi Modifikasi Sekretaris / Admin */}
        {allowModify && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onEdit(liveAgenda)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit Agenda</span>
              </button>
              <button
                type="button"
                onClick={handleDuplicate}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF1] bg-white px-3 text-xs font-medium text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Duplikasi ke Hari Berikutnya</span>
              </button>
            </div>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus</span>
              </button>
            ) : (
              <div className="flex w-full items-center gap-2 pt-2">
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Alasan penghapusan (dicatat di Audit Log)"
                  className="h-9 flex-1 rounded-lg border border-red-200 px-3 text-xs dark:border-red-900 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={handleDelete}
                  className="h-9 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white"
                >
                  Konfirmasi Hapus
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-9 rounded-lg border border-slate-300 px-3 text-xs"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
};
