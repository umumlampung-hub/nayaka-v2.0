import React, { useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { isAdmin } from '../../utils/rbac';
import { ModalShell } from './ModalShell';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { currentUser } = useNayaka();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (!isAdmin(currentUser) || isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Pasang aplikasi NAYAKA ke layar utama perangkat"
        className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#E5EAF1] bg-white text-xs font-medium text-[#092653] transition-colors hover:bg-[#F3F5F9] focus-visible:ring-2 focus-visible:ring-[#092653] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 ${
          compact ? 'h-10 px-3' : 'h-10 px-3.5'
        }`}
      >
        <Download className="h-4 w-4 text-[#D9AA43]" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {isInstallable ? 'Pasang Aplikasi' : isIOS ? 'Pasang di iOS' : 'Pasang PWA'}
        </span>
      </button>

      <ModalShell
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
        title="Pasang NAYAKA ke Layar Utama"
        subtitle="Akses cepat layaknya aplikasi mobile & bekerja offline"
        maxWidthClass="max-w-md"
        footer={
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="h-10 rounded-xl bg-[#092653] px-4 text-xs font-medium text-white hover:bg-[#183D6B]"
          >
            Mengerti
          </button>
        }
      >
        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
          {isIOS ? (
            <div className="space-y-2.5 rounded-xl border border-[#E5EAF1] bg-[#F3F5F9] p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center gap-2 font-semibold text-[#092653] dark:text-white">
                <Share className="h-4 w-4 text-[#D9AA43]" />
                <span>Pengguna iPhone / iPad (Safari)</span>
              </div>
              <ol className="list-inside list-decimal space-y-1.5 text-xs leading-relaxed">
                <li>Ketuk ikon <strong>Bagikan (Share)</strong> pada bilah bawah Safari.</li>
                <li>Gulir ke bawah dan pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
                <li>Ketuk <strong>Tambah (Add)</strong> di kanan atas layar.</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-xl border border-[#E5EAF1] bg-[#F3F5F9] p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center gap-2 font-semibold text-[#092653] dark:text-white">
                <Smartphone className="h-4 w-4 text-[#D9AA43]" />
                <span>Android (Chrome) & Desktop (Chrome/Edge)</span>
              </div>
              <ol className="list-inside list-decimal space-y-1.5 text-xs leading-relaxed">
                <li>Buka NAYAKA melalui browser Chrome atau Microsoft Edge.</li>
                <li>Ketuk menu titik tiga (⋮) di pojok kanan atas browser.</li>
                <li>Pilih <strong>Instal Aplikasi / Tambahkan ke Layar Utama</strong>.</li>
              </ol>
            </div>
          )}
        </div>
      </ModalShell>
    </>
  );
};
