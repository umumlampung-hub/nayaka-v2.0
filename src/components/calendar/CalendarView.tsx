import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, List, Plane, Plus } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { Agenda, AgendaPriority } from '../../types/nayaka';
import {
  formatBulanTahunId,
  formatTanggalId,
  getMonthCalendarDays,
  getMonthPrefix,
  todayWib,
} from '../../utils/dateWib';
import { canApproveAvailability, canCreateAgenda, isGuest } from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { AgendaStatusLabel, PriorityLabel } from '../common/StatusBadge';
import { paginateItems, TablePagination } from '../common/TablePagination';
import { AgendaDetailModal } from '../agenda/AgendaDetailModal';
import { RecordAgendaView } from '../agenda/RecordAgendaView';
import { AvailabilityCalendarView } from './AvailabilityCalendarView';

export const CalendarView: React.FC = () => {
  const { currentUser, data, globalSearch } = useNayaka();
  const today = todayWib();

  const [workspaceTab, setWorkspaceTab] = useState<'AGENDA' | 'KETERSEDIAAN'>(() =>
    currentUser?.role === 'PENGELOLA_DINAS_LUAR' ? 'KETERSEDIAAN' : 'AGENDA'
  );
  useEffect(() => {
    if (currentUser?.role === 'PENGELOLA_DINAS_LUAR') {
      setWorkspaceTab('KETERSEDIAAN');
    }
  }, [currentUser?.id, currentUser?.role]);
  const [viewMode, setViewMode] = useState<'GRID' | 'LIST'>('GRID');
  const [selectedMonth, setSelectedMonth] = useState(getMonthPrefix(today)); // YYYY-MM
  const [leaderFilter, setLeaderFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | AgendaPriority | 'DIBATALKAN'>('ALL');

  const [selectedAgenda, setSelectedAgenda] = useState<Agenda | null>(null);
  const [editingAgenda, setEditingAgenda] = useState<Agenda | null>(null);
  const [createForDate, setCreateForDate] = useState<string | null>(null);
  const [listPage, setListPage] = useState(1);

  const [year, monthNum] = selectedMonth.split('-').map(Number);
  const gridCells = useMemo(() => getMonthCalendarDays(year, monthNum - 1), [year, monthNum]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, monthNum - 1 + delta, 1));
    setSelectedMonth(dt.toISOString().slice(0, 7));
  };

  const filteredAgendas = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return data.agendas
      .filter((a) => {
        if (viewMode === 'LIST' && !a.tanggal.startsWith(selectedMonth)) return false;
        if (leaderFilter !== 'ALL' && !a.pimpinanIds.includes(leaderFilter)) return false;
        if (priorityFilter === 'DIBATALKAN') {
          if (a.status !== 'DIBATALKAN') return false;
        } else if (priorityFilter !== 'ALL') {
          if (a.status === 'DIBATALKAN' || a.prioritas !== priorityFilter) return false;
        }
        if (q) {
          return (
            a.judul.toLowerCase().includes(q) ||
            a.lokasi.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) =>
        a.tanggal === b.tanggal
          ? a.waktuMulai.localeCompare(b.waktuMulai)
          : a.tanggal.localeCompare(b.tanggal)
      );
  }, [data.agendas, globalSearch, leaderFilter, priorityFilter, selectedMonth, viewMode]);

  useEffect(() => {
    setListPage(1);
  }, [globalSearch, leaderFilter, priorityFilter, selectedMonth, viewMode]);

  const {
    pagedItems: pagedAgendas,
    safePage: safeListPage,
    totalPages: totalListPages,
  } = useMemo(() => paginateItems(filteredAgendas, listPage), [filteredAgendas, listPage]);

  const priorityChipClass = (a: Agenda) => {
    if (a.status === 'DIBATALKAN') {
      return 'border-slate-300 bg-slate-100 text-slate-600 line-through dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400';
    }
    if (a.prioritas === 'TINGGI') {
      return 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300';
    }
    if (a.prioritas === 'SEDANG') {
      return 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300';
    }
    return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300';
  };

  const pendingAvailabilityCount = useMemo(() => {
    if (!currentUser || isGuest(currentUser)) return 0;
    return data.availabilities.filter(
      (av) => av.status === 'MENUNGGU' && canApproveAvailability(currentUser, av)
    ).length;
  }, [currentUser, data.availabilities]);

  return (
    <div className="space-y-5">
      {/* Switcher Workspace Kalender */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5EAF1] bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setWorkspaceTab('AGENDA')}
          className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors ${
            workspaceTab === 'AGENDA'
              ? 'bg-[#092653] text-white'
              : 'text-slate-600 hover:bg-[#F3F5F9] dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <CalendarDays className="h-4 w-4 text-[#D9AA43]" />
          <span>1. Kalender Agenda Pimpinan</span>
        </button>
        <button
          type="button"
          onClick={() => setWorkspaceTab('KETERSEDIAAN')}
          className={`inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors ${
            workspaceTab === 'KETERSEDIAAN'
              ? 'bg-[#092653] text-white'
              : 'text-slate-600 hover:bg-[#F3F5F9] dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Plane className="h-4 w-4 text-[#D9AA43]" />
          <span>2. Ketersediaan, Dinas Luar &amp; Cuti</span>
          {pendingAvailabilityCount > 0 && (
            <span className="font-mono tabular-nums text-[11px] font-bold text-[#D9AA43]">
              ({pendingAvailabilityCount})
            </span>
          )}
        </button>
      </div>

      {workspaceTab === 'KETERSEDIAAN' ? (
        <AvailabilityCalendarView />
      ) : (
        <>
      {/* Toolbar Kalender & Multi-Filter */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Kalender Pimpinan Terpadu
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Pantau jadwal Kepala Kanwil & Kepala Bagian/Bidang · {formatBulanTahunId(selectedMonth)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Navigasi Bulan Cepat */}
          <div className="flex items-center rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Bulan sebelumnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              className="bg-transparent px-2 font-mono text-xs font-semibold text-[#092653] outline-none dark:text-white"
            />
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Bulan berikutnya"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white dark:hover:bg-slate-700"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth(getMonthPrefix(today))}
              className="ml-1 rounded-lg bg-[#092653] px-2.5 py-1 text-xs font-medium text-white"
            >
              Hari Ini
            </button>
          </div>

          {/* Filter Nama Pimpinan */}
          <select
            value={leaderFilter}
            onChange={(e) => setLeaderFilter(e.target.value)}
            className="h-10 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">Semua Pimpinan</option>
            {data.units
              .filter((u) => u.isActive)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nama} ({u.namaPimpinan})
                </option>
              ))}
          </select>

          {/* Filter Tingkat Prioritas */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as typeof priorityFilter)}
            className="h-10 rounded-xl border border-[#E5EAF1] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="ALL">Semua Prioritas</option>
            <option value="TINGGI">Merah · Prioritas Tinggi</option>
            <option value="SEDANG">Biru · Prioritas Sedang</option>
            <option value="RENDAH">Hijau · Prioritas Rendah</option>
            <option value="DIBATALKAN">Abu-abu · Dibatalkan</option>
          </select>

          {/* Toggle Dual View: Grid vs List */}
          <div className="flex rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
                viewMode === 'GRID'
                  ? 'bg-[#092653] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
                viewMode === 'LIST'
                  ? 'bg-[#092653] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Tabel</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mode Kalender Grid Bulanan */}
      {viewMode === 'GRID' ? (
        <div className="overflow-x-auto rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="min-w-[780px]">
            <div className="grid grid-cols-7 border-b border-[#E5EAF1] pb-2 text-center text-xs font-semibold text-[#64748B] dark:border-slate-800 dark:text-slate-400">
              {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((h) => (
                <div key={h}>{h}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-[#E5EAF1] border-b border-l border-r border-[#E5EAF1] dark:divide-slate-800 dark:border-slate-800">
              {gridCells.map((cell) => {
                const dayEvents = filteredAgendas.filter((a) => a.tanggal === cell.dateStr);
                const isToday = cell.dateStr === today;
                return (
                  <div
                    key={cell.dateStr}
                    className={`min-h-[118px] p-2 ${
                      cell.inCurrentMonth
                        ? 'bg-white dark:bg-slate-900'
                        : 'bg-[#F8FAFC] opacity-60 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs tabular-nums ${
                          isToday
                            ? 'bg-[#092653] font-bold text-[#D9AA43]'
                            : 'font-medium text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {Number(cell.dateStr.slice(8, 10))}
                      </span>
                      {canCreateAgenda(currentUser) && (
                        <button
                          type="button"
                          onClick={() => setCreateForDate(cell.dateStr)}
                          title={`Rekam agenda pada ${cell.dateStr}`}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-[#092653] dark:hover:bg-slate-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedAgenda(ev)}
                          className={`block w-full truncate rounded-md border px-1.5 py-1 text-left text-[11px] font-medium transition hover:opacity-85 ${priorityChipClass(
                            ev
                          )}`}
                        >
                          <span className="font-mono">{ev.waktuMulai}</span> {ev.judul}
                        </button>
                      ))}
                      {dayEvents.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setSelectedAgenda(dayEvents[3])}
                          className="text-[10px] font-semibold text-[#183D6B] hover:underline dark:text-[#D9AA43]"
                        >
                          +{dayEvents.length - 3} kegiatan lagi
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Mode Tabel Daftar */
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                Daftar Agenda ({formatBulanTahunId(selectedMonth)})
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Menampilkan {filteredAgendas.length} jadwal agenda (10 item per halaman)
              </p>
            </div>
            <TablePagination
              page={safeListPage}
              totalPages={totalListPages}
              onPageChange={setListPage}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Tanggal</th>
                  <th className="py-2.5 pr-4 font-medium">Jam (WIB)</th>
                  <th className="py-2.5 pr-4 font-medium">Agenda</th>
                  <th className="py-2.5 pr-4 font-medium">Pimpinan</th>
                  <th className="py-2.5 pr-4 font-medium">Lokasi</th>
                  <th className="py-2.5 pr-4 font-medium">Prioritas</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {pagedAgendas.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Tidak ada agenda sesuai filter pada bulan ini.
                    </td>
                  </tr>
                ) : (
                  pagedAgendas.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setSelectedAgenda(a)}
                    className="cursor-pointer odd:bg-white even:bg-[#F8FAFC] hover:bg-[#EEF2F8] dark:odd:bg-slate-900 dark:even:bg-slate-900/60 dark:hover:bg-slate-800"
                  >
                    <td className="py-3 pr-4 font-mono tabular-nums font-medium">
                      {formatTanggalId(a.tanggal)}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums">
                      {a.waktuMulai}–{a.waktuSelesai}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#092653] dark:text-white">
                      {a.judul}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                      {a.pimpinanIds
                        .map((id) => data.units.find((u) => u.id === id)?.kode ?? id)
                        .join(', ')}
                    </td>
                    <td className="py-3 pr-4 text-[#64748B] dark:text-slate-400">{a.lokasi}</td>
                    <td className="py-3 pr-4">
                      <PriorityLabel priority={a.prioritas} status={a.status} />
                    </td>
                    <td className="py-3">
                      <AgendaStatusLabel status={a.status} />
                    </td>
                  </tr>
                ))
              )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AgendaDetailModal
        agenda={selectedAgenda}
        onClose={() => setSelectedAgenda(null)}
        onEdit={(ag) => {
          setSelectedAgenda(null);
          setEditingAgenda(ag);
        }}
      />

      <ModalShell
        isOpen={!!editingAgenda || !!createForDate}
        onClose={() => {
          setEditingAgenda(null);
          setCreateForDate(null);
        }}
        title={editingAgenda ? 'Edit Agenda' : 'Rekam Agenda Baru'}
        maxWidthClass="max-w-4xl"
      >
        <RecordAgendaView
          initialAgenda={editingAgenda}
          initialDate={createForDate || undefined}
          onDone={() => {
            setEditingAgenda(null);
            setCreateForDate(null);
          }}
          onCancel={() => {
            setEditingAgenda(null);
            setCreateForDate(null);
          }}
        />
      </ModalShell>
        </>
      )}
    </div>
  );
};
