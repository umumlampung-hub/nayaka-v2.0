import React from 'react';
import { AlertTriangle, Bell, CheckCircle2, X } from 'lucide-react';
import { MenuViewId } from '../../types/nayaka';

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  variant: 'success' | 'warning' | 'error' | 'info';
  targetTab?: MenuViewId;
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onNavigate?: (tab: MenuViewId) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss, onNavigate }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="top-safe-toast fixed right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-2 sm:px-0">
      {toasts.map((t) => {
        const icon =
          t.variant === 'success' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          ) : t.variant === 'error' ? (
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
          ) : t.variant === 'warning' ? (
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          ) : (
            <Bell className="h-5 w-5 text-[#092653] dark:text-[#D9AA43]" />
          );

        return (
          <div
            key={t.id}
            className="flex items-start gap-3 rounded-xl border border-[#E5EAF1] bg-white p-3.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#092653] dark:text-white">{t.title}</p>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-300">{t.message}</p>
              {t.targetTab && onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(t.targetTab!);
                    onDismiss(t.id);
                  }}
                  className="mt-1.5 text-xs font-semibold text-[#183D6B] underline-offset-2 hover:underline dark:text-[#D9AA43]"
                >
                  Buka Halaman Terkait →
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Tutup notifikasi"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
