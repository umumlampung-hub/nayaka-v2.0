import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { ROLE_LABELS } from '../../types/nayaka';

type AuthMode = 'LOGIN' | 'REGISTER' | 'FORGOT';

export const SplashLoader: React.FC = () => (
  <div className="pt-safe pb-safe fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#092653] px-6 text-white">
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <img
          src="/logo-nayaka.png"
          alt="Logo NAYAKA"
          className="h-full w-full object-contain drop-shadow-2xl"
        />
      </div>
      <div className="text-center">
        <h1 className="font-display text-2xl font-bold tracking-wider text-white">NAYAKA</h1>
        <p className="mt-1 text-xs text-slate-300">
          Sistem Manajemen Agenda Pimpinan & Peminjaman Aset Terpadu
        </p>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-[#D9AA43]" />
        </div>
      </div>
      <p className="text-xs text-slate-400">Menghubungkan ke server &amp; Google Sheets...</p>
    </div>

    <footer className="absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-0 right-0 text-center text-xs text-slate-300">
      <p className="font-medium">Kantor Wilayah DJPb Provinsi Lampung</p>
      <p className="mt-0.5 text-slate-400">Copyright@2027-Nayaka v2.0</p>
    </footer>
  </div>
);

export const StartScreen: React.FC = () => {
  const {
    data,
    isDark,
    toggleTheme,
    login,
    enterAsGuest,
    quickSwitchUser,
    registerUser,
    requestPasswordReset,
    confirmPasswordReset,
  } = useNayaka();

  const [mode, setMode] = useState<AuthMode>('LOGIN');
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
  const [regUnitId, setRegUnitId] = useState(data.units[1]?.id || 'unit-umum');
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

  const activeUsers = data.users.filter((u) => u.status === 'AKTIF');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setBusy(true);
    try {
      const res = await login(username, password);
      if (!res.ok) setAuthError(res.error || 'Gagal masuk.');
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
        setAuthSuccess('Pendaftaran terkirim! Akun Anda dapat digunakan setelah disetujui oleh Administrator.');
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
        setAuthSuccess('Password berhasil diperbarui! Silakan login menggunakan password baru.');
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
    <div className="pt-safe pb-safe relative flex min-h-screen flex-col justify-between bg-[#F3F5F9] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top utility bar */}
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 shrink-0">
            <img
              src="/logo-nayaka.png"
              alt="NAYAKA"
              className="h-full w-full object-contain"
            />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#092653] dark:text-white">
            NAYAKA
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EAF1] bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          >
            {isDark ? <Sun className="h-4 w-4 text-[#D9AA43]" /> : <Moon className="h-4 w-4 text-[#092653]" />}
          </button>
        </div>
      </div>

      {/* Main Split Content */}
      <main className="mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-center gap-8 px-5 py-8 lg:grid-cols-12">
        {/* Left Brand Showcase */}
        <section className="space-y-6 lg:col-span-6">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#183D6B] dark:text-[#D9AA43]">
              Kantor Wilayah DJPb Provinsi Lampung · Zona WIB
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-[#092653] sm:text-4xl dark:text-white">
              Terintegrasi untuk Kolaborasi yang Lebih Baik
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
              Pusat kendali agenda pimpinan, usulan kehadiran unit, deteksi benturan jadwal otomatis,
              serta peminjaman kendaraan dinas dan peralatan elektronik dalam satu aplikasi cepat.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {[
              {
                icon: CalendarCheck2,
                title: 'Koordinasi Agenda Efektif',
                desc: 'Anti-bentrok otomatis untuk pimpinan & ruang rapat hingga 31 hari.',
              },
              {
                icon: ClipboardCheck,
                title: 'Transparansi Peminjaman',
                desc: 'Pantau status permohonan mobil dinas, laptop, kamera & proyektor.',
              },
              {
                icon: ShieldCheck,
                title: 'Pengendalian Aset Akuntabel',
                desc: 'Pencatatan serah terima, odometer pengemudi, & jejak audit lengkap.',
              },
              {
                icon: BarChart3,
                title: 'Keputusan Berbasis Data',
                desc: 'Analitik beban waktu pimpinan & pemanfaatan armada per periode.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-2xl border border-[#E5EAF1] bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#092653] text-[#D9AA43]">
                  <item.icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#092653] dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right Auth Card */}
        <section className="lg:col-span-6">
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-6 shadow-sm sm:p-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E5EAF1] pb-4 dark:border-slate-800">
              <div className="flex items-center gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('LOGIN');
                    setAuthError('');
                    setAuthSuccess('');
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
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
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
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
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    mode === 'FORGOT'
                      ? 'bg-[#092653] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  Lupa Password
                </button>
              </div>
              {mode !== 'LOGIN' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('LOGIN');
                    setAuthError('');
                  }}
                  aria-label="Tutup form"
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {authError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {authError}
              </div>
            )}

            {authSuccess && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authSuccess}</span>
              </div>
            )}

            {mode === 'LOGIN' && (
              <div className="mt-5 space-y-5">
                <form onSubmit={handleLogin} className="space-y-4">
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

                  <button
                    type="submit"
                    disabled={busy}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#092653] text-sm font-semibold text-white transition-colors hover:bg-[#183D6B] disabled:opacity-60"
                  >
                    <span>{busy ? 'Memverifikasi...' : 'Masuk ke NAYAKA'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                {/* Akses Tamu Tanpa Login */}
                <div className="space-y-2 border-t border-[#E5EAF1] pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={enterAsGuest}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#092653] bg-[#F8FAFC] px-4 text-sm font-semibold text-[#092653] transition-colors hover:bg-[#EEF2F8] dark:border-[#D9AA43]/60 dark:bg-slate-800 dark:text-[#D9AA43] dark:hover:bg-slate-700"
                  >
                    <Eye className="h-4 w-4" />
                    <span>Masuk sebagai Tamu (Tanpa Login)</span>
                  </button>
                  <p className="text-center text-[11px] text-[#64748B] dark:text-slate-400">
                    Akses langsung ke Dashboard, Kalender Pimpinan &amp; Analitik Beban Waktu.
                  </p>
                </div>

                {/* Quick Role Switcher untuk pengujian lintas peran */}
                <div className="border-t border-[#E5EAF1] pt-4 dark:border-slate-800">
                  <div className="mb-2.5 flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#092653] dark:text-slate-200">
                      Akses Cepat Uji Peran (Sandi bawaan: <span className="font-mono">Nayaka2027!</span>)
                    </p>
                  </div>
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
                            if (!res.ok) {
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
              </div>
            )}

            {mode === 'REGISTER' && (
              <form onSubmit={handleRegister} className="mt-4 space-y-3">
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
                      <span className="truncate">{regPhoto ? regPhoto.name : 'Pilih foto profil...'}</span>
                      <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setMode('LOGIN')}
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
              <div className="mt-4 space-y-4">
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
                        <span className="font-mono text-sm font-bold tracking-widest">{issuedSecretCode}</span>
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
        </section>
      </main>

      {/* Footer resmi HANYA muncul di Start Screen dengan posisi center di bagian bawah */}
      <footer className="w-full py-5 text-center text-xs text-[#64748B] dark:text-slate-400">
        <p className="font-semibold text-[#092653] dark:text-slate-200">
          Kantor Wilayah DJPb Provinsi Lampung
        </p>
        <p className="mt-0.5">Copyright@2027-Nayaka v2.0</p>
      </footer>
    </div>
  );
};
