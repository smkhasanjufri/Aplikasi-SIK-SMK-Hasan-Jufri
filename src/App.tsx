import { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  CheckSquare,
  FilePlus2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Share2,
  UserCog,
  X,
} from 'lucide-react';
import { ApprovalsView } from './components/ApprovalsView';
import { CreateLetterView } from './components/CreateLetterView';
import { DashboardView } from './components/DashboardView';
import { HistoryPrintView } from './components/HistoryPrintView';
import { LoginView } from './components/LoginView';
import { SchoolProfileView } from './components/SchoolProfileView';
import { StudentsView } from './components/StudentsView';
import { UsersView } from './components/UsersView';
import type {
  AppBootstrapData,
  NavSection,
  PermitLetter,
  PublicSchoolInfo,
  SchoolProfile,
  Student,
  UserAccount,
} from './types';
import { apiRequest, setAuthToken } from './utils/api';
import { DEFAULT_SCHOOL_LOGO, resolveLogoUrl } from './utils/assets';
import {
  encodeSnapshotToUrl,
  extractSnapshotFromLocation,
  syncGasUrlInAddressBar,
  type ShareableSnapshotPayload,
} from './utils/shareSync';

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create-letter', label: 'Buat Surat Izin', icon: FilePlus2 },
  { id: 'approvals', label: 'Persetujuan SIK', icon: CheckSquare },
  { id: 'history', label: 'Riwayat & Cetak', icon: FileText },
  { id: 'students', label: 'Data Siswa', icon: GraduationCap },
  { id: 'users', label: 'Manajemen User', icon: UserCog },
  { id: 'school-profile', label: 'Profil Sekolah', icon: Building2 },
];

export default function App() {
  const [loading, setLoading] = useState(true);
  const [publicSchool, setPublicSchool] = useState<PublicSchoolInfo>({
    name: 'SMK Negeri 1 Nusantara',
    institutionHeader: 'PEMERINTAH PROVINSI · DINAS PENDIDIKAN',
    city: 'Jakarta Barat',
    logoUrl: DEFAULT_SCHOOL_LOGO,
    needsSetup: true,
  });

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [letters, setLetters] = useState<PermitLetter[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [syncingFromSheet, setSyncingFromSheet] = useState(false);

  const loadBootstrap = async () => {
    const data = await apiRequest<AppBootstrapData>('/api/bootstrap');
    const resolvedSchool = { ...data.school, logoUrl: resolveLogoUrl(data.school.logoUrl) };
    setCurrentUser(data.user);
    setSchool(resolvedSchool);
    setStudents(data.students);
    setLetters(data.letters);
    setUsers(data.users);
    setPublicSchool({
      name: data.school.name,
      institutionHeader: data.school.institutionHeader,
      city: data.school.city,
      logoUrl: resolvedSchool.logoUrl,
      needsSetup: false,
    });
    syncGasUrlInAddressBar(data.school.gasWebAppUrl);
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        try {
          const snapshot = await extractSnapshotFromLocation();
          if (snapshot) {
            await apiRequest('/api/snapshot/restore', {
              method: 'POST',
              body: snapshot,
            });
          }
        } catch {
          // Ignore malformed or unauthorized snapshot hash
        }

        const pub = await apiRequest<PublicSchoolInfo>('/api/public/school');
        if (active) setPublicSchool({ ...pub, logoUrl: resolveLogoUrl(pub.logoUrl) });
        if (pub.authenticated) {
          await loadBootstrap();
        }
      } catch {
        // Not signed in yet
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = async (user: UserAccount) => {
    setCurrentUser(user);
    setLoading(true);
    try {
      await loadBootstrap();
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network errors
    }
    setAuthToken(null);
    setCurrentUser(null);
    setActiveNav('dashboard');
    try {
      const pub = await apiRequest<PublicSchoolInfo>('/api/public/school');
      setPublicSchool({ ...pub, logoUrl: resolveLogoUrl(pub.logoUrl) });
    } catch {
      // Ignore
    }
  };

  const handleQuickPull = async () => {
    if (!school?.gasWebAppUrl || syncingFromSheet) return;
    setSyncingFromSheet(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        school: SchoolProfile;
        students: Student[];
        letters: PermitLetter[];
        users?: UserAccount[];
      }>('/api/gas/pull', { method: 'POST' });
      const resolvedSchool = { ...res.school, logoUrl: resolveLogoUrl(res.school.logoUrl) };
      setSchool(resolvedSchool);
      setStudents(res.students);
      setLetters(res.letters);
      if (Array.isArray(res.users)) setUsers(res.users);
      setPublicSchool((prev) => ({
        ...prev,
        name: resolvedSchool.name,
        institutionHeader: resolvedSchool.institutionHeader,
        city: resolvedSchool.city,
        logoUrl: resolvedSchool.logoUrl,
      }));
      syncGasUrlInAddressBar(resolvedSchool.gasWebAppUrl);
    } catch {
      // Detailed feedback available in Profil Sekolah -> GAS tab
    } finally {
      setSyncingFromSheet(false);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      let shareUrl = window.location.href;
      if (school?.gasWebAppUrl) {
        syncGasUrlInAddressBar(school.gasWebAppUrl);
        shareUrl = window.location.href;
      } else {
        const snapshot = await apiRequest<ShareableSnapshotPayload>('/api/snapshot/export');
        shareUrl = await encodeSnapshotToUrl(snapshot);
      }
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(shareUrl);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (!copied) {
        const el = document.createElement('textarea');
        el.value = shareUrl;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        copied = document.execCommand('copy');
        document.body.removeChild(el);
      }
      if (copied) {
        setCopiedShareLink(true);
        setTimeout(() => setCopiedShareLink(false), 2500);
      }
    } catch {
      // Ignore copy failure
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="h-8 w-8 rounded-full border-2 border-[#0F4C75] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-600">Memuat Sistem Surat Izin Siswa...</p>
        </div>
      </div>
    );
  }

  if (!currentUser || !school) {
    return (
      <LoginView
        schoolInfo={publicSchool}
        onSchoolLogoUpdated={(newLogoUrl) =>
          setPublicSchool((prev) => ({ ...prev, logoUrl: newLogoUrl }))
        }
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const pendingApprovalsCount = letters.filter((l) => l.status === 'Menunggu').length;
  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Dashboard';

  const navigateTo = (section: NavSection) => {
    setActiveNav(section);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800 bg-[#0B1D33] text-slate-100">
        <div className="h-16 px-5 border-b border-white/10 flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
            <img
              src={resolveLogoUrl(school.logoUrl)}
              alt={`Logo ${school.name}`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{school.name}</p>
            <p className="text-xs text-slate-400 truncate">Sistem SIK Siswa</p>
          </div>
        </div>

        <nav aria-label="Menu Utama" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#0F4C75] text-white shadow-xs'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {item.id === 'approvals' && pendingApprovalsCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-amber-300 font-semibold">
                    {pendingApprovalsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{currentUser.name}</p>
            <p className="text-xs text-slate-400 truncate">
              {currentUser.role} · @{currentUser.username}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-68 max-w-xs bg-[#0B1D33] text-slate-100 h-full flex flex-col border-r border-slate-800 z-10">
            <div className="h-16 px-4 border-b border-white/10 flex items-center justify-between">
              <span className="text-sm font-bold text-white truncate">{school.name}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Menu Mobile" className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
                      isActive ? 'bg-[#0F4C75] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {item.label}
                    </span>
                    {item.id === 'approvals' && pendingApprovalsCount > 0 && (
                      <span className="font-mono text-xs tabular-nums text-amber-300 font-semibold">
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-slate-100 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar ({currentUser.username})
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print h-16 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs px-4 sm:px-8 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden rounded-lg border border-slate-300 p-2 text-slate-700 cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-600 truncate">
              <span className="hidden sm:inline font-medium text-slate-500">Portal SIK</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {school.gasWebAppUrl && (
              <button
                type="button"
                onClick={handleQuickPull}
                disabled={syncingFromSheet}
                title="Tarik data terbaru dari Google Sheet"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncingFromSheet ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {syncingFromSheet ? 'Menyinkron...' : 'Sinkron'}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyShareLink}
              title={
                school.gasWebAppUrl
                  ? 'Salin tautan live dengan koneksi Google Sheet'
                  : 'Salin tautan dengan salinan data sekolah & surat untuk dibuka di browser lain'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedShareLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  Tersalin
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Salin Link
                </>
              )}
            </button>
            {activeNav !== 'create-letter' && (
              <button
                type="button"
                onClick={() => navigateTo('create-letter')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                Buat Surat
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeNav === 'dashboard' && (
            <DashboardView letters={letters} students={students} onNavigate={navigateTo} />
          )}

          {activeNav === 'create-letter' && (
            <CreateLetterView
              school={school}
              students={students}
              letters={letters}
              currentUserName={currentUser.name}
              onLetterCreated={(letter) => setLetters((prev) => [letter, ...prev])}
              onGoToApprovals={() => navigateTo('approvals')}
            />
          )}

          {activeNav === 'approvals' && (
            <ApprovalsView
              letters={letters}
              onLetterUpdated={(updated) =>
                setLetters((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
              }
            />
          )}

          {activeNav === 'history' && (
            <HistoryPrintView
              school={school}
              letters={letters}
              userRole={currentUser.role}
              onLetterDeleted={(id) => setLetters((prev) => prev.filter((l) => l.id !== id))}
            />
          )}

          {activeNav === 'students' && (
            <StudentsView
              students={students}
              onStudentAdded={(stu) => setStudents((prev) => [stu, ...prev])}
              onStudentUpdated={(updated) =>
                setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
              }
              onStudentsImported={(all) => setStudents(all)}
              onStudentDeleted={(id) => setStudents((prev) => prev.filter((s) => s.id !== id))}
            />
          )}

          {activeNav === 'users' && (
            <UsersView
              users={users}
              currentUser={currentUser}
              onUserAdded={(u) => setUsers((prev) => [...prev, u])}
              onUserUpdated={(updated) =>
                setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
              }
              onUserDeleted={(id) => setUsers((prev) => prev.filter((u) => u.id !== id))}
            />
          )}

          {activeNav === 'school-profile' && (
            <SchoolProfileView
              school={school}
              userRole={currentUser.role}
              onSchoolUpdated={(updated) => {
                const resolved = { ...updated, logoUrl: resolveLogoUrl(updated.logoUrl) };
                setSchool(resolved);
                setPublicSchool((prev) => ({
                  ...prev,
                  name: resolved.name,
                  institutionHeader: resolved.institutionHeader,
                  city: resolved.city,
                  logoUrl: resolved.logoUrl,
                }));
                syncGasUrlInAddressBar(resolved.gasWebAppUrl);
              }}
              onPulledData={(pulled) => {
                const resolved = {
                  ...pulled.school,
                  logoUrl: resolveLogoUrl(pulled.school.logoUrl),
                };
                setSchool(resolved);
                setStudents(pulled.students);
                setLetters(pulled.letters);
                if (Array.isArray(pulled.users)) {
                  setUsers(pulled.users);
                }
                setPublicSchool((prev) => ({
                  ...prev,
                  name: resolved.name,
                  institutionHeader: resolved.institutionHeader,
                  city: resolved.city,
                  logoUrl: resolved.logoUrl,
                }));
                syncGasUrlInAddressBar(resolved.gasWebAppUrl);
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
