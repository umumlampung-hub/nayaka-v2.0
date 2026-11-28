import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Eye, EyeOff, KeyRound, Upload } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { ROLE_LABELS } from '../../types/nayaka';
import { ModalShell } from '../common/ModalShell';
import { UserAvatar } from '../common/UserAvatar';

export type ProfileModalTab = 'PHOTO' | 'PASSWORD';

interface ProfileAccountModalProps {
  isOpen: boolean;
  initialTab: ProfileModalTab;
  onClose: () => void;
}

export const ProfileAccountModal: React.FC<ProfileAccountModalProps> = ({
  isOpen,
  initialTab,
  onClose,
}) => {
  const { currentUser, data, updateOwnProfilePhoto, changeOwnPassword } = useNayaka();
  const [tab, setTab] = useState<ProfileModalTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Photo state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setErrorMsg('');
      setSuccessMsg('');
      setSelectedFile(null);
      setPreviewUrl('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
  }, [initialTab, isOpen]);

  if (!currentUser) return null;
  const unitName = data.units.find((u) => u.id === currentUser.unitId)?.nama ?? '-';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSavePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Pilih file foto terlebih dahulu.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await updateOwnProfilePhoto(selectedFile);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan foto profil.');
      } else {
        setSuccessMsg('Foto profil berhasil diperbarui.');
        setSelectedFile(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi password baru tidak cocok.');
      return;
    }
    setBusy(true);
    try {
      const res = await changeOwnPassword(currentPassword, newPassword);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal memperbarui password.');
      } else {
        setSuccessMsg('Password berhasil diubah.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } finally {
      setBusy(false);
    }
  };

  const displayPhoto = previewUrl || currentUser.fotoUrl;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Pengaturan Profil Pengguna"
      subtitle={`${currentUser.nama} · ${ROLE_LABELS[currentUser.role]} · ${unitName}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setTab('PHOTO');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'PHOTO'
                ? 'bg-[#092653] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Ubah Foto Profil</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('PASSWORD');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'PASSWORD'
                ? 'bg-[#092653] text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Ubah Password</span>
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {tab === 'PHOTO' ? (
          <form onSubmit={handleSavePhoto} className="space-y-4">
            <div className="flex flex-col items-center gap-4 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-5 dark:border-slate-800 dark:bg-slate-800/50">
              <UserAvatar
                src={displayPhoto}
                name={currentUser.nama}
                className="h-24 w-24 rounded-full object-cover ring-2 ring-[#D9AA43]"
                fallbackClassName="flex h-24 w-24 items-center justify-center rounded-full bg-[#092653] font-display text-2xl font-bold text-[#D9AA43] ring-2 ring-[#D9AA43]"
              />

              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#092653] bg-white px-4 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                <Upload className="h-4 w-4 text-[#D9AA43]" />
                <span>{selectedFile ? selectedFile.name : 'Pilih Foto Baru (JPG/PNG)'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Maksimal 5 MB. Foto disimpan ke Google Drive (jika GAS aktif) atau penyimpanan lokal.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-xl border border-[#E5EAF1] px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={busy || !selectedFile}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                <span>{busy ? 'Menyimpan...' : 'Simpan Foto Profil'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSavePassword} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password Saat Ini *
              </label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white pl-3 pr-10 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label="Tampilkan password saat ini"
                  className="absolute right-2.5 top-2 flex h-6 w-6 items-center justify-center text-slate-400 hover:text-slate-700"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password Baru (min. 6 karakter) *
              </label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white pl-3 pr-10 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label="Tampilkan password baru"
                  className="absolute right-2.5 top-2 flex h-6 w-6 items-center justify-center text-slate-400 hover:text-slate-700"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Konfirmasi Password Baru *
              </label>
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-xl border border-[#E5EAF1] px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#092653] px-5 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                <span>{busy ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
};
