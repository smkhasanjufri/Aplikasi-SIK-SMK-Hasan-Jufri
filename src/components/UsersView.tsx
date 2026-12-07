import { useState, type FormEvent } from 'react';
import { Pencil, Shield, Trash2, UserCheck, UserPlus, UserX } from 'lucide-react';
import type { UserAccount, UserRole } from '../types';
import { apiRequest } from '../utils/api';

interface UsersViewProps {
  users: UserAccount[];
  currentUser: UserAccount;
  onUserAdded: (user: UserAccount) => void;
  onUserUpdated: (user: UserAccount) => void;
  onUserDeleted: (id: string) => void;
}

export function UsersView({
  users,
  currentUser,
  onUserAdded,
  onUserUpdated,
  onUserDeleted,
}: UsersViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>('Guru Piket');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAdmin = currentUser.role === 'Admin';

  const resetForm = () => {
    setEditingUser(null);
    setName('');
    setUsername('');
    setRole('Guru Piket');
    setPassword('');
  };

  const startEdit = (target: UserAccount) => {
    setEditingUser(target);
    setName(target.name);
    setUsername(target.username);
    setRole(target.role);
    setPassword('');
    setShowAdd(true);
    setErrorMsg(null);
    setStatusMessage(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      if (editingUser) {
        const res = await apiRequest<{ user: UserAccount }>(`/api/users/${editingUser.id}`, {
          method: 'PATCH',
          body: {
            name,
            role,
            password: password.trim() ? password : undefined,
          },
        });
        onUserUpdated(res.user);
        setStatusMessage(`Data pengguna "${res.user.name}" berhasil diperbarui.`);
      } else {
        const res = await apiRequest<{ user: UserAccount }>('/api/users', {
          method: 'POST',
          body: { name, username, role, password },
        });
        onUserAdded(res.user);
        setStatusMessage(`Pengguna "${res.user.name}" (${res.user.role}) berhasil ditambahkan.`);
      }
      resetForm();
      setShowAdd(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data pengguna.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (target: UserAccount) => {
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ user: UserAccount }>(`/api/users/${target.id}`, {
        method: 'PATCH',
        body: { active: !target.active },
      });
      onUserUpdated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status pengguna.');
    }
  };

  const handleDelete = async (target: UserAccount) => {
    setErrorMsg(null);
    try {
      await apiRequest(`/api/users/${target.id}`, { method: 'DELETE' });
      onUserDeleted(target.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Manajemen User ({users.length})
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola akun akses petugas piket, tata usaha, kepala sekolah, dan administrator sistem.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowAdd((prev) => !prev);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-4 py-2 text-sm font-semibold text-white shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Tambah User
          </button>
        )}
      </div>

      {!isAdmin && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-center gap-2">
          <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
          Anda masuk sebagai <strong>{currentUser.role}</strong>. Penambahan atau perubahan pengguna hanya dapat dilakukan oleh Administrator.
        </div>
      )}

      {statusMessage && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {statusMessage}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {showAdd && isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              {editingUser ? `Edit Pengguna (@${editingUser.username})` : 'Tambah Akun Petugas Baru'}
            </h2>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowAdd(false);
              }}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Tutup
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="usr-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                id="usr-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Ibu Rina, S.Pd"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="usr-username" className="block text-xs font-medium text-slate-700 mb-1">
                Username *
              </label>
              <input
                id="usr-username"
                required
                disabled={Boolean(editingUser)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="rina.piket"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-50"
              />
            </div>
            <div>
              <label htmlFor="usr-role" className="block text-xs font-medium text-slate-700 mb-1">
                Peran / Jabatan *
              </label>
              <select
                id="usr-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Guru Piket">Guru Piket</option>
                <option value="Tata Usaha">Tata Usaha</option>
                <option value="Kepala Sekolah">Kepala Sekolah</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
            <div>
              <label htmlFor="usr-pass" className="block text-xs font-medium text-slate-700 mb-1">
                {editingUser ? 'Kata Sandi Baru (Opsional)' : 'Kata Sandi *'}
              </label>
              <input
                id="usr-pass"
                type="password"
                required={!editingUser}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingUser ? 'Kosongkan jika tetap' : 'Minimal 6 karakter'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : editingUser ? 'Perbarui User' : 'Simpan User'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Nama Petugas</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Peran</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {u.name}
                      {isSelf && (
                        <span className="ml-2 text-xs font-normal text-slate-500">(Anda)</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">{u.username}</td>
                    <td className="py-3 px-4 text-slate-700">{u.role}</td>
                    <td className="py-3 px-4">
                      {u.active ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          Nonaktif
                        </span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(u)}
                            aria-label={`Edit user ${u.username}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-[#0F4C75] hover:border-slate-300 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(u)}
                                className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                              >
                                {u.active ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(u)}
                                aria-label={`Hapus user ${u.username}`}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
