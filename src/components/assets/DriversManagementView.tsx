import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { Driver } from '../../types/nayaka';
import { canManageDrivers } from '../../utils/rbac';
import { paginateItems, TablePagination } from '../common/TablePagination';

export const DriversManagementView: React.FC = () => {
  const { currentUser, data, saveDriver, deleteDriver, setActiveMenu } = useNayaka();
  const allowed = canManageDrivers(currentUser);

  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [nama, setNama] = useState('');
  const [noHp, setNoHp] = useState('');
  const [status, setStatus] = useState<Driver['status']>('TERSEDIA');
  const [userId, setUserId] = useState('');
  const [driverPage, setDriverPage] = useState(1);

  const {
    pagedItems: pagedDrivers,
    safePage: safeDriverPage,
    totalPages: totalDriverPages,
  } = useMemo(() => paginateItems(data.drivers, driverPage), [data.drivers, driverPage]);

  const reset = () => {
    setEditId(undefined);
    setNama('');
    setNoHp('');
    setStatus('TERSEDIA');
    setUserId('');
  };

  if (!allowed) {
    return (
      <div className="rounded-2xl border border-[#E5EAF1] bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        Hanya Administrator atau Pengelola Kendaraan yang memiliki kewenangan mengelola daftar pengemudi.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Kelola & Rekam Data Pengemudi (Driver)
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Dikelola oleh Administrator & Pengelola Kendaraan Dinas untuk penugasan armada dan WhatsApp Gateway
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveMenu('peminjaman')}
          aria-label="Tutup halaman driver"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveDriver({
              id: editId,
              nama,
              noHp,
              status,
              userId: userId || undefined,
            });
            reset();
          }}
          className="space-y-3 rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#092653] dark:text-white">
              {editId ? 'Edit Data Pengemudi' : 'Rekam Pengemudi Baru'}
            </h2>
            {editId && (
              <button type="button" onClick={reset} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div>
            <label className="mb-1 block font-medium">Nama Lengkap Pengemudi *</label>
            <input
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Slamet Riyadi"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium">Nomor WhatsApp / HP *</label>
            <input
              type="tel"
              required
              value={noHp}
              onChange={(e) => setNoHp(e.target.value)}
              placeholder="0812xxxxxxxx atau 62812xxxxxxxx"
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium">Status Ketersediaan</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as Driver['status'])}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="TERSEDIA">Tersedia</option>
              <option value="BERTUGAS">Bertugas</option>
              <option value="LIBUR">Libur / Izin</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium">Tautkan ke Akun User Pengemudi (Opsional)</label>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">-- Tidak Ditautkan --</option>
              {data.users
                .filter((u) => u.role === 'PENGEMUDI')
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nama} ({u.username})
                  </option>
                ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={reset}
              className="h-10 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#092653] px-4 font-semibold text-white"
            >
              <Plus className="h-4 w-4 text-[#D9AA43]" />
              <span>{editId ? 'Simpan Perubahan' : 'Simpan Driver'}</span>
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                Daftar Pengemudi Terdaftar
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Menampilkan {data.drivers.length} pengemudi (10 item per halaman)
              </p>
            </div>
            <TablePagination
              page={safeDriverPage}
              totalPages={totalDriverPages}
              onPageChange={setDriverPage}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                  <th className="py-2 pr-3 font-medium">Nama Pengemudi</th>
                  <th className="py-2 pr-3 font-medium">No. WhatsApp</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {pagedDrivers.map((d) => (
                <tr key={d.id}>
                  <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">
                    <span className="inline-flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-[#D9AA43]" />
                      {d.nama}
                    </span>
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-600 dark:text-slate-300">{d.noHp}</td>
                  <td className="py-3 pr-3">
                    <span
                      className={`font-semibold ${
                        d.status === 'TERSEDIA'
                          ? 'text-emerald-600'
                          : d.status === 'BERTUGAS'
                          ? 'text-blue-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {d.status}
                    </span>
                  </td>
                  <td className="py-3">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditId(d.id);
                          setNama(d.nama);
                          setNoHp(d.noHp);
                          setStatus(d.status);
                          setUserId(d.userId || '');
                        }}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDriver(d.id)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
