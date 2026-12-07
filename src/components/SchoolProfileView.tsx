import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowDownToLine,
  Check,
  Code2,
  Copy,
  Download,
  ImagePlus,
  PlugZap,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PermitLetter, SchoolProfile, Student, UserAccount, UserRole } from '../types';
import { apiRequest, fileToImageDataUrl, triggerTextDownload } from '../utils/api';
import { DEFAULT_SCHOOL_LOGO, resolveLogoUrl, serializeLogoUrl } from '../utils/assets';
import { generateGasIndexHtml, generateGoogleAppsScriptCode } from '../utils/gasTemplate';
import { validateGasUrl } from '../utils/letterLogic';

interface SchoolProfileViewProps {
  school: SchoolProfile;
  userRole: UserRole;
  onSchoolUpdated: (school: SchoolProfile) => void;
  onPulledData: (payload: {
    school: SchoolProfile;
    students: Student[];
    letters: PermitLetter[];
    users?: UserAccount[];
  }) => void;
}

const DEFAULT_LOGO = DEFAULT_SCHOOL_LOGO;

export function SchoolProfileView({
  school,
  userRole,
  onSchoolUpdated,
  onPulledData,
}: SchoolProfileViewProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const kopInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<SchoolProfile>(school);
  const [activeTab, setActiveTab] = useState<'identity' | 'gas'>('identity');
  const [gasFileTab, setGasFileTab] = useState<'code' | 'html'>('code');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [copiedGas, setCopiedGas] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canEdit = userRole === 'Admin' || userRole === 'Tata Usaha';

  const handleUploadImage = async (
    file: File | undefined,
    field: 'logoUrl' | 'kopSuratUrl',
    maxWidth: number,
  ) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await fileToImageDataUrl(file, maxWidth, 0.9);
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca gambar.');
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMessage(null);

    const urlCheck = validateGasUrl(form.gasWebAppUrl);
    if (!urlCheck.valid) {
      setErrorMsg(urlCheck.reason ?? 'URL GAS tidak valid.');
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form, logoUrl: serializeLogoUrl(form.logoUrl) };
      const res = await apiRequest<{ school: SchoolProfile }>('/api/school', {
        method: 'PUT',
        body: payload,
      });
      const resolved = { ...res.school, logoUrl: resolveLogoUrl(res.school.logoUrl) };
      setForm(resolved);
      onSchoolUpdated(resolved);
      setStatusMessage('Profil identitas sekolah & kop surat berhasil disimpan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan profil sekolah.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestGas = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    setTesting(true);
    try {
      const res = await apiRequest<{ ok: boolean; service: string }>('/api/gas/test', {
        method: 'POST',
        body: { gasWebAppUrl: form.gasWebAppUrl },
      });
      setStatusMessage(`Koneksi berhasil: ${res.service}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menguji koneksi Google Apps Script.');
    } finally {
      setTesting(false);
    }
  };

  const handleSyncGas = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    setSyncing(true);
    try {
      await apiRequest<{ ok: boolean }>('/api/gas/sync', { method: 'POST' });
      setStatusMessage('Data siswa, surat izin, user, dan profil berhasil dikirim ke Google Sheets.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal sinkronisasi ke Google Apps Script.');
    } finally {
      setSyncing(false);
    }
  };

  const handlePullGas = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    setPulling(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        school: SchoolProfile;
        students: Student[];
        letters: PermitLetter[];
        users?: UserAccount[];
      }>('/api/gas/pull', { method: 'POST' });
      setForm(res.school);
      onPulledData({
        school: res.school,
        students: res.students,
        letters: res.letters,
        users: res.users,
      });
      setStatusMessage(
        `Berhasil menarik ${res.students.length} data siswa dan ${res.letters.length} surat dari Google Sheet.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheet.');
    } finally {
      setPulling(false);
    }
  };

  const handleExportBackup = async () => {
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const snapshot = await apiRequest<Record<string, unknown>>('/api/snapshot/export');
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerTextDownload(
        `cadangan-sik-sekolah-${dateStr}.json`,
        JSON.stringify(snapshot, null, 2),
        'application/json;charset=utf-8;',
      );
      setStatusMessage('Berkas cadangan data (.json) berhasil diunduh untuk dipindah ke browser lain.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengekspor cadangan data.');
    }
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const res = await apiRequest<{
        ok: boolean;
        school: SchoolProfile;
        students: Student[];
        letters: PermitLetter[];
        users?: UserAccount[];
      }>('/api/snapshot/restore', {
        method: 'POST',
        body: parsed,
      });
      setForm(res.school);
      onPulledData({
        school: res.school,
        students: res.students,
        letters: res.letters,
        users: res.users,
      });
      setStatusMessage(
        `Cadangan dipulihkan: ${res.students.length} siswa dan ${res.letters.length} surat izin aktif di browser ini.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor berkas cadangan (.json).');
    }
  };

  const gasCode = generateGoogleAppsScriptCode(form);
  const gasHtml = generateGasIndexHtml(form);
  const displayedCode = gasFileTab === 'code' ? gasCode : gasHtml;
  const displayedFilename = gasFileTab === 'code' ? 'Code.gs' : 'Index.html';

  const handleCopyGas = async () => {
    try {
      await navigator.clipboard.writeText(displayedCode);
      setCopiedGas(true);
      setTimeout(() => setCopiedGas(false), 2000);
    } catch {
      setErrorMsg(`Gagal menyalin otomatis. Gunakan tombol Unduh ${displayedFilename}.`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Profil Identitas Sekolah &amp; Kop Surat
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sesuaikan identitas sekolah, logo halaman login, gambar kop surat resmi, serta skrip Google Apps Script &amp; Google Sheet.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('identity')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'identity'
                ? 'bg-white text-[#0F4C75] shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Identitas &amp; Kop Surat
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gas')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'gas'
                ? 'bg-white text-[#0F4C75] shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Google Apps Script &amp; Sheet
          </button>
        </div>
      </div>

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

      {activeTab === 'identity' ? (
        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Editable Fields */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Data Identitas Sekolah</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="sch-header" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Instansi / Dinas Pembina
                </label>
                <input
                  id="sch-header"
                  disabled={!canEdit}
                  value={form.institutionHeader}
                  onChange={(e) => setForm({ ...form, institutionHeader: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="sch-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Sekolah *
                </label>
                <input
                  id="sch-name"
                  required
                  disabled={!canEdit}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="sch-npsn" className="block text-xs font-medium text-slate-700 mb-1">
                  NPSN
                </label>
                <input
                  id="sch-npsn"
                  disabled={!canEdit}
                  value={form.npsn}
                  onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="sch-city" className="block text-xs font-medium text-slate-700 mb-1">
                  Kota / Kabupaten
                </label>
                <input
                  id="sch-city"
                  disabled={!canEdit}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="sch-address" className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Lengkap Sekolah
                </label>
                <input
                  id="sch-address"
                  disabled={!canEdit}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="sch-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Telepon
                </label>
                <input
                  id="sch-phone"
                  disabled={!canEdit}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="sch-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email Resmi
                </label>
                <input
                  id="sch-email"
                  type="email"
                  disabled={!canEdit}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="sch-website" className="block text-xs font-medium text-slate-700 mb-1">
                  Website Sekolah
                </label>
                <input
                  id="sch-website"
                  disabled={!canEdit}
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="www.sekolah.sch.id"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="sch-head" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Kepala Sekolah
                </label>
                <input
                  id="sch-head"
                  disabled={!canEdit}
                  value={form.headmasterName}
                  onChange={(e) => setForm({ ...form, headmasterName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="sch-nip" className="block text-xs font-medium text-slate-700 mb-1">
                  NIP Kepala Sekolah
                </label>
                <input
                  id="sch-nip"
                  disabled={!canEdit}
                  value={form.headmasterNip}
                  onChange={(e) => setForm({ ...form, headmasterNip: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums disabled:bg-slate-50"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="sch-unit" className="block text-xs font-medium text-slate-700 mb-1">
                  Kode Unit Sekolah
                </label>
                <input
                  id="sch-unit"
                  disabled={!canEdit}
                  value={form.letterUnitCode}
                  onChange={(e) => setForm({ ...form, letterUnitCode: e.target.value })}
                  placeholder="SMKN1"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-50"
                />
              </div>
            </div>

            {canEdit && (
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Menyimpan...' : 'Simpan Profil Sekolah'}
                </button>
              </div>
            )}
          </div>

          {/* Right: Logo & Kop Surat Image Uploaders */}
          <div className="lg:col-span-5 space-y-6">
            {/* Logo Sekolah */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Logo Sekolah</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tampil di halaman Login, sidebar aplikasi, dan kop surat bawaan.
                </p>
              </div>

              <div className="flex items-center gap-4">
                <div className="h-24 w-24 rounded-lg border border-slate-200 bg-slate-50 p-2 flex items-center justify-center shrink-0">
                  <img
                    src={resolveLogoUrl(form.logoUrl)}
                    alt="Logo Sekolah"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </div>
                {canEdit && (
                  <div className="flex flex-col gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadImage(e.target.files?.[0], 'logoUrl', 512);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      Unggah Logo Baru
                    </button>
                    {form.logoUrl !== DEFAULT_LOGO && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoUrl: DEFAULT_LOGO })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Pakai Logo Bawaan
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Unggah Gambar Kop Surat */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Gambar Kop Surat Resmi</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Opsional: unggah gambar kop surat banner (lebar penuh) untuk menggantikan kop teks otomatis saat cetak surat.
                </p>
              </div>

              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
                {form.kopSuratUrl ? (
                  <img
                    src={form.kopSuratUrl}
                    alt="Pratinjau Kop Surat"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-32 object-contain mx-auto"
                  />
                ) : (
                  <p className="text-xs text-slate-500 py-4">
                    Belum ada gambar kop surat khusus. Sistem menggunakan kop surat otomatis dari Logo &amp; Identitas Sekolah.
                  </p>
                )}
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={kopInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      handleUploadImage(e.target.files?.[0], 'kopSuratUrl', 1400);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => kopInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Unggah Gambar Kop Surat
                  </button>
                  {form.kopSuratUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, kopSuratUrl: '' })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 px-3 py-2 text-xs font-medium text-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hapus Kop Gambar
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </form>
      ) : (
        /* Google Apps Script & Google Sheet Integration Panel */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Koneksi Google Apps Script Web App
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Hubungkan aplikasi ini dengan Google Sheet sekolah Anda melalui URL deployment Web App Google Apps Script (<code className="font-mono">/exec</code>).
              </p>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="gas-url" className="block text-xs font-medium text-slate-700 mb-1">
                  URL Web App Google Apps Script
                </label>
                <input
                  id="gas-url"
                  type="url"
                  disabled={!canEdit}
                  value={form.gasWebAppUrl}
                  onChange={(e) => setForm({ ...form, gasWebAppUrl: e.target.value })}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono disabled:bg-slate-50"
                />
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    Simpan URL
                  </button>
                  <button
                    type="button"
                    disabled={testing || !form.gasWebAppUrl}
                    onClick={handleTestGas}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                    {testing ? 'Menguji...' : 'Uji Koneksi'}
                  </button>
                  <button
                    type="button"
                    disabled={syncing || !form.gasWebAppUrl}
                    onClick={handleSyncGas}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {syncing ? 'Mengirim...' : 'Kirim ke Sheet'}
                  </button>
                  <button
                    type="button"
                    disabled={pulling || !form.gasWebAppUrl}
                    onClick={handlePullGas}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                    {pulling ? 'Menarik...' : 'Tarik dari Sheet'}
                  </button>
                </div>
              )}
            </form>

            <div className="border-t border-slate-200 pt-4 space-y-2 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Langkah Pemasangan di Google Sheets:</p>
              <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                <li>Buat Google Sheet baru lalu buka <strong>Ekstensi &rarr; Apps Script</strong>.</li>
                <li>Tempel <code className="font-mono">Code.gs</code> (dan opsional <code className="font-mono">Index.html</code> untuk web standalone di Apps Script).</li>
                <li>Jalankan fungsi <code className="font-mono">setupDatabase</code> sekali untuk membuat tab <em>Users, Siswa, SuratIzin, ProfilSekolah</em>.</li>
                <li>Pilih <strong>Terapkan &rarr; Deployment Baru &rarr; Aplikasi Web</strong> (Akses: <em>Siapa saja</em>).</li>
                <li>Tempel URL <code className="font-mono">/exec</code> di atas, klik <strong>Simpan URL</strong> (otomatis menyinkronkan perubahan ke Sheet &amp; menambahkan <code className="font-mono">?gas=...</code> di tautan).</li>
              </ol>
            </div>

            {canEdit && (
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">Cadangan Data Lintas Browser (.json)</p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Jika belum memakai Google Sheet, ekspor cadangan penuh (termasuk logo, kop surat, user, siswa, dan surat) atau pakai tombol <strong>Salin Link</strong> di bagian atas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Ekspor Cadangan (.json)
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      handleImportBackup(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Impor Cadangan (.json)
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setGasFileTab('code')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer ${
                    gasFileTab === 'code' ? 'bg-white text-[#0F4C75] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Code.gs
                </button>
                <button
                  type="button"
                  onClick={() => setGasFileTab('html')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer ${
                    gasFileTab === 'html' ? 'bg-white text-[#0F4C75] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Index.html
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyGas}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  {copiedGas ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Salin Kode
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextDownload(
                      displayedFilename,
                      displayedCode,
                      gasFileTab === 'code' ? 'text/plain;charset=utf-8;' : 'text/html;charset=utf-8;',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Unduh {displayedFilename}
                </button>
              </div>
            </div>
            <pre className="p-4 text-xs font-mono text-slate-800 bg-slate-50/50 overflow-x-auto max-h-[480px] leading-relaxed">
              <code>{displayedCode}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
