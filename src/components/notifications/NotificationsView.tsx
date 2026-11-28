import React, { useMemo, useState } from 'react';
import { ArrowRight, Bell, CheckCheck } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';

export const NotificationsView: React.FC = () => {
  const { currentUser, data, markNotificationRead, markAllNotificationsRead, setActiveMenu } =
    useNayaka();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');

  const items = useMemo(() => {
    return data.notifications.filter((n) => {
      const relevant =
        currentUser?.role === 'ADMIN' ||
        n.targetUserId === currentUser?.id ||
        n.targetRole === currentUser?.role ||
        n.targetRole === 'ALL';
      if (!relevant) return false;
      if (filter === 'UNREAD' && n.isRead) return false;
      return true;
    });
  }, [currentUser, data.notifications, filter]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Pusat Notifikasi In-App
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Notifikasi agenda baru, usulan kehadiran pimpinan, benturan jadwal, dan peminjaman aset
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                filter === 'ALL' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setFilter('UNREAD')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                filter === 'UNREAD' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Belum Dibaca
            </button>
          </div>
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#092653] px-3 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200"
          >
            <CheckCheck className="h-4 w-4" />
            <span>Tandai Semua Dibaca</span>
          </button>
        </div>
      </div>

      <div className="divide-y divide-[#E5EAF1] rounded-2xl border border-[#E5EAF1] bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Tidak ada notifikasi pada tampilan ini.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                !n.isRead ? 'bg-blue-50/40 dark:bg-slate-800/40' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    n.tipe === 'BENTROK'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-[#F3F5F9] text-[#092653] dark:bg-slate-800 dark:text-[#D9AA43]'
                  }`}
                >
                  <Bell className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#092653] dark:text-white">
                    {n.judul}{' '}
                    {!n.isRead && (
                      <span className="ml-1.5 text-[11px] font-bold text-[#D9AA43]">· Baru</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-300">{n.pesan}</p>
                  <p className="mt-1 font-mono text-[10px] text-slate-400">
                    {n.createdAt.slice(0, 16).replace('T', ' ')} · {n.tipe}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await markNotificationRead(n.id);
                  setActiveMenu(n.targetTab);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white hover:bg-[#183D6B]"
              >
                <span>Buka Halaman</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#D9AA43]" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
