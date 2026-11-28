import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  PauseCircle,
  XCircle,
} from 'lucide-react';
import { AgendaPriority, AgendaStatus, LeaderProposalStatus, LoanStatus } from '../../types/nayaka';

export const AgendaStatusLabel: React.FC<{ status: AgendaStatus }> = ({ status }) => {
  switch (status) {
    case 'AKTIF':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>Aktif</span>
        </span>
      );
    case 'SELESAI':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Selesai</span>
        </span>
      );
    case 'DITUNDA':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          <PauseCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Ditunda</span>
        </span>
      );
    case 'DIBATALKAN':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Dibatalkan</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>{status || 'Aktif'}</span>
        </span>
      );
  }
};

export const PriorityLabel: React.FC<{ priority: AgendaPriority; status?: AgendaStatus }> = ({
  priority,
  status,
}) => {
  if (status === 'DIBATALKAN') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="h-2 w-2 rounded-xs bg-slate-400" />
        <span>Dibatalkan</span>
      </span>
    );
  }
  switch (priority) {
    case 'TINGGI':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
          <span className="h-2 w-2 rounded-xs bg-red-600" />
          <span>Prioritas Tinggi (Wajib Kakanwil)</span>
        </span>
      );
    case 'SEDANG':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          <span className="h-2 w-2 rounded-xs bg-amber-500" />
          <span>Sedang (Dapat Diwakilkan)</span>
        </span>
      );
    case 'RENDAH':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <span className="h-2 w-2 rounded-xs bg-emerald-600" />
          <span>Rendah (Internal / Reguler)</span>
        </span>
      );
  }
};

export const LoanStatusLabel: React.FC<{ status: LoanStatus }> = ({ status }) => {
  switch (status) {
    case 'MENUNGGU':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>Menunggu Persetujuan</span>
        </span>
      );
    case 'DISETUJUI':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Disetujui</span>
        </span>
      );
    case 'BERJALAN':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>Sedang Berjalan</span>
        </span>
      );
    case 'SELESAI':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Selesai</span>
        </span>
      );
    case 'DITOLAK':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Ditolak</span>
        </span>
      );
    case 'DIBATALKAN':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Dibatalkan</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>{status || 'Menunggu'}</span>
        </span>
      );
  }
};

export const ProposalStatusLabel: React.FC<{ status: LeaderProposalStatus }> = ({ status }) => {
  if (!status || status === 'TIDAK_PERLU') return null;
  const map: Record<Exclude<LeaderProposalStatus, 'TIDAK_PERLU'>, { text: string; cls: string }> = {
    USULAN: { text: 'Usulan Kehadiran Menunggu', cls: 'text-amber-700 dark:text-amber-400' },
    DISETUJUI: { text: 'Kehadiran Pimpinan Disetujui', cls: 'text-emerald-700 dark:text-emerald-400' },
    DITOLAK: { text: 'Usulan Kehadiran Ditolak', cls: 'text-red-700 dark:text-red-400' },
    REVISI: { text: 'Perlu Perbaikan Usulan', cls: 'text-blue-700 dark:text-blue-400' },
  };
  const cfg = map[status];
  if (!cfg) return null;
  return <span className={`text-xs font-medium ${cfg.cls}`}>{cfg.text}</span>;
};
