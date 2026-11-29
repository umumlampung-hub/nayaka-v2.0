import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Pencil,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import {
  ASSET_AUTHORITY_LABELS,
  AssetAuthority,
  ROLE_LABELS,
  User,
  UserRole,
  UserStatus,
} from '../../types/nayaka';
import { isAdmin } from '../../utils/rbac';
import { ModalShell } from '../common/ModalShell';
import { paginateItems, TablePagination } from '../common/TablePagination';
import { UserAvatar } from '../common/UserAvatar';

export const UsersManagementView: React.FC = () => {
  const {
    currentUser,
    data,
    updateUserAdmin,
    adminCreateUser,
    adminUpdateUserProfile,
    deleteUserAdmin,
  } = useNayaka();
  const [tab, setTab] = useState<'USERS' | 'AUDIT'>('USERS');
  const [pendingRoleMap, setPendingRoleMap] = useState<Record<string, UserRole>>({});
  const [pendingAuthMap, setPendingAuthMap] = useState<Record<string, AssetAuthority>>({});
  const [usersPage, setUsersPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);

  // Modal Rekam / Ubah User state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formNama, setFormNama] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formJabatan, setFormJabatan] = useState('');
  const [formNoHp, setFormNoHp] = useState('');
  const [formUnitId, setFormUnitId] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('PEGAWAI');
  const [formAuth, setFormAuth] = useState<AssetAuthority>('NONE');
  const [formStatus, setFormStatus] = useState<UserStatus>('AKTIF');
  const [formPassword, setFormPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formFotoFile, setFormFotoFile] = useState<File | null>(null);
  const [formFotoPreview, setFormFotoPreview] = useState('');
  const [formRemovePhoto, setFormRemovePhoto] = useState(false);
  const [userModalError, setUserModalError] = useState('');
  const [userModalBusy, setUserModalBusy] = useState(false);

  // Modal Hapus User state
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const adminAccess = isAdmin(currentUser);

  const pendingUsers = useMemo(
    () => data.users.filter((u) => u.status === 'PENDING'),
    [data.users]
  );
  const registeredUsers = useMemo(
    () => data.users.filter((u) => u.status !== 'PENDING'),
    [data.users]
  );

  const {
    pagedItems: pagedUsers,
    safePage: safeUsersPage,
    totalPages: totalUsersPages,
  } = useMemo(() => paginateItems(registeredUsers, usersPage), [registeredUsers, usersPage]);

  const {
    pagedItems: pagedAuditLogs,
    safePage: safeAuditPage,
    totalPages: totalAuditPages,
  } = useMemo(() => paginateItems(data.auditLogs, auditPage), [auditPage, data.auditLogs]);

  if (!adminAccess) {
    return (
      <div className="rounded-2xl border border-[#E5EAF1] bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        Halaman ini khusus untuk Administrator (SuperAdmin).
      </div>
    );
  }

  const openCreateUserModal = () => {
    if (!adminAccess) return;
    setEditingUser(null);
    setFormNama('');
    setFormUsername('');
    setFormEmail('');
    setFormJabatan('Pegawai');
    setFormNoHp('');
    setFormUnitId(data.units[0]?.id ?? 'unit-umum');
    setFormRole('PEGAWAI');
    setFormAuth('NONE');
    setFormStatus('AKTIF');
    setFormPassword('');
    setShowPassword(false);
    setFormFotoFile(null);
    setFormFotoPreview('');
    setFormRemovePhoto(false);
    setUserModalError('');
    setUserModalOpen(true);
  };

  const openEditUserModal = (user: User) => {
    if (!adminAccess) return;
    setEditingUser(user);
    setFormNama(user.nama);
    setFormUsername(user.username);
    setFormEmail(user.email);
    setFormJabatan(user.jabatan);
    setFormNoHp(user.noHp);
    setFormUnitId(user.unitId || data.units[0]?.id || 'unit-umum');
    setFormRole(user.role);
    setFormAuth(user.kewenanganAset || 'NONE');
    setFormStatus(user.status);
    setFormPassword('');
    setShowPassword(false);
    setFormFotoFile(null);
    setFormFotoPreview('');
    setFormRemovePhoto(false);
    setUserModalError('');
    setUserModalOpen(true);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormFotoFile(file);
    setFormRemovePhoto(false);
    const reader = new FileReader();
    reader.onload = () => setFormFotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmitUserModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAccess) return;
    setUserModalError('');
    setUserModalBusy(true);
    try {
      const res = editingUser
        ? await adminUpdateUserProfile(editingUser.id, {
            nama: formNama,
            username: formUsername,
            email: formEmail,
            unitId: formUnitId,
            role: formRole,
            kewenanganAset: formRole === 'PENGELOLA_ASET' ? formAuth : 'NONE',
            jabatan: formJabatan,
            noHp: formNoHp,
            status: formStatus,
            newPassword: formPassword || undefined,
            fotoFile: formFotoFile,
            removePhoto: formRemovePhoto,
          })
        : await adminCreateUser({
            nama: formNama,
            username: formUsername,
            email: formEmail,
            unitId: formUnitId,
            role: formRole,
            kewenanganAset: formRole === 'PENGELOLA_ASET' ? formAuth : 'NONE',
            jabatan: formJabatan,
            noHp: formNoHp,
            status: formStatus,
            password: formPassword,
            fotoFile: formFotoFile,
          });

      if (!res.ok) {
        setUserModalError(res.error || 'Gagal menyimpan data pengguna.');
        return;
      }
      setUserModalOpen(false);
    } finally {
      setUserModalBusy(false);
    }
  };

  const openDeleteUserModal = (user: User) => {
    if (!adminAccess) return;
    setDeletingUser(user);
    setDeleteError('');
  };

  const handleConfirmDeleteUser = async () => {
    if (!adminAccess || !deletingUser) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      const res = await deleteUserAdmin(deletingUser.id);
      if (!res.ok) {
        setDeleteError(res.error || 'Gagal menghapus akun pengguna.');
        return;
      }
      setDeletingUser(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Manajemen Pengguna, Hak Akses & Audit Log
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Persetujuan pendaftaran akun, rekam/ubah/hapus pengguna, pengaturan peran &amp; kewenangan aset, serta jejak audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {adminAccess && (
            <button
              type="button"
              onClick={openCreateUserModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#183D6B]"
            >
              <UserPlus className="h-4 w-4 text-[#D9AA43]" />
              <span>Rekam User</span>
            </button>
          )}

          <div className="flex rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab('USERS')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === 'USERS' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Daftar Pengguna ({data.users.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('AUDIT')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === 'AUDIT' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Audit Log ({data.auditLogs.length})</span>
            </button>
          </div>
        </div>
      </div>

      {tab === 'USERS' && (
        <div className="space-y-6">
          {/* Antrean Persetujuan Registrasi Baru */}
          {pendingUsers.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
              <div className="mb-3 flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-amber-600" />
                <h2 className="font-display text-sm font-bold text-amber-900 dark:text-amber-300">
                  Persetujuan Pendaftaran Akun Baru ({pendingUsers.length})
                </h2>
              </div>
              <div className="space-y-3">
                {pendingUsers.map((u) => {
                  const chosenRole = pendingRoleMap[u.id] ?? u.role;
                  const chosenAuth = pendingAuthMap[u.id] ?? u.kewenanganAset;
                  const unit = data.units.find((un) => un.id === u.unitId);

                  return (
                    <div
                      key={u.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          src={u.fotoUrl}
                          name={u.nama}
                          className="h-10 w-10 shrink-0 rounded-full object-cover"
                          fallbackClassName="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#092653] text-xs font-bold text-[#D9AA43]"
                        />
                        <div className="text-xs">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {u.nama} ({u.username})
                          </p>
                          <p className="text-[#64748B] dark:text-slate-400">
                            {u.email} · {unit?.nama ?? '-'} · {u.jabatan}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                          value={chosenRole}
                          onChange={(e) => {
                            const nextRole = e.target.value as UserRole;
                            setPendingRoleMap((p) => ({ ...p, [u.id]: nextRole }));
                            if (nextRole === 'PENGELOLA_ASET' && chosenAuth === 'NONE') {
                              setPendingAuthMap((p) => ({ ...p, [u.id]: 'SEMUA' }));
                            }
                          }}
                          className="h-9 rounded-lg border border-[#E5EAF1] px-2.5 dark:border-slate-700 dark:bg-slate-800"
                        >
                          {Object.entries(ROLE_LABELS)
                            .filter(([k]) => k !== 'TAMU')
                            .map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                        </select>

                        {chosenRole === 'PENGELOLA_ASET' && (
                          <select
                            value={chosenAuth === 'NONE' ? 'SEMUA' : chosenAuth}
                            onChange={(e) =>
                              setPendingAuthMap((p) => ({
                                ...p,
                                [u.id]: e.target.value as AssetAuthority,
                              }))
                            }
                            className="h-9 rounded-lg border border-[#E5EAF1] px-2.5 dark:border-slate-700 dark:bg-slate-800"
                          >
                            {Object.entries(ASSET_AUTHORITY_LABELS)
                              .filter(([k]) => k !== 'NONE')
                              .map(([k, label]) => (
                                <option key={k} value={k}>
                                  {label}
                                </option>
                              ))}
                          </select>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            updateUserAdmin(u.id, {
                              role: chosenRole,
                              kewenanganAset: chosenRole === 'PENGELOLA_ASET' ? chosenAuth : 'NONE',
                              status: 'AKTIF',
                              alasan: 'Persetujuan registrasi oleh Admin',
                            })
                          }
                          className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateUserAdmin(u.id, {
                              status: 'NONAKTIF',
                              alasan: 'Pendaftaran ditolak Admin',
                            })
                          }
                          className="inline-flex h-9 items-center gap-1 rounded-lg bg-red-600 px-3 font-semibold text-white hover:bg-red-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                        {adminAccess && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditUserModal(u)}
                              title="Ubah data pendaftar"
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteUserModal(u)}
                              title="Hapus akun pendaftar"
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Daftar Seluruh Pengguna */}
          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                  Daftar Pengguna Terdaftar
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Menampilkan {registeredUsers.length} pengguna aktif/nonaktif (10 item per halaman)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {adminAccess && (
                  <button
                    type="button"
                    onClick={openCreateUserModal}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#183D6B]"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#D9AA43]" />
                    <span>Rekam User</span>
                  </button>
                )}
                <TablePagination
                  page={safeUsersPage}
                  totalPages={totalUsersPages}
                  onPageChange={setUsersPage}
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="py-2.5 pr-3 font-medium">Pengguna</th>
                    <th className="py-2.5 pr-3 font-medium">Unit Organisasi</th>
                    <th className="py-2.5 pr-3 font-medium">Peran (Role)</th>
                    <th className="py-2.5 pr-3 font-medium">Kewenangan Aset</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {pagedUsers.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id}>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              src={u.fotoUrl}
                              name={u.nama}
                              className="h-8 w-8 shrink-0 rounded-full object-cover"
                              fallbackClassName="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#092653] text-[11px] font-bold text-[#D9AA43]"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900 dark:text-white">
                                {u.nama}
                                {isSelf && (
                                  <span className="ml-1.5 rounded bg-[#092653]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#092653] dark:bg-[#D9AA43]/20 dark:text-[#D9AA43]">
                                    Anda
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
                                @{u.username} · {u.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <select
                            value={u.unitId}
                            onChange={(e) => updateUserAdmin(u.id, { unitId: e.target.value })}
                            className="h-8 rounded-lg border border-[#E5EAF1] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                          >
                            {data.units.map((un) => (
                              <option key={un.id} value={un.id}>
                                {un.nama}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 pr-3">
                          <select
                            value={u.role}
                            disabled={isSelf}
                            onChange={(e) => {
                              const nextRole = e.target.value as UserRole;
                              updateUserAdmin(u.id, {
                                role: nextRole,
                                kewenanganAset:
                                  nextRole === 'PENGELOLA_ASET'
                                    ? u.kewenanganAset === 'NONE'
                                      ? 'SEMUA'
                                      : u.kewenanganAset
                                    : 'NONE',
                              });
                            }}
                            className="h-8 rounded-lg border border-[#E5EAF1] bg-white px-2 text-xs disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                          >
                            {Object.entries(ROLE_LABELS)
                              .filter(([k]) => k !== 'TAMU')
                              .map(([k, label]) => (
                                <option key={k} value={k}>
                                  {label}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="py-3 pr-3">
                          {u.role === 'PENGELOLA_ASET' ? (
                            <select
                              value={u.kewenanganAset === 'NONE' ? 'SEMUA' : u.kewenanganAset}
                              onChange={(e) =>
                                updateUserAdmin(u.id, { kewenanganAset: e.target.value as AssetAuthority })
                              }
                              className="h-8 rounded-lg border border-[#E5EAF1] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                            >
                              {Object.entries(ASSET_AUTHORITY_LABELS)
                                .filter(([k]) => k !== 'NONE')
                                .map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <select
                            value={u.status}
                            disabled={isSelf}
                            onChange={(e) =>
                              updateUserAdmin(u.id, { status: e.target.value as UserStatus })
                            }
                            className={`h-8 rounded-lg border px-2 text-xs font-semibold disabled:opacity-60 ${
                              u.status === 'AKTIF'
                                ? 'border-emerald-200 text-emerald-700 dark:border-emerald-900 dark:text-emerald-400'
                                : 'border-red-200 text-red-600 dark:border-red-900 dark:text-red-400'
                            } bg-white dark:bg-slate-800`}
                          >
                            <option value="AKTIF">AKTIF</option>
                            <option value="NONAKTIF">NONAKTIF</option>
                          </select>
                        </td>
                        <td className="py-3 text-right">
                          {adminAccess && (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditUserModal(u)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#092653] transition-colors hover:bg-[#F3F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Pencil className="h-3.5 w-3.5 text-[#D9AA43]" />
                                <span>Ubah</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSelf}
                                title={isSelf ? 'Tidak dapat menghapus akun yang sedang login' : `Hapus ${u.nama}`}
                                onClick={() => openDeleteUserModal(u)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/50 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'AUDIT' && (
        <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#D9AA43]" />
              <div>
                <h2 className="font-display text-base font-bold text-[#092653] dark:text-white">
                  Jejak Audit Aktivitas Sistem
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Menampilkan {data.auditLogs.length} catatan aktivitas (10 item per halaman)
                </p>
              </div>
            </div>
            <TablePagination
              page={safeAuditPage}
              totalPages={totalAuditPages}
              onPageChange={setAuditPage}
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                  <th className="py-2 pr-3 font-medium">Waktu</th>
                  <th className="py-2 pr-3 font-medium">Aktor & Peran</th>
                  <th className="py-2 pr-3 font-medium">Aksi & Entitas</th>
                  <th className="py-2 pr-3 font-medium">Detail Perubahan</th>
                  <th className="py-2 font-medium">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                {pagedAuditLogs.map((log) => (
                  <tr key={log.id} className="odd:bg-white even:bg-[#F8FAFC] dark:odd:bg-slate-900 dark:even:bg-slate-900/60">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">
                      {log.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{log.userNama}</p>
                      <p className="text-[10px] text-slate-500">{ROLE_LABELS[log.role]}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#092653] dark:text-[#D9AA43]">
                      {log.aksi} ({log.entitas})
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">
                      {log.detailPerubahan}
                    </td>
                    <td className="py-2.5 text-slate-500">{log.alasan || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Rekam / Ubah User (Khusus Administrator) */}
      {adminAccess && (
        <ModalShell
          isOpen={userModalOpen}
          onClose={() => setUserModalOpen(false)}
          title={editingUser ? 'Ubah Data Pengguna' : 'Rekam Pengguna Baru'}
          subtitle={
            editingUser
              ? `Mengubah profil, peran, atau kata sandi akun @${editingUser.username}`
              : 'Tambahkan akun pegawai/pimpinan secara langsung (khusus Administrator)'
          }
          maxWidthClass="max-w-xl"
        >
          <form onSubmit={handleSubmitUserModal} className="space-y-4 text-xs">
            {userModalError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {userModalError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#E5EAF1] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <UserAvatar
                src={formRemovePhoto ? undefined : formFotoPreview || editingUser?.fotoUrl}
                name={formNama || 'Pengguna'}
                className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[#D9AA43]"
                fallbackClassName="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#092653] font-display text-base font-bold text-[#D9AA43] ring-2 ring-[#D9AA43]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#092653] bg-white px-3 font-semibold text-[#092653] hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
                  <Upload className="h-3.5 w-3.5 text-[#D9AA43]" />
                  <span>{formFotoFile ? formFotoFile.name : 'Pilih Foto Profil'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
                </label>
                {editingUser && (editingUser.fotoUrl || formFotoPreview) && !formRemovePhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormFotoFile(null);
                      setFormFotoPreview('');
                      setFormRemovePhoto(true);
                    }}
                    className="h-9 rounded-xl border border-red-200 bg-white px-3 font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400"
                  >
                    Hapus Foto
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  placeholder="Nama lengkap beserta gelar"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Username *</label>
                <input
                  type="text"
                  required
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  placeholder="contoh: budi.santoso"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium">Email *</label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="nama@djpb.kemenkeu.go.id"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">No. HP / WhatsApp</label>
                <input
                  type="tel"
                  value={formNoHp}
                  onChange={(e) => setFormNoHp(e.target.value)}
                  placeholder="62812xxxxxxxx"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium">Jabatan</label>
                <input
                  type="text"
                  value={formJabatan}
                  onChange={(e) => setFormJabatan(e.target.value)}
                  placeholder="contoh: Kepala Seksi / Pelaksana"
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Unit Organisasi *</label>
                <select
                  value={formUnitId}
                  onChange={(e) => setFormUnitId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  {data.units.map((un) => (
                    <option key={un.id} value={un.id}>
                      {un.kode} · {un.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-medium">Peran (Role) *</label>
                <select
                  value={formRole}
                  disabled={editingUser?.id === currentUser?.id}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setFormRole(nextRole);
                    if (nextRole === 'PENGELOLA_ASET' && formAuth === 'NONE') {
                      setFormAuth('SEMUA');
                    }
                  }}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                >
                  {Object.entries(ROLE_LABELS)
                    .filter(([k]) => k !== 'TAMU')
                    .map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>

              {formRole === 'PENGELOLA_ASET' && (
                <div>
                  <label className="mb-1 block font-medium">Kewenangan Aset *</label>
                  <select
                    value={formAuth === 'NONE' ? 'SEMUA' : formAuth}
                    onChange={(e) => setFormAuth(e.target.value as AssetAuthority)}
                    className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {Object.entries(ASSET_AUTHORITY_LABELS)
                      .filter(([k]) => k !== 'NONE')
                      .map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block font-medium">Status Akun *</label>
                <select
                  value={formStatus}
                  disabled={editingUser?.id === currentUser?.id}
                  onChange={(e) => setFormStatus(e.target.value as UserStatus)}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white px-3 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="AKTIF">AKTIF</option>
                  <option value="PENDING">PENDING</option>
                  <option value="NONAKTIF">NONAKTIF</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block font-medium">
                {editingUser ? 'Password Baru (opsional, min. 6 karakter)' : 'Password Awal (min. 6 karakter) *'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required={!editingUser}
                  minLength={editingUser ? undefined : 6}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder={editingUser ? 'Kosongkan jika tidak mengubah password' : 'Minimal 6 karakter'}
                  className="h-10 w-full rounded-xl border border-[#E5EAF1] bg-white pl-3 pr-10 dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Tampilkan password"
                  className="absolute right-2.5 top-2 flex h-6 w-6 items-center justify-center text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#E5EAF1] pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={userModalBusy}
                className="h-10 rounded-xl bg-[#092653] px-5 font-semibold text-white hover:bg-[#183D6B] disabled:opacity-50"
              >
                {userModalBusy ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Rekam User'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Modal Konfirmasi Hapus User (Khusus Administrator) */}
      {adminAccess && (
        <ModalShell
          isOpen={!!deletingUser}
          onClose={() => setDeletingUser(null)}
          title="Hapus Akun Pengguna"
          maxWidthClass="max-w-md"
        >
          {deletingUser && (
            <div className="space-y-4 text-xs">
              {deleteError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {deleteError}
                </div>
              )}
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-slate-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-slate-200">
                <p>
                  Apakah Anda yakin ingin menghapus akun pengguna{' '}
                  <strong className="text-[#092653] dark:text-white">{deletingUser.nama}</strong>{' '}
                  (<span className="font-mono">@{deletingUser.username}</span>)?
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Tindakan ini akan menghapus akun dari daftar pengguna dan tercatat pada Audit Log sistem.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingUser(null)}
                  className="h-10 rounded-xl border border-[#E5EAF1] px-4 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={handleConfirmDeleteUser}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-4 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{deleteBusy ? 'Menghapus...' : 'Ya, Hapus User'}</span>
                </button>
              </div>
            </div>
          )}
        </ModalShell>
      )}
    </div>
  );
};

