import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { ROLE_LABELS } from '../../types/nayaka';
import { ModalShell } from '../common/ModalShell';

type AuthMode = 'LOGIN' | 'REGISTER' | 'FORGOT';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: AuthMode;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'LOGIN',
}) => {
  const {
    data,
    login,
    quickSwitchUser,
    registerUser,
    requestPasswordReset,
    confirmPasswordReset,
  } = useNayaka();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('Nayaka2027!');
  const [showPass, setShowPass] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Register fields
  const [regNama, setRegNama] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regUnitId, setRegUnitId] = useState('');
  const [regJabatan, setRegJabatan] = useState('');
  const [regNoHp, setRegNoHp] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhoto, setRegPhoto] = useState<File | null>(null);
  const [regPhotoPreview, setRegPhotoPreview] = useState('');

  // Forgot password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [issuedSecretCode, setIssuedSecretCode] = useState('');
  const [inputSecretCode, setInputSecretCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setAuthError('');
    setAuthSuccess('');
    setBusy(false);
    setShowPass(false);
    setForgotStep(1);
    const defaultUnit =
      data.units.find((u) => u.isActive && u.id === 'unit-umum')?.id ??
      data.units.find((u) => u.isActive)?.id ??
      data.units[0]?.id ??
      'unit-umum';
    setRegUnitId(defaultUnit);
  }, [data.units, initialMode, isOpen]);

  const activeUsers = data.users.filter((u) => u.status === 'AKTIF');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setBusy(true);
    try {
      const res = await login(username, password);
      if (!res.ok) {
        setAuthError(res.error || 'Gagal masuk.');
      } else {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setBusy(true);
    try {
      const res = await registerUser({
        nama: regNama,
        username: regUsername,
        email: regEmail,
        unitId: regUnitId,
        jabatan: regJabatan,
        noHp: regNoHp,
        password: regPassword,
        fotoFile: regPhoto,
      });
      if (!res.ok) {
        setAuthError(res.error || 'Registrasi gagal.');
      } else {
        setAuthSuccess(
          'Pendaftaran terkirim! Akun Anda dapat digunakan setelah disetujui oleh Administrator.'
        );
        setRegNama('');
        setRegUsername('');
        setRegEmail('');
        setRegJabatan('');
        setRegNoHp('');
        setRegPassword('');
        setRegPhoto(null);
        setRegPhotoPreview('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setBusy(true);
    try {
      const res = await requestPasswordReset(forgotEmail);
      if (!res.ok) {
        setAuthError(res.error || 'Email tidak terdaftar.');
      } else {
        setIssuedSecretCode(res.code || '');
        setForgotStep(2);
        setAuthSuccess('Kode rahasia reset password telah diterbitkan untuk akun Anda.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setBusy(true);
    try {
      const res = await confirmPasswordReset(forgotEmail, inputSecretCode, newPassword);
      if (!res.ok) {
        setAuthError(res.error || 'Reset password gagal.');
      } else {
        setAuthSuccess(
          'Password berhasil diperbarui! Silakan login menggunakan password baru.'
        );
        setMode('LOGIN');
        setForgotStep(1);
        setIssuedSecretCode('');
        setInputSecretCode('');
        setNewPassword('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRegPhoto(file);
    const reader = new FileReader();
    reader.onload = () => setRegPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Login & Daftar Akun NAYAKA"
      subtitle="Kanwil DJPb Provinsi Lampung · Masuk sesuai peran atau ajukan akun baru"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Tab Switcher */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('LOGIN');
              setAuthError('');
              setAuthSuccess('');
            }}
            className={`h-9 rounded-lg px-2 text-xs font-semibold transition-colors ${
              mode === 'LOGIN'
                ? 'bg-[#092653] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('REGISTER');
              setAuthError('');
              setAuthSuccess('');
            }}
            className={`h-9 rounded-lg px-2 text-xs font-semibold transition-colors ${
              mode === 'REGISTER'
                ? 'bg-[#092653] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Daftar Akun
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('FORGOT');
              setAuthError('');
              setAuthSuccess('');
            }}
            className={`h-9 rounded-lg px-2 text-xs font-semibold transition-colors ${
              mode === 'FORGOT'
                ? 'bg-[#092653] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Lupa Password
          </button>
        </div>

        {authError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {authError}
          </div>
        )}

        {authSuccess && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{authSuccess}</span>
          </div>
        )}

        {mode === 'LOGIN' && (
          <div className="space-y-4">
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Username atau Email Kedinasan
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="contoh: admin atau sekretaris.kanwil"
                  className="h-11 w-full rounded-xl border border-[#E5EAF1] bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="h-11 w-full rounded-xl border border-[#E5EAF1] bg-white pl-3.5 pr-10 text-sm text-slate-900 outline-none focus:border-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((p) => !p)}
                    className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center text-slate-400 hover:text-slate-700"
                    aria-label="Tampilkan atau sembunyikan password"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-11 rounded-xl border border-[#E5EAF1] px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#092653] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#183D6B] disabled:opacity-60"
                >
                  <span>{busy ? 'Memverifikasi...' : 'Masuk ke NAYAKA'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Quick Role Switcher untuk pengujian lintas peran */}
            {activeUsers.length > 0 && (
              <div className="border-t border-[#E5EAF1] pt-4 dark:border-slate-800">
                <p className="mb-2.5 text-xs font-semibold text-[#092653] dark:text-slate-200">
                  Akses Cepat Uji Peran (Sandi bawaan:{' '}
                  <span className="font-mono">Nayaka2027!</span>)
                </p>
                <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {activeUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setAuthError('');
                        setAuthSuccess('');
                        setBusy(true);
                        try {
                          const res = await quickSwitchUser(u.id);
                          if (res.ok) {
                            onClose();
                          } else {
                            if (res.username) setUsername(res.username);
                            setAuthError(res.error || 'Gagal beralih akun.');
                          }
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="flex items-center justify-between rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] px-3 py-2 text-left transition-colors hover:border-[#092653] hover:bg-white dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-[#D9AA43]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#092653] dark:text-white">
                          {u.nama}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
                          {ROLE_LABELS[u.role]}
                          {u.role === 'PENGELOLA_ASET' ? ` (${u.kewenanganAset})` : ''}
                        </p>
                      </div>
                      <ArrowRight className="ml-2 h-3.5 w-3.5 shrink-0 text-[#D9AA43]" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {mode === 'REGISTER' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={regNama}
                  onChange={(e) => setRegNama(e.target.value)}
                  placeholder="Nama beserta gelar"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Username *
                </label>
                <input
                  type="text"
                  required
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  placeholder="contoh: andi.ppa1"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Kedinasan *
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="nama@djpb.kemenkeu.go.id"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Bagian / Bidang *
                </label>
                <select
                  value={regUnitId}
                  onChange={(e) => setRegUnitId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {data.units
                    .filter((u) => u.isActive)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nama}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Jabatan
                </label>
                <input
                  type="text"
                  value={regJabatan}
                  onChange={(e) => setRegJabatan(e.target.value)}
                  placeholder="Pelaksana / PTPN"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  No. WhatsApp
                </label>
                <input
                  type="tel"
                  value={regNoHp}
                  onChange={(e) => setRegNoHp(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password (min. 6 karakter) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="••••••"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Foto Profil (Opsional)
                </label>
                <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] px-3 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  {regPhotoPreview ? (
                    <img
                      src={regPhotoPreview}
                      alt="Pratinjau foto"
                      className="h-6 w-6 rounded-full object-cover"
                    />
                  ) : (
                    <Upload className="h-4 w-4 text-[#D9AA43]" />
                  )}
                  <span className="truncate">
                    {regPhoto ? regPhoto.name : 'Pilih foto profil...'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-xl border border-[#092653] px-4 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                <span>{busy ? 'Mengirim...' : 'Ajukan Pendaftaran'}</span>
              </button>
            </div>
          </form>
        )}

        {mode === 'FORGOT' && (
          <div className="space-y-4">
            {forgotStep === 1 ? (
              <form onSubmit={handleRequestCode} className="space-y-3">
                <p className="text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
                  Masukkan alamat email yang telah didaftarkan sebelumnya untuk menerima kode rahasia
                  aktivasi pembaruan password.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email Terdaftar *
                  </label>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="contoh: pegawai.skki@djpb.kemenkeu.go.id"
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setMode('LOGIN')}
                    className="h-10 rounded-xl border border-[#092653] px-4 text-xs font-semibold text-[#092653] dark:border-slate-600 dark:text-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>Kirim Kode Rahasia</span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3">
                {issuedSecretCode && (
                  <div className="rounded-xl border border-[#D9AA43]/40 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    Kode Rahasia Verifikasi Anda:{' '}
                    <span className="font-mono text-sm font-bold tracking-widest">
                      {issuedSecretCode}
                    </span>
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Kode Rahasia (6 Digit) *
                  </label>
                  <input
                    type="text"
                    required
                    value={inputSecretCode}
                    onChange={(e) => setInputSecretCode(e.target.value)}
                    placeholder="Masukkan 6 digit kode rahasia"
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password Baru *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep(1);
                      setMode('LOGIN');
                    }}
                    className="h-10 rounded-xl border border-[#092653] px-4 text-xs font-semibold text-[#092653] dark:border-slate-600 dark:text-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-10 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B]"
                  >
                    Simpan Password Baru
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
};
