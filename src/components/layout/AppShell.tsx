import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  CalendarPlus,
  Camera,
  Car,
  ChevronDown,
  CloudOff,
  FileText,
  Home,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PackagePlus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { MenuViewId, ROLE_LABELS } from '../../types/nayaka';
import {
  canAccessMenu,
  isAgendaInUnitScope,
  isAdmin,
  isGuest,
} from '../../utils/rbac';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { UserAvatar } from '../common/UserAvatar';
import { ProfileAccountModal, ProfileModalTab } from '../auth/ProfileAccountModal';
import { AuthModal } from '../auth/AuthModal';

interface AppShellProps {
  children: React.ReactNode;
}

interface NavItem {
  id: MenuViewId;
  label: string;
  icon: React.FC<{ className?: string }>;
  visible: boolean;
  badge?: number;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    currentUser,
    data,
    activeMenu,
    setActiveMenu,
    globalSearch,
    setGlobalSearch,
    isDark,
    toggleTheme,
    unreadNotificationsCount,
    logout,
    quickSwitchUser,
    syncNow,
    isSyncing,
    serverAuthActive,
  } = useNayaka();

  const isOnline = useOnlineStatus();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<ProfileModalTab | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [profileMenuOpen]);

  const guest = isGuest(currentUser);
  const userUnit = data.units.find((u) => u.id === currentUser?.unitId);
  const pendingUsersCount = data.users.filter((u) => u.status === 'PENDING').length;
  const pendingLeaderProposalsCount = data.agendas.filter((a) => {
    if (a.statusUsulanPimpinan !== 'USULAN' || a.status === 'DIBATALKAN') return false;
    if (currentUser?.role === 'KEPALA_BAGIAN') {
      return isAgendaInUnitScope(currentUser, a);
    }
    return true;
  }).length;

  const navItems: NavItem[] = useMemo(
    () => [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, visible: canAccessMenu(currentUser, 'dashboard') },
      {
        id: 'ruang-pimpinan',
        label: 'Ruang Pimpinan',
        icon: Briefcase,
        visible: canAccessMenu(currentUser, 'ruang-pimpinan'),
        badge: pendingLeaderProposalsCount > 0 ? pendingLeaderProposalsCount : undefined,
      },
      { id: 'kalender', label: 'Kalender & Ketersediaan', icon: CalendarDays, visible: canAccessMenu(currentUser, 'kalender') },
      { id: 'analitik', label: 'Analitik Beban Waktu', icon: BarChart3, visible: canAccessMenu(currentUser, 'analitik') },
      { id: 'peminjaman', label: 'Peminjaman Mobil & Alat', icon: Car, visible: canAccessMenu(currentUser, 'peminjaman') },
      {
        id: 'rekam-agenda',
        label: 'Rekam Agenda',
        icon: CalendarPlus,
        visible: canAccessMenu(currentUser, 'rekam-agenda'),
      },
      {
        id: 'kelola-user',
        label: 'Kelola User & Audit',
        icon: Users,
        visible: isAdmin(currentUser) && canAccessMenu(currentUser, 'kelola-user'),
        badge: pendingUsersCount > 0 ? pendingUsersCount : undefined,
      },
      {
        id: 'inventaris-baru',
        label: 'Rekam Mobil & Peralatan',
        icon: PackagePlus,
        visible: canAccessMenu(currentUser, 'inventaris-baru'),
      },
      {
        id: 'kelola-driver',
        label: 'Kelola Data Driver',
        icon: UserCheck,
        visible: canAccessMenu(currentUser, 'kelola-driver'),
      },
      { id: 'cetak-laporan', label: 'Cetak Lembar & PDF', icon: FileText, visible: canAccessMenu(currentUser, 'cetak-laporan') },
      {
        id: 'notifikasi',
        label: 'Pusat Notifikasi',
        icon: Bell,
        visible: canAccessMenu(currentUser, 'notifikasi'),
        badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
      },
      { id: 'pengaturan', label: 'Pengaturan & Panduan', icon: Settings, visible: canAccessMenu(currentUser, 'pengaturan') },
    ],
    [currentUser, pendingUsersCount, pendingLeaderProposalsCount, unreadNotificationsCount]
  );

  const visibleNavItems = navItems.filter((n) => n.visible);
  const activeUsers = data.users.filter((u) => u.status === 'AKTIF');

  const handleSelectNav = (id: MenuViewId) => {
    setActiveMenu(id);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#F3F5F9] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Collapsible Sidebar Desktop */}
      <aside
        className={`no-print relative z-20 hidden shrink-0 flex-col justify-between bg-[#092653] text-white transition-[width] duration-300 ease-in-out md:sticky md:top-0 md:flex md:h-screen ${
          collapsed ? 'w-[78px]' : 'w-[260px]'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Brand Logo */}
          <div
            className={`flex h-16 shrink-0 items-center overflow-hidden border-b border-white/10 ${
              collapsed ? 'justify-center px-0' : 'px-[19px]'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectNav('dashboard')}
              className={`flex min-w-0 items-center text-left ${collapsed ? 'justify-center' : ''}`}
              title="NAYAKA — Dashboard"
            >
              <div className="h-10 w-10 shrink-0">
                <img
                  src="/logo-nayaka.png"
                  alt="Logo NAYAKA"
                  className="h-full w-full object-contain"
                />
              </div>
              {!collapsed && (
                <span className="ml-3 whitespace-nowrap font-display text-lg font-bold tracking-wide text-white">
                  NAYAKA
                </span>
              )}
            </button>
          </div>

          {/* Menu Navigasi */}
          <nav className="flex-1 space-y-1.5 overflow-x-hidden overflow-y-auto px-3 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {visibleNavItems.map((item) => {
              const active = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  title={
                    collapsed
                      ? `${item.label}${item.badge !== undefined ? ` (${item.badge})` : ''}`
                      : undefined
                  }
                  className={`flex items-center rounded-xl text-left text-xs font-medium transition-colors duration-200 ${
                    collapsed
                      ? 'mx-auto h-11 w-11 justify-center px-0 py-0'
                      : 'min-h-[42px] w-full justify-between px-4 py-2'
                  } ${
                    active
                      ? 'bg-white/45 text-[#061A3A] ring-1 ring-white/30 shadow-xs font-semibold backdrop-blur-xs'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className={`flex min-w-0 items-center ${collapsed ? 'justify-center' : ''}`}>
                    <item.icon
                      className={`shrink-0 transition-colors duration-200 ${
                        collapsed ? 'h-[18px] w-[18px]' : 'h-4 w-4'
                      } ${active ? 'text-[#061A3A]' : 'text-[#D9AA43]'}`}
                    />
                    {!collapsed && <span className="ml-3 truncate">{item.label}</span>}
                  </span>
                  {!collapsed && item.badge !== undefined && (
                    <span
                      className={`tabular-nums shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                        active ? 'bg-[#092653] text-white' : 'bg-[#D9AA43] text-[#092653]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Profile & Quick Switch / Logout */}
        <div className="relative border-t border-white/10 p-3">
          {!guest && switchOpen && !collapsed && (
            <div className="mb-2 max-h-56 overflow-y-auto rounded-xl border border-white/15 bg-[#061A3A] p-2 shadow-xl">
              <p className="px-2 py-1 text-[11px] font-semibold text-[#D9AA43]">
                Ganti Akun Peran Cepat
              </p>
              {activeUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    quickSwitchUser(u.id);
                    setSwitchOpen(false);
                  }}
                  className={`flex w-full flex-col rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/10 ${
                    u.id === currentUser?.id ? 'bg-white/10 font-semibold text-[#D9AA43]' : 'text-slate-200'
                  }`}
                >
                  <span className="truncate">{u.nama}</span>
                  <span className="truncate text-[10px] text-slate-400">
                    {ROLE_LABELS[u.role]}
                    {u.role === 'PENGELOLA_ASET' ? ` · ${u.kewenanganAset}` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className={`flex ${collapsed ? 'flex-col items-center gap-2' : 'items-center justify-between gap-2'}`}>
            {guest ? (
              <div className={`flex min-w-0 items-center ${collapsed ? 'justify-center p-1' : 'p-1.5'}`}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#183D6B] font-display text-xs font-bold text-[#D9AA43]">
                  SK
                </div>
                {!collapsed && (
                  <div className="ml-2.5 min-w-0">
                    <p className="truncate text-xs font-semibold text-white">Sekelik</p>
                    <p className="truncate text-[11px] text-slate-300">Mode Hanya-Baca</p>
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => !collapsed && setSwitchOpen((s) => !s)}
                  title={collapsed ? currentUser?.nama : 'Klik untuk beralih peran cepat'}
                  className={`flex min-w-0 items-center rounded-xl text-left hover:bg-white/10 ${
                    collapsed ? 'justify-center p-1.5' : 'p-1.5'
                  }`}
                >
                  <UserAvatar
                    src={currentUser?.fotoUrl}
                    name={currentUser?.nama || 'Pengguna'}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#D9AA43]"
                    fallbackClassName="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#183D6B] font-display text-xs font-bold text-[#D9AA43]"
                  />
                  {!collapsed && (
                    <div className="ml-2.5 min-w-0 max-w-[125px]">
                      <p className="truncate text-xs font-semibold text-white">{currentUser?.nama}</p>
                      <p className="truncate text-[11px] text-slate-300">
                        {currentUser ? ROLE_LABELS[currentUser.role] : ''}
                      </p>
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  onClick={logout}
                  title="Keluar akun"
                  aria-label="Keluar akun"
                  className={`flex h-9 shrink-0 items-center justify-center rounded-xl text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white ${
                    collapsed ? 'w-9 px-0' : 'gap-1.5 px-2.5'
                  }`}
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top White Header (pt-safe di wrapper luar agar tidak tertutup Dynamic Island / Notch iPhone) */}
        <header className="no-print pt-safe sticky top-0 z-30 border-b border-[#E5EAF1] bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          {/* Left: Mobile Drawer Toggle / Desktop Sidebar Collapse Toggle / Search */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5EAF1] text-[#092653] md:hidden dark:border-slate-700 dark:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Perlebar sidebar navigasi' : 'Ciutkan sidebar navigasi'}
              title={collapsed ? 'Perlebar sidebar navigasi' : 'Ciutkan sidebar navigasi'}
              className="hidden h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#CBD5E1] bg-white text-[#092653] shadow-xs transition-colors hover:border-[#D9AA43] hover:bg-[#FFF9EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9AA43] md:flex dark:border-slate-600 dark:bg-slate-800 dark:text-[#D9AA43] dark:hover:border-[#D9AA43] dark:hover:bg-slate-700"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Cari agenda, ruangan, kendaraan, atau pegawai..."
                className="h-9 w-full rounded-xl border border-[#E5EAF1] bg-[#F3F5F9] pl-9 pr-3 text-xs text-slate-800 outline-none focus:border-[#092653] focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-2">
            {!isOnline && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-100 px-2.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                <CloudOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Mode Offline</span>
              </span>
            )}

            {isAdmin(currentUser) && (
              <button
                type="button"
                onClick={() => syncNow('both', { forcePull: true })}
                disabled={isSyncing}
                title={
                  data.syncQueue.length > 0 && !serverAuthActive
                    ? `Verifikasi sesi server untuk mengirim ${data.syncQueue.length} perubahan ke Google Sheets`
                    : data.syncQueue.length > 0
                    ? `Sinkronkan ${data.syncQueue.length} perubahan ke server & Google Sheets`
                    : 'Sinkronkan data terbaru lintas perangkat & Google Sheets'
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E5EAF1] bg-white px-2.5 text-xs font-medium text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin text-[#D9AA43]' : 'text-[#183D6B] dark:text-[#D9AA43]'}`} />
                <span className="hidden lg:inline">Sinkronkan</span>
                {data.syncQueue.length > 0 && (
                  <span className="tabular-nums rounded bg-[#D9AA43] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#092653]">
                    {data.syncQueue.length}
                  </span>
                )}
              </button>
            )}

            {isAdmin(currentUser) && (
              <div className="hidden sm:block">
                <PWAInstallButton compact />
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Mode Terang' : 'Mode Gelap'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EAF1] bg-white text-slate-600 hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {isDark ? <Sun className="h-4 w-4 text-[#D9AA43]" /> : <Moon className="h-4 w-4 text-[#092653]" />}
            </button>

            {!guest && canAccessMenu(currentUser, 'notifikasi') && (
              <button
                type="button"
                onClick={() => handleSelectNav('notifikasi')}
                aria-label="Buka Pusat Notifikasi"
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EAF1] bg-white text-[#092653] hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="tabular-nums absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-bold text-white">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            <div className="hidden items-center gap-2 border-l border-[#E5EAF1] pl-3 lg:flex dark:border-slate-800">
              <Building2 className="h-4 w-4 text-[#183D6B] dark:text-[#D9AA43]" />
              <div className="text-right">
                <p className="text-xs font-semibold text-[#092653] dark:text-white">
                  Kanwil DJPb Lampung
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  {guest ? 'Akses Tamu · WIB' : `${userUnit?.nama ?? 'Umum'} · WIB`}
                </p>
              </div>
            </div>

            {/* Pojok kanan atas header: tombol gabungan Login / Daftar Akun untuk Tamu, atau dropdown profil untuk user login */}
            {guest ? (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#183D6B] dark:bg-[#D9AA43] dark:text-[#092653] dark:hover:bg-[#e4b855]"
              >
                <LogIn className="h-4 w-4 shrink-0 text-[#D9AA43] dark:text-[#092653]" />
                <span className="sm:hidden">Login / Daftar</span>
                <span className="hidden sm:inline">Login / Daftar Akun</span>
              </button>
            ) : (
              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((o) => !o)}
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  title="Menu Profil Pengguna"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5EAF1] bg-white pl-1.5 pr-2.5 text-left transition-colors hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  <UserAvatar
                    src={currentUser?.fotoUrl}
                    name={currentUser?.nama || 'Pengguna'}
                    className="h-7 w-7 shrink-0 rounded-lg object-cover ring-1 ring-[#D9AA43]"
                    fallbackClassName="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#092653] font-display text-[11px] font-bold text-[#D9AA43]"
                  />
                  <div className="hidden max-w-[115px] text-left sm:block">
                    <p className="truncate text-xs font-semibold leading-tight text-[#092653] dark:text-white">
                      {currentUser?.nama.split(' ')[0]}
                    </p>
                    <p className="truncate text-[10px] leading-tight text-[#64748B] dark:text-slate-400">
                      Profil Akun
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-300 ${
                      profileMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-2xl border border-[#E5EAF1] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="border-b border-[#E5EAF1] bg-[#F8FAFC] px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60">
                      <p className="truncate text-xs font-bold text-[#092653] dark:text-white">
                        {currentUser?.nama}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
                        {currentUser ? ROLE_LABELS[currentUser.role] : ''}
                      </p>
                    </div>

                    <div className="space-y-1 p-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setProfileModalTab('PHOTO');
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-[#F3F5F9] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Camera className="h-4 w-4 shrink-0 text-[#183D6B] dark:text-[#D9AA43]" />
                        <span>Ubah Foto Profil</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setProfileModalTab('PASSWORD');
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-[#F3F5F9] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <KeyRound className="h-4 w-4 shrink-0 text-[#183D6B] dark:text-[#D9AA43]" />
                        <span>Ubah Password</span>
                      </button>
                    </div>

                    <div className="border-t border-[#E5EAF1] p-1.5 dark:border-slate-800">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          logout();
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
        </header>

        {/* Main Viewport Content (Tanpa footer resmi di ruang kerja utama sesuai permintaan) */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:p-6 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (pb-safe di luar inner grid h-16 agar tidak terhimpit Home Indicator) */}
      {guest ? (
        <nav className="no-print pb-safe fixed bottom-0 left-0 right-0 z-40 border-t border-[#E5EAF1] bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/95">
          <div className="grid h-16 grid-cols-4">
          {[
            { id: 'dashboard' as MenuViewId, label: 'Beranda', icon: Home },
            { id: 'kalender' as MenuViewId, label: 'Kalender', icon: CalendarDays },
            { id: 'analitik' as MenuViewId, label: 'Analitik', icon: BarChart3 },
          ].map((tab) => {
            const active = activeMenu === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectNav(tab.id)}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  active ? 'text-[#092653] dark:text-[#D9AA43]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <tab.icon className="h-5 w-5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#092653] dark:text-[#D9AA43]"
          >
            <LogIn className="h-5 w-5" />
            <span>Login / Daftar</span>
          </button>
          </div>
        </nav>
      ) : (
        <nav className="no-print pb-safe fixed bottom-0 left-0 right-0 z-40 border-t border-[#E5EAF1] bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/95">
          {(() => {
            const mobileTabs = [
              { id: 'dashboard' as MenuViewId, label: 'Beranda', icon: Home },
              { id: 'kalender' as MenuViewId, label: 'Kalender', icon: CalendarDays },
              { id: 'peminjaman' as MenuViewId, label: 'Pinjam', icon: Car },
              { id: 'notifikasi' as MenuViewId, label: 'Notif', icon: Bell, badge: unreadNotificationsCount },
            ].filter((tab) => canAccessMenu(currentUser, tab.id));
            const colsClass =
              mobileTabs.length + 1 === 3
                ? 'grid-cols-3'
                : mobileTabs.length + 1 === 4
                ? 'grid-cols-4'
                : 'grid-cols-5';
            return (
              <div className={`grid h-16 ${colsClass}`}>
                {mobileTabs.map((tab) => {
                  const active = activeMenu === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectNav(tab.id)}
                      className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                        active ? 'text-[#092653] dark:text-[#D9AA43]' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <tab.icon className="h-5 w-5" />
                      <span>{tab.label}</span>
                      {tab.badge && tab.badge > 0 ? (
                        <span className="tabular-nums absolute right-3 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[9px] font-bold text-white">
                          {tab.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400"
                >
                  <Menu className="h-5 w-5" />
                  <span>Menu</span>
                </button>
              </div>
            );
          })()}
        </nav>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="pt-safe pb-safe relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-[#092653] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 shrink-0">
                  <img
                    src="/logo-nayaka.png"
                    alt="NAYAKA"
                    className="h-full w-full object-contain"
                  />
                </div>
                <span className="font-display text-base font-bold">NAYAKA</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Tutup menu"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
              {visibleNavItems.map((item) => {
                const active = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium ${
                      active
                        ? 'bg-white/45 text-[#061A3A] ring-1 ring-white/30 font-semibold'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <item.icon className={`h-4 w-4 ${active ? 'text-[#061A3A]' : 'text-[#D9AA43]'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          active ? 'bg-[#092653] text-white' : 'bg-[#D9AA43] text-[#092653]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 border-t border-white/10 p-4">
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{currentUser?.nama}</p>
                  <p className="truncate text-[11px] text-slate-300">
                    {currentUser ? ROLE_LABELS[currentUser.role] : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    if (guest) {
                      setAuthModalOpen(true);
                    } else {
                      logout();
                    }
                  }}
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20"
                >
                  {guest ? <LogIn className="h-4 w-4 text-[#D9AA43]" /> : <LogOut className="h-4 w-4" />}
                  <span>{guest ? 'Login / Daftar' : 'Keluar'}</span>
                </button>
              </div>
              {isAdmin(currentUser) && (
                <div className="pt-1">
                  <PWAInstallButton />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Modal Login & Daftar Akun */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
      {/* Modal Ubah Foto Profil & Ubah Password */}
      <ProfileAccountModal
        isOpen={profileModalTab !== null}
        initialTab={profileModalTab ?? 'PHOTO'}
        onClose={() => setProfileModalTab(null)}
      />
    </div>
  );
};
