import { useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, ImagePlus, Lock, RotateCcw, ShieldCheck, UserPlus } from 'lucide-react';
import type { PublicSchoolInfo, UserAccount } from '../types';
import { apiRequest, fileToImageDataUrl, setAuthToken } from '../utils/api';
import { DEFAULT_SCHOOL_LOGO, resolveLogoUrl } from '../utils/assets';

interface LoginViewProps {
  schoolInfo: PublicSchoolInfo;
  onSchoolLogoUpdated: (newLogoUrl: string) => void;
  onAuthenticated: (user: UserAccount) => void;
}

const DEFAULT_LOGO = DEFAULT_SCHOOL_LOGO;

export function LoginView({
  schoolInfo,
  onSchoolLogoUpdated,
  onAuthenticated,
}: LoginViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [logoPreview, setLogoPreview] = useState(resolveLogoUrl(schoolInfo.logoUrl));
  const [logoStatus, setLogoStatus] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setLogoError(null);
    setLogoStatus(null);
    try {
      const dataUrl = await fileToImageDataUrl(file, 512, 0.9);
      setLogoPreview(dataUrl);
      setLogoImgFailed(false);

      if (schoolInfo.needsSetup) {
        const res = await apiRequest<{ logoUrl: string }>('/api/public/logo', {
          method: 'POST',
          body: { logoUrl: dataUrl },
        });
        onSchoolLogoUpdated(res.logoUrl);
        setLogoStatus('Logo sekolah diperbarui.');
      } else {
        onSchoolLogoUpdated(dataUrl);
        setLogoStatus('Pratinjau logo diterapkan. Masuk sebagai Admin/TU untuk menyimpan permanen di Profil Sekolah.');
      }
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memuat gambar logo.');
    }
  };

  const handleResetLogo = async () => {
    setLogoError(null);
    setLogoStatus(null);
    setLogoPreview(DEFAULT_LOGO);
    setLogoImgFailed(false);
    if (schoolInfo.needsSetup) {
      try {
        await apiRequest('/api/public/logo', {
          method: 'POST',
          body: { logoUrl: DEFAULT_LOGO },
        });
        onSchoolLogoUpdated(DEFAULT_LOGO);
        setLogoStatus('Logo dikembalikan ke bawaan.');
      } catch (err) {
        setLogoError(err instanceof Error ? err.message : 'Gagal mereset logo.');
      }
    } else {
      onSchoolLogoUpdated(DEFAULT_LOGO);
      setLogoStatus('Pratinjau logo dikembalikan ke bawaan.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (schoolInfo.needsSetup) {
        const data = await apiRequest<{ user: UserAccount; token: string }>('/api/auth/claim-admin', {
          method: 'POST',
          body: { name, username, password },
        });
        setAuthToken(data.token);
        onAuthenticated(data.user);
      } else {
        const data = await apiRequest<{ user: UserAccount; token: string }>('/api/auth/login', {
          method: 'POST',
          body: { username, password },
        });
        setAuthToken(data.token);
        onAuthenticated(data.user);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_14px_34px_rgba(11,29,51,0.08)] grid grid-cols-1 md:grid-cols-12">
        {/* Left Brand & Editable Logo Panel */}
        <section className="md:col-span-5 bg-gradient-to-br from-[#0B1D33] via-[#102F4F] to-[#0D5C63] text-white p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium tracking-wider text-teal-200/90 uppercase">
              {schoolInfo.institutionHeader || 'Sistem Administrasi Sekolah'}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white text-balance">
              {schoolInfo.name}
            </h1>
            <p className="mt-1 text-sm text-slate-200/90">
              Portal Surat Izin Siswa &amp; Persetujuan SIK Terpadu
            </p>
          </div>

          <div className="my-8 flex flex-col items-center text-center">
            <div className="relative h-32 w-32 rounded-xl bg-white p-2.5 flex items-center justify-center shadow-sm border border-white/25">
              {!logoImgFailed ? (
                <img
                  src={logoPreview}
                  alt={`Logo ${schoolInfo.name}`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoImgFailed(true)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <ShieldCheck className="h-14 w-14 text-[#0F4C75]" aria-hidden="true" />
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                aria-label="Unggah Logo Sekolah"
                onChange={(e) => {
                  handleLogoUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                Ubah Logo Sekolah
              </button>
              {logoPreview !== DEFAULT_LOGO && (
                <button
                  type="button"
                  onClick={handleResetLogo}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                  aria-label="Kembalikan logo bawaan"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>

            {logoStatus && (
              <p className="mt-2.5 text-xs text-emerald-200 max-w-xs">{logoStatus}</p>
            )}
            {logoError && (
              <p className="mt-2.5 text-xs text-red-200 max-w-xs">{logoError}</p>
            )}
          </div>

          <div className="border-t border-white/15 pt-4 text-xs text-slate-200/85 flex items-center justify-between">
            <span>{schoolInfo.city || 'Indonesia'}</span>
            <span>Database Google Sheet &amp; GAS Ready</span>
          </div>
        </section>

        {/* Right Form Panel */}
        <section className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto">
            {schoolInfo.needsSetup ? (
              <div className="mb-6">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1 mb-3">
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Pengaturan Awal Sistem
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  Aktivasi Akun Administrator Pertama
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Buat akun Admin utama sekolah untuk mengelola data siswa, pengguna, dan surat izin.
                </p>
              </div>
            ) : (
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-900">Masuk ke Portal SIK</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Gunakan username dan kata sandi petugas piket, tata usaha, atau administrator.
                </p>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {schoolInfo.needsSetup && (
                <div>
                  <label htmlFor="setup-name" className="block text-sm font-medium text-slate-700 mb-1">
                    Nama Lengkap Admin
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Budi Santoso, S.Kom"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none focus:ring-2 focus:ring-[#0F4C75]/20"
                  />
                </div>
              )}

              <div>
                <label htmlFor="login-username" className="block text-sm font-medium text-slate-700 mb-1">
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={schoolInfo.needsSetup ? 'admin' : 'Masukkan username'}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none focus:ring-2 focus:ring-[#0F4C75]/20"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1">
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={schoolInfo.needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={schoolInfo.needsSetup ? 'Minimal 6 karakter' : 'Masukkan kata sandi'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none focus:ring-2 focus:ring-[#0F4C75]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors cursor-pointer"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? 'Memproses...'
                  : schoolInfo.needsSetup
                    ? 'Aktifkan Admin & Masuk'
                    : 'Masuk ke Sistem'}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
