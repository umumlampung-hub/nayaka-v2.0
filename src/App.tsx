import React from 'react';
import { NayakaProvider, useNayaka } from './context/NayakaContext';
import { SplashLoader, StartScreen } from './components/auth/StartScreen';
import { ServerReauthModal } from './components/auth/ServerReauthModal';
import { AppShell } from './components/layout/AppShell';
import { ToastStack } from './components/common/ToastStack';
import { DashboardView } from './components/dashboard/DashboardView';
import { ExecutiveBriefView } from './components/executive/ExecutiveBriefView';
import { CalendarView } from './components/calendar/CalendarView';
import { TimeAnalyticsView } from './components/analytics/TimeAnalyticsView';
import { LoansManagementView } from './components/loans/LoansManagementView';
import { RecordAgendaView } from './components/agenda/RecordAgendaView';
import { UsersManagementView } from './components/admin/UsersManagementView';
import { InventoryFormView } from './components/assets/InventoryFormView';
import { DriversManagementView } from './components/assets/DriversManagementView';
import { ReportsPrintView } from './components/reports/ReportsPrintView';
import { NotificationsView } from './components/notifications/NotificationsView';
import { SettingsAndGuideView } from './components/settings/SettingsAndGuideView';
import { canAccessMenu } from './utils/rbac';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class ViewErrorBoundary extends React.Component<
  { resetKey: string; onResetToDashboard: () => void; children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { resetKey: string; onResetToDashboard: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Terjadi kendala saat memuat halaman.' };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-10 max-w-lg rounded-2xl border border-[#E5EAF1] bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-lg font-bold text-[#092653] dark:text-white">
            Tampilan Gagal Dimuat
          </h2>
          <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">
            Terjadi ketidaksesuaian format data saat menampilkan menu ini ({this.state.message}).
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="h-9 rounded-xl border border-[#092653] px-4 text-xs font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200"
            >
              Muat Ulang Tampilan
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onResetToDashboard();
              }}
              className="h-9 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B]"
            >
              Kembali ke Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const NayakaRouter: React.FC = () => {
  const { isBooting, currentUser, activeMenu, setActiveMenu, toasts, dismissToast } = useNayaka();

  if (isBooting) {
    return <SplashLoader />;
  }

  if (!currentUser) {
    return (
      <>
        <StartScreen />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const renderView = () => {
    if (!canAccessMenu(currentUser, activeMenu)) {
      return <DashboardView />;
    }
    switch (activeMenu) {
      case 'dashboard':
        return <DashboardView />;
      case 'ruang-pimpinan':
        return <ExecutiveBriefView />;
      case 'kalender':
        return <CalendarView />;
      case 'analitik':
        return <TimeAnalyticsView />;
      case 'peminjaman':
        return <LoansManagementView />;
      case 'rekam-agenda':
        return <RecordAgendaView />;
      case 'kelola-user':
        return <UsersManagementView />;
      case 'inventaris-baru':
        return <InventoryFormView />;
      case 'kelola-driver':
        return <DriversManagementView />;
      case 'cetak-laporan':
        return <ReportsPrintView />;
      case 'notifikasi':
        return <NotificationsView />;
      case 'pengaturan':
        return <SettingsAndGuideView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <AppShell>
      <ViewErrorBoundary
        resetKey={`${activeMenu}:${currentUser.id}`}
        onResetToDashboard={() => setActiveMenu('dashboard')}
      >
        {renderView()}
      </ViewErrorBoundary>
      <ToastStack toasts={toasts} onDismiss={dismissToast} onNavigate={setActiveMenu} />
      <ServerReauthModal />
    </AppShell>
  );
};

export default function App() {
  return (
    <NayakaProvider>
      <NayakaRouter />
    </NayakaProvider>
  );
}
