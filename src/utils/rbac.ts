import { ActionItem, Agenda, AssetAuthority, AvailabilityEntry, Loan, MenuViewId, User } from '../types/nayaka';

export const GUEST_ALLOWED_MENUS: MenuViewId[] = ['dashboard', 'kalender', 'analitik'];
export const DINAS_LUAR_MANAGER_ALLOWED_MENUS: MenuViewId[] = [
  'dashboard',
  'kalender',
  'manajemen-kehadiran',
];
export const FINANCE_MANAGER_ALLOWED_MENUS: MenuViewId[] = [
  'dashboard',
  'kalender',
  'analitik',
  'pengelolaan-keuangan',
];

export function isGuest(user: User | null): boolean {
  return user?.role === 'TAMU';
}

export function isAdmin(user: User | null): boolean {
  return user?.role === 'ADMIN';
}

export function hasAssetAuthority(
  user: User | null,
  domain: 'KENDARAAN' | 'PERALATAN' | 'ATK' | 'RUMAH_DINAS'
): boolean {
  if (!user || user.role !== 'PENGELOLA_ASET') return false;
  const auth: AssetAuthority = user.kewenanganAset;
  if (auth === 'SEMUA') return true;
  switch (domain) {
    case 'KENDARAAN':
      return auth === 'KENDARAAN' || auth === 'KEDUANYA';
    case 'PERALATAN':
      return auth === 'PERALATAN' || auth === 'KEDUANYA';
    case 'ATK':
      return auth === 'ATK' || auth === 'ATK_RUMAH_DINAS';
    case 'RUMAH_DINAS':
      return auth === 'RUMAH_DINAS' || auth === 'ATK_RUMAH_DINAS';
    default:
      return false;
  }
}

export function canCreateAgenda(user: User | null): boolean {
  if (!user) return false;
  return ['ADMIN', 'SEKRETARIS_KANWIL', 'SEKRETARIS_UNIT'].includes(user.role);
}

export function canModifyAgenda(user: User | null, agenda: Agenda): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN' || user.role === 'SEKRETARIS_KANWIL') return true;
  if (user.role === 'SEKRETARIS_UNIT') {
    return agenda.unitId === user.unitId;
  }
  return false;
}

export function canQuickFlagAgenda(user: User | null, agenda: Agenda): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN' || user.role === 'SEKRETARIS_KANWIL') return true;
  if (user.role === 'SEKRETARIS_UNIT') return agenda.unitId === user.unitId;
  return false;
}

export function isAgendaInUnitScope(user: User | null, agenda: Agenda): boolean {
  if (!user) return false;
  const leaders = Array.isArray(agenda.pimpinanIds) ? agenda.pimpinanIds : [];
  return agenda.unitId === user.unitId || leaders.includes(user.unitId);
}

export function isLoanInUnitScope(user: User | null, loan: Loan, agendas: Agenda[]): boolean {
  if (!user) return false;
  if (loan.unitId === user.unitId) return true;
  return agendas.some((a) => a.linkedLoanId === loan.id && isAgendaInUnitScope(user, a));
}

export function isActionItemInUnitScope(user: User | null, item: ActionItem, agenda?: Agenda): boolean {
  if (!user) return false;
  if (item.unitId === user.unitId) return true;
  if (agenda && isAgendaInUnitScope(user, agenda)) return true;
  return false;
}

export function canApproveLeaderProposal(user: User | null, agenda?: Agenda): boolean {
  if (!user) return false;
  if (['SEKRETARIS_KANWIL', 'KEPALA_KANWIL', 'ADMIN'].includes(user.role)) return true;
  if (user.role === 'KEPALA_BAGIAN') {
    return !agenda || isAgendaInUnitScope(user, agenda);
  }
  return false;
}

export function canAccessExecutiveSpace(user: User | null): boolean {
  if (!user) return false;
  return ['ADMIN', 'KEPALA_KANWIL', 'KEPALA_BAGIAN', 'SEKRETARIS_KANWIL'].includes(user.role);
}

export function canDelegateAgenda(user: User | null, agenda?: Agenda): boolean {
  if (!user) return false;
  if (['ADMIN', 'KEPALA_KANWIL', 'SEKRETARIS_KANWIL'].includes(user.role)) return true;
  if (user.role === 'KEPALA_BAGIAN') {
    return !agenda || isAgendaInUnitScope(user, agenda);
  }
  return false;
}

export function isAgendaLedByKakanwil(agenda?: Agenda | null): boolean {
  if (!agenda) return false;
  const leaders = Array.isArray(agenda.pimpinanIds) ? agenda.pimpinanIds : [];
  return leaders.includes('unit-kanwil') || agenda.unitId === 'unit-kanwil';
}

export function canDelegateKakanwilTodayOnDashboard(
  user: User | null,
  agenda: Agenda | null | undefined,
  today: string
): boolean {
  if (!user || !agenda) return false;
  if (user.role !== 'KEPALA_KANWIL' && user.role !== 'SEKRETARIS_KANWIL') return false;
  if (agenda.tanggal !== today) return false;
  return isAgendaLedByKakanwil(agenda);
}

export function canEditMinutesOrActionItem(user: User | null, agenda?: Agenda): boolean {
  if (!user || ['TAMU', 'PENGEMUDI', 'PENGELOLA_KEUANGAN', 'PENGELOLA_DINAS_LUAR'].includes(user.role)) {
    return false;
  }
  if (['ADMIN', 'KEPALA_KANWIL', 'SEKRETARIS_KANWIL'].includes(user.role)) return true;
  if (user.role === 'KEPALA_BAGIAN') {
    return !agenda || isAgendaInUnitScope(user, agenda) || agenda.delegatedToUserId === user.id;
  }
  if (user.role === 'SEKRETARIS_UNIT') {
    return !agenda || agenda.unitId === user.unitId;
  }
  if (agenda && agenda.delegatedToUserId === user.id) return true;
  return false;
}

export function canUpdateActionItemStatus(user: User | null, item: ActionItem, agenda?: Agenda): boolean {
  if (!user || user.role === 'TAMU') return false;
  if (canEditMinutesOrActionItem(user, agenda)) return true;
  if (user.role === 'KEPALA_BAGIAN') {
    return isActionItemInUnitScope(user, item, agenda);
  }
  if (item.picUserId && item.picUserId === user.id) return true;
  return item.unitId === user.unitId && user.role === 'SEKRETARIS_UNIT';
}

export function canApproveVehicleLoan(user: User | null): boolean {
  return hasAssetAuthority(user, 'KENDARAAN');
}

export function canApproveEquipmentLoan(user: User | null): boolean {
  return hasAssetAuthority(user, 'PERALATAN');
}

export function canApproveLoan(user: User | null, loan: Loan): boolean {
  if (!user) return false;
  if (loan.jenisPeminjaman === 'KENDARAAN') return canApproveVehicleLoan(user);
  if (loan.jenisPeminjaman === 'PERALATAN') return canApproveEquipmentLoan(user);
  return canApproveVehicleLoan(user) || canApproveEquipmentLoan(user);
}

export function canManageVehicles(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || hasAssetAuthority(user, 'KENDARAAN');
}

export function canManageEquipment(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || hasAssetAuthority(user, 'PERALATAN');
}

export function canManageDrivers(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || hasAssetAuthority(user, 'KENDARAAN');
}

export function canRecordFuel(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || hasAssetAuthority(user, 'KENDARAAN');
}

export function canSubmitLoan(user: User | null): boolean {
  if (!user) return false;
  return !['PENGEMUDI', 'TAMU', 'PENGELOLA_DINAS_LUAR', 'PENGELOLA_KEUANGAN'].includes(user.role);
}

export function canCancelOwnLoan(user: User | null, loan: Loan): boolean {
  if (!user || user.role === 'TAMU') return false;
  if (loan.pemohonId === user.id && ['MENUNGGU', 'DISETUJUI'].includes(loan.status)) return true;
  return user.role === 'ADMIN';
}

// Keuangan
export function canManageFinance(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || user.role === 'PENGELOLA_KEUANGAN';
}

export function canViewFinance(user: User | null): boolean {
  if (!user) return false;
  return [
    'ADMIN',
    'PENGELOLA_KEUANGAN',
    'KEPALA_KANWIL',
    'KEPALA_BAGIAN',
    'SEKRETARIS_KANWIL',
  ].includes(user.role);
}

// ATK & Rumah Dinas (disatukan di kewenangan Pengelola Aset)
export function canManageAtk(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || hasAssetAuthority(user, 'ATK');
}

export function canManageResidence(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || hasAssetAuthority(user, 'RUMAH_DINAS');
}

export function canAccessAtkOrResidence(user: User | null): boolean {
  if (!user) return false;
  return !['TAMU', 'PENGEMUDI', 'PENGELOLA_DINAS_LUAR', 'PENGELOLA_KEUANGAN'].includes(user.role);
}

export function canSubmitAvailability(user: User | null): boolean {
  return !!user && !isGuest(user);
}

export function canRecordAvailabilityForOthers(user: User | null): boolean {
  if (!user) return false;
  return [
    'ADMIN',
    'SEKRETARIS_KANWIL',
    'SEKRETARIS_UNIT',
    'KEPALA_KANWIL',
    'KEPALA_BAGIAN',
    'PENGELOLA_ASET',
    'PENGELOLA_DINAS_LUAR',
  ].includes(user.role);
}

export function canApproveAvailability(user: User | null, entry: AvailabilityEntry): boolean {
  if (!user || isGuest(user)) return false;
  if (['ADMIN', 'SEKRETARIS_KANWIL', 'KEPALA_KANWIL', 'PENGELOLA_DINAS_LUAR'].includes(user.role)) return true;
  if (user.role === 'KEPALA_BAGIAN') {
    return entry.unitId === user.unitId && entry.userId !== user.id;
  }
  if (entry.subjekTipe === 'PENGEMUDI' && canManageDrivers(user)) return true;
  return false;
}

export function canModifyAvailability(user: User | null, entry: AvailabilityEntry): boolean {
  if (!user || isGuest(user)) return false;
  if (['ADMIN', 'SEKRETARIS_KANWIL', 'PENGELOLA_DINAS_LUAR'].includes(user.role)) return true;
  if (entry.subjekTipe === 'PENGEMUDI' && canManageDrivers(user)) return true;
  if (user.role === 'KEPALA_BAGIAN' && entry.unitId === user.unitId) return true;
  if (user.role === 'SEKRETARIS_UNIT' && entry.unitId === user.unitId && entry.subjekTipe !== 'PENGEMUDI') return true;
  return (entry.createdBy === user.id || entry.userId === user.id) && entry.status === 'MENUNGGU';
}

export function canAccessAttendanceManagement(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || user.role === 'PENGELOLA_DINAS_LUAR';
}

export function canAccessFleetOperationalTabs(user: User | null): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || user.role === 'PENGELOLA_ASET';
}

export function canAccessMenu(user: User | null, menu: MenuViewId): boolean {
  if (!user) return false;
  if (user.role === 'TAMU') {
    return GUEST_ALLOWED_MENUS.includes(menu);
  }
  if (user.role === 'PENGELOLA_DINAS_LUAR') {
    return DINAS_LUAR_MANAGER_ALLOWED_MENUS.includes(menu);
  }
  if (user.role === 'PENGELOLA_KEUANGAN') {
    return FINANCE_MANAGER_ALLOWED_MENUS.includes(menu);
  }
  switch (menu) {
    case 'ruang-pimpinan':
      return canAccessExecutiveSpace(user);
    case 'manajemen-kehadiran':
      return canAccessAttendanceManagement(user);
    case 'rekam-agenda':
      return canCreateAgenda(user);
    case 'kelola-user':
      return isAdmin(user);
    case 'inventaris-baru':
      return canManageVehicles(user) || canManageEquipment(user);
    case 'kelola-driver':
      return canManageDrivers(user);
    case 'pengelolaan-keuangan':
      return canViewFinance(user);
    case 'atk-rumah-dinas':
      return canAccessAtkOrResidence(user);
    case 'pengaturan':
      return isAdmin(user);
    default:
      return true;
  }
}
