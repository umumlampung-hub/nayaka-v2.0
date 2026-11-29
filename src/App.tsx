import React, { Suspense, lazy } from 'react';
import { NayakaProvider, useNayaka } from './context/NayakaContext';
import { SplashLoader, StartScreen } from './components/auth/StartScreen';
import { ServerReauthModal } from './components/auth/ServerReauthModal';
import { AppShell } from './components/layout/AppShell';
import { ToastStack } from './components/common/ToastStack';
import { DashboardView } from './components/dashboard/DashboardView';
import { canAccessMenu } from './utils/rbac';

const ExecutiveBriefView = lazy(() =>
  import('./components/executive/ExecutiveBriefView').then((m) => ({ default: m.ExecutiveBriefView }))
);
const CalendarView = lazy(() =>
  import('./components/calendar/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const AvailabilityCalendarView = lazy(() =>
  import('./components/calendar/AvailabilityCalendarView').then((m) => ({
    default: m.AvailabilityCalendarView,
  }))
);
const TimeAnalyticsView = lazy(() =>
  import('./components/analytics/TimeAnalyticsView').then((m) => ({ default: m.TimeAnalyticsView }))
);
const LoansManagementView = lazy(() =>
  import('./components/loans/LoansManagementView').then((m) => ({ default: m.LoansManagementView }))
);
const RecordAgendaView = lazy(() =>
  import('./components/agenda/RecordAgendaView').then((m) => ({ default: m.RecordAgendaView }))
);
const UsersManagementView = lazy(() =>
  import('./components/admin/UsersManagementView').then((m) => ({ default: m.UsersManagementView }))
);
const InventoryFormView = lazy(() =>
  import('./components/assets/InventoryFormView').then((m) => ({ default: m.InventoryFormView }))
);
const DriversManagementView = lazy(() =>
  import('./components/assets/DriversManagementView').then((m) => ({ default: m.DriversManagementView }))
);
const ReportsPrintView = lazy(() =>
  import('./components/reports/ReportsPrintView').then((m) => ({ default: m.ReportsPrintView }))
);
const NotificationsView = lazy(() =>
  import('./components/notifications/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const SettingsAndGuideView = lazy(() =>
  import('./components/settings/SettingsAndGuideView').then((m) => ({ default: m.SettingsAndGuideView }))
);
const FinanceManagementView = lazy(() =>
  import('./components/finance/FinanceManagementView').then((m) => ({ default: m.FinanceManagementView }))
);
const AtkAndResidenceView = lazy(() =>
  import('./components/assets/AtkAndResidenceView').then((m) => ({ default: m.AtkAndResidenceView }))
);

const ViewLoadingFallback: React.FC = () => (
  <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-[#E5EAF1] bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
    <div className="flex items-center gap-3 text-xs font-medium text-[#64748B] dark:text-slate-400">
      <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#092653] border-t-transparent dark:border-[#D9AA43] dark:border-t-transparent" />
      <span>Memuat tampilan...</span>
    </div>
  </div>
);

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
      case 'manajemen-kehadiran':
        return <AvailabilityCalendarView />;
      case 'analitik':
        return <TimeAnalyticsView />;
      case 'peminjaman':
        return <LoansManagementView />;
      case 'atk-rumah-dinas':
        return <AtkAndResidenceView />;
      case 'pengelolaan-keuangan':
        return <FinanceManagementView />;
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
        <Suspense fallback={<ViewLoadingFallback />}>{renderView()}</Suspense>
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
