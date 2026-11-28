import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { ROLE_LABELS } from '../../types/nayaka';
import { ModalShell } from '../common/ModalShell';

export const ServerReauthModal: React.FC = () => {
  const {
    currentUser,
    reauthModalOpen,
    reauthReason,
    closeReauthModal,
    completeServerReauth,
  } = useNayaka();

  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!currentUser || !reauthModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!password) {
      setError('Masukkan password akun Anda.');
      return;
    }
    setBusy(true);
    try {
      const res = await completeServerReauth(password);
      if (!res.ok) {
        setError(res.error || 'Password tidak sesuai.');
        return;
      }
      setPassword('');
      setShowPass(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      isOpen={reauthModalOpen}
      onClose={() => {
        setPassword('');
        setError('');
        closeReauthModal();
      }}
      title="Verifikasi Sesi Login Server"
      subtitle="Diperlukan satu kali agar sinkronisasi ke server & Google Sheets berjalan aman"
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="flex items-center gap-3 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#092653] text-[#D9AA43]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#092653] dark:text-white">
              {currentUser.nama} (@{currentUser.username})
            </p>
            <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
              {ROLE_LABELS[currentUser.role]}
            </p>
          </div>
        </div>

        {reauthReason && (
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {reauthReason}
          </p>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">
            Password Akun
          </label>
          <div className="relative">
            <input
              type={showPass ? 'text' : 'password'}
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password akun..."
              className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white pl-3 pr-10 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={() => setShowPass((s) => !s)}
              aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            Catatan: jika Anda baru saja beralih akun lewat akses cepat atau memuat ulang sesi lama, masukkan sandi akun aktif untuk mengaktifkan sinkronisasi server.
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setPassword('');
              setError('');
              closeReauthModal();
            }}
            className="h-9 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
          >
            <Lock className="h-3.5 w-3.5 text-[#D9AA43]" />
            <span>{busy ? 'Memverifikasi...' : 'Verifikasi & Lanjutkan'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
};
