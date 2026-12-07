import type {
  PermitLetter,
  PermitStatus,
  PermitType,
  SchoolProfile,
  Student,
  UserAccount,
  UserRole,
} from '../types';
import { formatLetterNumber, getNextSequenceNumber, validateGasUrl } from './letterLogic';
import { getGasUrlFromLocation } from './shareSync';

const LEGACY_DEFAULT_LOGO = '/src/assets/images/school_emblem_default_1796615794308.jpg';
const DB_STORAGE_KEY = 'sik_sekolah_standalone_db_v1';
const SESSION_STORAGE_KEY = 'sik_sekolah_standalone_session_v1';

interface StoredUser extends UserAccount {
  passwordHash: string;
}

interface StandaloneDbState {
  users: StoredUser[];
  school: SchoolProfile;
  students: Student[];
  letters: PermitLetter[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryStorageMap = new Map<string, string>();
const fallbackMemoryStorage: StorageLike = {
  getItem: (key) => memoryStorageMap.get(key) ?? null,
  setItem: (key, value) => {
    memoryStorageMap.set(key, value);
  },
  removeItem: (key) => {
    memoryStorageMap.delete(key);
  },
};

let didAutoPullThisLoad = false;

export function resetStandaloneSyncFlag(): void {
  didAutoPullThisLoad = false;
}

function getDefaultStorage(): StorageLike {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return fallbackMemoryStorage;
}

function makeShortId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

async function hashPasswordClient(password: string, existingSalt?: string): Promise<string> {
  const salt = existingSalt || makeShortId('salt').replace('salt-', '');
  if (
    typeof globalThis.crypto?.subtle?.importKey === 'function' &&
    typeof globalThis.crypto?.subtle?.deriveBits === 'function'
  ) {
    const enc = new TextEncoder();
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const derived = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode(salt),
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256,
    );
    const hex = Array.from(new Uint8Array(derived))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `pbkdf2$${salt}$${hex}`;
  }

  const payload = `${salt}:${password}`;
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const bytes = new TextEncoder().encode(payload);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `${salt}:${hex}`;
  }
  let h1 = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    h1 ^= payload.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
  }
  return `${salt}:${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

async function verifyPasswordClient(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const computed = await hashPasswordClient(password, parts[1]);
    return computed === storedHash;
  }
  const [salt] = storedHash.split(':');
  if (!salt) return false;
  const payload = `${salt}:${password}`;
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const bytes = new TextEncoder().encode(payload);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (`${salt}:${hex}` === storedHash) return true;
  }
  const computed = await hashPasswordClient(password, salt);
  return computed === storedHash;
}

function sanitizeUser(u: StoredUser): UserAccount {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
  };
}

function isSafeImageSource(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 2_800_000;
  }
  if (/^(\.\/|\/)?assets\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp|svg)$/i.test(trimmed)) {
    return true;
  }
  return (
    trimmed === LEGACY_DEFAULT_LOGO ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(trimmed)
  );
}

export function createStandaloneInitialState(): StandaloneDbState {
  const today = new Date().toISOString().slice(0, 10);
  const year = today.slice(0, 4);
  const sepDate = `${year}-09-14`;
  const octDate = `${year}-10-18`;
  const novDate = `${year}-11-11`;

  const school: SchoolProfile = {
    name: 'SMK Negeri 1 Nusantara',
    institutionHeader: 'PEMERINTAH PROVINSI · DINAS PENDIDIKAN',
    npsn: '20104512',
    address: 'Jl. Pendidikan Raya No. 45, Kec. Kebon Jeruk',
    city: 'Jakarta Barat',
    phone: '(021) 5321480',
    email: 'tatausaha@smkn1nusantara.sch.id',
    website: 'www.smkn1nusantara.sch.id',
    headmasterName: 'Drs. H. Ahmad Hidayat, M.Pd.',
    headmasterNip: '19690514 199512 1 002',
    letterUnitCode: 'SMKN1',
    logoUrl: LEGACY_DEFAULT_LOGO,
    kopSuratUrl: '',
    gasWebAppUrl: '',
  };

  const students: Student[] = [
    {
      id: 'stu-1',
      nisn: '0084512301',
      nis: '24251001',
      name: 'Ahmad Fauzi Pratama',
      className: 'XI RPL 1',
      major: 'Rekayasa Perangkat Lunak',
      parentName: 'Budi Santoso',
      parentPhone: '081234567890',
      address: 'Jl. Merdeka No. 12, Palmerah',
      active: true,
    },
    {
      id: 'stu-2',
      nisn: '0084512302',
      nis: '24251002',
      name: 'Siti Nurhaliza Putri',
      className: 'XI TKJ 2',
      major: 'Teknik Komputer & Jaringan',
      parentName: 'Hendra Wijaya',
      parentPhone: '081398765432',
      address: 'Jl. Kemanggisan Ilir No. 8',
      active: true,
    },
    {
      id: 'stu-3',
      nisn: '0084512303',
      nis: '24251003',
      name: 'Bagas Prakoso Putra',
      className: 'XII AKL 1',
      major: 'Akuntansi Keuangan Lembaga',
      parentName: 'Slamet Riyadi',
      parentPhone: '081577889900',
      address: 'Jl. Panjang No. 27, Kebon Jeruk',
      active: true,
    },
    {
      id: 'stu-4',
      nisn: '0084512304',
      nis: '24251004',
      name: 'Nadia Kusuma Wardani',
      className: 'X DKV 1',
      major: 'Desain Komunikasi Visual',
      parentName: 'Ratna Dewi',
      parentPhone: '081766554433',
      address: 'Jl. Tanjung Duren Barat No. 19',
      active: true,
    },
    {
      id: 'stu-5',
      nisn: '0084512305',
      nis: '24251005',
      name: 'Muhammad Rizky Aditya',
      className: 'XII RPL 2',
      major: 'Rekayasa Perangkat Lunak',
      parentName: 'Agus Setiawan',
      parentPhone: '085611223344',
      address: 'Jl. Duri Kepa Raya No. 5',
      active: true,
    },
    {
      id: 'stu-6',
      nisn: '0084512306',
      nis: '24251006',
      name: 'Putri Ayu Maharani',
      className: 'XI MP 1',
      major: 'Manajemen Perkantoran',
      parentName: 'Yusuf Mansur',
      parentPhone: '082133445566',
      address: 'Jl. Green Ville Blok C No. 14',
      active: true,
    },
  ];

  const letters: PermitLetter[] = [
    {
      id: 'let-1',
      letterNumber: formatLetterNumber({
        sequence: 5,
        permitType: 'SIK',
        unitCode: school.letterUnitCode,
        dateStr: today,
      }),
      sequenceNumber: 5,
      studentId: 'stu-1',
      studentName: 'Ahmad Fauzi Pratama',
      studentNisn: '0084512301',
      studentClass: 'XI RPL 1',
      permitType: 'SIK',
      date: today,
      startTime: '09:30',
      endTime: '11:30',
      reason: 'Kontrol pemeriksaan kesehatan gigi di Puskesmas Kebon Jeruk.',
      escortName: 'Budi Santoso',
      escortRelation: 'Orang Tua',
      status: 'Menunggu',
      createdBy: 'Petugas Piket',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'let-2',
      letterNumber: formatLetterNumber({
        sequence: 4,
        permitType: 'Sakit',
        unitCode: school.letterUnitCode,
        dateStr: today,
      }),
      sequenceNumber: 4,
      studentId: 'stu-2',
      studentName: 'Siti Nurhaliza Putri',
      studentNisn: '0084512302',
      studentClass: 'XI TKJ 2',
      permitType: 'Sakit',
      date: today,
      startTime: '10:15',
      endTime: 'Selesai',
      reason: 'Demam tinggi berdasarkan pemeriksaan UKS, dijemput orang tua untuk istirahat.',
      escortName: 'Hendra Wijaya',
      escortRelation: 'Orang Tua',
      status: 'Disetujui',
      createdBy: 'Petugas Piket',
      createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
      approvedBy: 'Guru Piket',
      approvedAt: new Date(Date.now() - 1800 * 1000).toISOString(),
    },
    {
      id: 'let-3',
      letterNumber: formatLetterNumber({
        sequence: 3,
        permitType: 'Dispensasi',
        unitCode: school.letterUnitCode,
        dateStr: novDate,
      }),
      sequenceNumber: 3,
      studentId: 'stu-4',
      studentName: 'Nadia Kusuma Wardani',
      studentNisn: '0084512304',
      studentClass: 'X DKV 1',
      permitType: 'Dispensasi',
      date: novDate,
      startTime: '08:00',
      endTime: '14:30',
      reason: 'Mengikuti Lomba Kompetensi Siswa (LKS) Bidang Desain Grafis tingkat kota.',
      escortName: 'Ratna Dewi',
      escortRelation: 'Guru Pembina',
      status: 'Disetujui',
      createdBy: 'Tata Usaha',
      createdAt: new Date(`${novDate}T02:00:00.000Z`).toISOString(),
      approvedBy: 'Kepala Sekolah',
      approvedAt: new Date(`${novDate}T02:15:00.000Z`).toISOString(),
    },
    {
      id: 'let-4',
      letterNumber: formatLetterNumber({
        sequence: 2,
        permitType: 'Izin Keluarga',
        unitCode: school.letterUnitCode,
        dateStr: octDate,
      }),
      sequenceNumber: 2,
      studentId: 'stu-3',
      studentName: 'Bagas Prakoso Putra',
      studentNisn: '0084512303',
      studentClass: 'XII AKL 1',
      permitType: 'Izin Keluarga',
      date: octDate,
      startTime: '11:00',
      endTime: 'Selesai',
      reason: 'Keperluan pengurusan dokumen KTP keluarga di kecamatan.',
      escortName: 'Slamet Riyadi',
      escortRelation: 'Orang Tua',
      status: 'Ditolak',
      createdBy: 'Petugas Piket',
      createdAt: new Date(`${octDate}T04:00:00.000Z`).toISOString(),
      approvedBy: 'Guru Piket',
      approvedAt: new Date(`${octDate}T04:20:00.000Z`).toISOString(),
      rejectionNote: 'Sedang berlangsung ujian praktik akuntansi; mohon dijadwalkan setelah pukul 13:30.',
    },
    {
      id: 'let-5',
      letterNumber: formatLetterNumber({
        sequence: 1,
        permitType: 'SIK',
        unitCode: school.letterUnitCode,
        dateStr: sepDate,
      }),
      sequenceNumber: 1,
      studentId: 'stu-5',
      studentName: 'Muhammad Rizky Aditya',
      studentNisn: '0084512305',
      studentClass: 'XII RPL 2',
      permitType: 'SIK',
      date: sepDate,
      startTime: '10:00',
      endTime: '12:00',
      reason: 'Menghadiri wawancara magang industri di PT Mitra Digital.',
      escortName: 'Agus Setiawan',
      escortRelation: 'Orang Tua',
      status: 'Disetujui',
      createdBy: 'Tata Usaha',
      createdAt: new Date(`${sepDate}T03:00:00.000Z`).toISOString(),
      approvedBy: 'Kepala Sekolah',
      approvedAt: new Date(`${sepDate}T03:10:00.000Z`).toISOString(),
    },
  ];

  return { users: [], school, students, letters };
}

function loadDb(storage: StorageLike): StandaloneDbState {
  const raw = storage.getItem(DB_STORAGE_KEY);
  const queryGasUrl = getGasUrlFromLocation();
  if (!raw) {
    const initial = createStandaloneInitialState();
    if (queryGasUrl) {
      initial.school.gasWebAppUrl = queryGasUrl;
    }
    storage.setItem(DB_STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StandaloneDbState>;
    const defaults = createStandaloneInitialState();
    const mergedSchool = { ...defaults.school, ...(parsed.school || {}) };
    if (queryGasUrl && mergedSchool.gasWebAppUrl !== queryGasUrl) {
      mergedSchool.gasWebAppUrl = queryGasUrl;
    }
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      school: mergedSchool,
      students: Array.isArray(parsed.students) ? parsed.students : defaults.students,
      letters: Array.isArray(parsed.letters) ? parsed.letters : defaults.letters,
    };
  } catch {
    const fallback = createStandaloneInitialState();
    if (queryGasUrl) {
      fallback.school.gasWebAppUrl = queryGasUrl;
    }
    storage.setItem(DB_STORAGE_KEY, JSON.stringify(fallback));
    return fallback;
  }
}

function saveDb(storage: StorageLike, state: StandaloneDbState): void {
  storage.setItem(DB_STORAGE_KEY, JSON.stringify(state));
}

function getCurrentUserFromToken(
  storage: StorageLike,
  db: StandaloneDbState,
  authToken?: string | null,
): StoredUser | null {
  const token = authToken || storage.getItem(SESSION_STORAGE_KEY);
  if (!token) return null;
  const uid = token.startsWith('local:') ? token.slice('local:'.length) : token;
  return db.users.find((u) => u.id === uid && u.active) ?? null;
}

function applyGasPayloadToDb(
  db: StandaloneDbState,
  payload: {
    students?: Partial<Student>[];
    letters?: Partial<PermitLetter>[];
    school?: Partial<SchoolProfile>;
    users?: Array<Partial<StoredUser>>;
  },
  gasUrl: string,
): void {
  if (Array.isArray(payload.students) && payload.students.length > 0) {
    db.students = payload.students
      .filter((s) => s.name && s.className)
      .map((s) => ({
        id: String(s.id || makeShortId('stu')),
        nisn: String(s.nisn || s.nis || '-'),
        nis: String(s.nis || s.nisn || '-'),
        name: String(s.name),
        className: String(s.className),
        major: String(s.major || 'Umum'),
        parentName: String(s.parentName || '-'),
        parentPhone: String(s.parentPhone || '-'),
        address: String(s.address || '-'),
        active: s.active !== false,
      }));
  }

  if (Array.isArray(payload.letters) && payload.letters.length > 0) {
    const validTypes: PermitType[] = ['SIK', 'Sakit', 'Izin Keluarga', 'Dispensasi'];
    const validStatuses: PermitStatus[] = ['Menunggu', 'Disetujui', 'Ditolak'];
    db.letters = payload.letters
      .filter((l) => l.letterNumber && l.studentName)
      .map((l, idx) => ({
        id: String(l.id || makeShortId('let')),
        letterNumber: String(l.letterNumber),
        sequenceNumber: Number(l.sequenceNumber) || idx + 1,
        studentId: String(l.studentId || ''),
        studentName: String(l.studentName),
        studentNisn: String(l.studentNisn || '-'),
        studentClass: String(l.studentClass || '-'),
        permitType: validTypes.includes(l.permitType as PermitType)
          ? (l.permitType as PermitType)
          : 'SIK',
        date: String(l.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        startTime: String(l.startTime || '09:00'),
        endTime: String(l.endTime || 'Selesai'),
        reason: String(l.reason || '-'),
        escortName: String(l.escortName || '-'),
        escortRelation: String(l.escortRelation || 'Wali Murid'),
        status: validStatuses.includes(l.status as PermitStatus)
          ? (l.status as PermitStatus)
          : 'Menunggu',
        createdBy: String(l.createdBy || 'Google Sheet'),
        createdAt: String(l.createdAt || new Date().toISOString()),
        approvedBy: l.approvedBy ? String(l.approvedBy) : undefined,
        approvedAt: l.approvedAt ? String(l.approvedAt) : undefined,
        rejectionNote: l.rejectionNote ? String(l.rejectionNote) : undefined,
      }));
  }

  if (Array.isArray(payload.users) && payload.users.length > 0) {
    const validRoles: UserRole[] = ['Admin', 'Kepala Sekolah', 'Guru Piket', 'Tata Usaha'];
    const importedUsers = payload.users
      .filter((u) => u.username && u.name)
      .map((u) => ({
        id: String(u.id || makeShortId('usr')),
        name: String(u.name),
        username: String(u.username).toLowerCase(),
        role: validRoles.includes(u.role as UserRole) ? (u.role as UserRole) : 'Guru Piket',
        active: u.active !== false && String(u.active).toLowerCase() !== 'false',
        createdAt: String(u.createdAt || new Date().toISOString()),
        passwordHash: String(u.passwordHash || ''),
      }));
    if (importedUsers.length > 0) {
      db.users = importedUsers.map((u) => {
        if (!u.passwordHash) {
          const existingLocal = db.users.find(
            (lu) => lu.username.toLowerCase() === u.username.toLowerCase(),
          );
          if (existingLocal) return { ...u, passwordHash: existingLocal.passwordHash };
        }
        return u;
      });
    }
  }

  if (payload.school && typeof payload.school === 'object') {
    const s = payload.school;
    if (s.name) db.school.name = String(s.name).trim();
    if (s.institutionHeader !== undefined)
      db.school.institutionHeader = String(s.institutionHeader).trim();
    if (s.npsn !== undefined) db.school.npsn = String(s.npsn).trim();
    if (s.address !== undefined) db.school.address = String(s.address).trim();
    if (s.city !== undefined) db.school.city = String(s.city).trim();
    if (s.phone !== undefined) db.school.phone = String(s.phone).trim();
    if (s.email !== undefined) db.school.email = String(s.email).trim();
    if (s.website !== undefined) db.school.website = String(s.website).trim();
    if (s.headmasterName !== undefined) db.school.headmasterName = String(s.headmasterName).trim();
    if (s.headmasterNip !== undefined) db.school.headmasterNip = String(s.headmasterNip).trim();
    if (s.letterUnitCode !== undefined) db.school.letterUnitCode = String(s.letterUnitCode).trim();
    if (s.logoUrl && isSafeImageSource(s.logoUrl)) db.school.logoUrl = String(s.logoUrl);
    if (s.kopSuratUrl !== undefined && isSafeImageSource(s.kopSuratUrl)) {
      db.school.kopSuratUrl = String(s.kopSuratUrl);
    }
  }

  db.school.gasWebAppUrl = gasUrl;
}

async function pullFromGasSilent(
  storage: StorageLike,
  db: StandaloneDbState,
  gasUrl: string,
  fetchFn: typeof fetch,
): Promise<boolean> {
  const check = validateGasUrl(gasUrl);
  if (!check.valid || !gasUrl.trim()) return false;
  try {
    const targetUrl = new URL(gasUrl.trim());
    targetUrl.searchParams.set('action', 'bootstrap');
    const response = await fetchFn(targetUrl.toString(), { method: 'GET' });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      students?: Partial<Student>[];
      letters?: Partial<PermitLetter>[];
      school?: Partial<SchoolProfile>;
      users?: Array<Partial<StoredUser>>;
    } | null;
    if (!response.ok || !payload?.ok) return false;
    applyGasPayloadToDb(db, payload, gasUrl.trim());
    saveDb(storage, db);
    return true;
  } catch {
    return false;
  }
}

async function pushToGasSilent(db: StandaloneDbState, fetchFn: typeof fetch): Promise<void> {
  const gasUrl = db.school.gasWebAppUrl?.trim();
  if (!gasUrl || !validateGasUrl(gasUrl).valid) return;
  try {
    await fetchFn(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'syncAll',
        school: db.school,
        students: db.students,
        letters: db.letters,
        users: db.users,
      }),
    });
  } catch {
    // Keep local save resilient even if offline
  }
}

export async function handleLocalApiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    storage?: StorageLike;
    fetchFn?: typeof fetch;
  } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const storage = options.storage ?? getDefaultStorage();
  const fetchFn = options.fetchFn ?? fetch;
  const db = loadDb(storage);
  const path = url.split('?')[0];

  // GET /api/public/school
  if (method === 'GET' && path === '/api/public/school') {
    const gasUrl = db.school.gasWebAppUrl?.trim();
    if (gasUrl && !didAutoPullThisLoad) {
      didAutoPullThisLoad = true;
      await pullFromGasSilent(storage, db, gasUrl, fetchFn);
    }
    const current = getCurrentUserFromToken(storage, db, options.token);
    return {
      name: db.school.name,
      institutionHeader: db.school.institutionHeader,
      city: db.school.city,
      logoUrl: db.school.logoUrl || LEGACY_DEFAULT_LOGO,
      needsSetup: db.users.length === 0,
      authenticated: Boolean(current),
    } as T;
  }

  // POST /api/snapshot/restore (allowed before setup OR when authenticated as Admin/TU)
  if (method === 'POST' && path === '/api/snapshot/restore') {
    const authUser = getCurrentUserFromToken(storage, db, options.token);
    if (db.users.length > 0 && (!authUser || (authUser.role !== 'Admin' && authUser.role !== 'Tata Usaha'))) {
      throw new Error('Hanya Admin atau Tata Usaha yang dapat memulihkan cadangan data.');
    }
    const body = (options.body ?? {}) as {
      school?: Partial<SchoolProfile>;
      students?: Partial<Student>[];
      letters?: Partial<PermitLetter>[];
      users?: Array<Partial<StoredUser>>;
    };
    if (!body.school || !Array.isArray(body.students) || !Array.isArray(body.letters)) {
      throw new Error('Format berkas cadangan data tidak valid.');
    }
    applyGasPayloadToDb(db, body, String(body.school.gasWebAppUrl ?? db.school.gasWebAppUrl ?? ''));
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return {
      ok: true,
      school: db.school,
      students: db.students,
      letters: db.letters,
      users: db.users.map(sanitizeUser),
    } as T;
  }

  // POST /api/public/logo
  if (method === 'POST' && path === '/api/public/logo') {
    if (db.users.length > 0) {
      throw new Error(
        'Logo sekolah hanya dapat diubah bebas sebelum admin diklaim, atau setelah masuk sebagai Admin/TU.',
      );
    }
    const { logoUrl } = (options.body ?? {}) as { logoUrl?: unknown };
    if (!isSafeImageSource(logoUrl)) {
      throw new Error('Format gambar logo harus PNG/JPG/WEBP maksimal 2 MB.');
    }
    db.school.logoUrl = logoUrl || LEGACY_DEFAULT_LOGO;
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { logoUrl: db.school.logoUrl } as T;
  }

  // POST /api/auth/claim-admin
  if (method === 'POST' && path === '/api/auth/claim-admin') {
    if (db.users.length > 0) {
      throw new Error('Akun admin awal sudah diaktifkan.');
    }
    const { name, username, password } = (options.body ?? {}) as {
      name?: string;
      username?: string;
      password?: string;
    };
    const cleanName = String(name ?? '').trim();
    const cleanUser = String(username ?? '').trim().toLowerCase();
    const cleanPass = String(password ?? '');

    if (cleanName.length < 2 || cleanUser.length < 3 || cleanPass.length < 6) {
      throw new Error(
        'Nama minimal 2 karakter, username minimal 3 karakter, dan kata sandi minimal 6 karakter.',
      );
    }
    if (!/^[a-z0-9._-]+$/.test(cleanUser)) {
      throw new Error(
        'Username hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung.',
      );
    }

    const adminUser: StoredUser = {
      id: makeShortId('usr'),
      name: cleanName,
      username: cleanUser,
      role: 'Admin',
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: await hashPasswordClient(cleanPass),
    };
    db.users.push(adminUser);
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);

    const token = `local:${adminUser.id}`;
    storage.setItem(SESSION_STORAGE_KEY, token);
    return { user: sanitizeUser(adminUser), token } as T;
  }

  // POST /api/auth/login
  if (method === 'POST' && path === '/api/auth/login') {
    const { username, password } = (options.body ?? {}) as { username?: string; password?: string };
    const cleanUser = String(username ?? '').trim().toLowerCase();
    const cleanPass = String(password ?? '');
    if (!cleanUser || !cleanPass) {
      throw new Error('Username dan kata sandi wajib diisi.');
    }

    const matched = db.users.find((u) => u.username.toLowerCase() === cleanUser);
    if (!matched || !(await verifyPasswordClient(cleanPass, matched.passwordHash))) {
      throw new Error('Username atau kata sandi salah.');
    }
    if (!matched.active) {
      throw new Error('Akun ini sedang dinonaktifkan oleh Administrator.');
    }

    const token = `local:${matched.id}`;
    storage.setItem(SESSION_STORAGE_KEY, token);
    return { user: sanitizeUser(matched), token } as T;
  }

  // POST /api/auth/logout
  if (method === 'POST' && path === '/api/auth/logout') {
    storage.removeItem(SESSION_STORAGE_KEY);
    return { ok: true } as T;
  }

  // Auth required for everything below
  const authUser = getCurrentUserFromToken(storage, db, options.token);
  if (!authUser) {
    throw new Error('Sesi tidak ditemukan. Silakan masuk kembali.');
  }

  // GET /api/bootstrap
  if (method === 'GET' && path === '/api/bootstrap') {
    return {
      user: sanitizeUser(authUser),
      school: db.school,
      students: db.students,
      letters: db.letters,
      users: db.users.map(sanitizeUser),
    } as T;
  }

  // GET /api/snapshot/export
  if (method === 'GET' && path === '/api/snapshot/export') {
    return {
      v: 1,
      school: db.school,
      students: db.students,
      letters: db.letters,
      users: db.users,
    } as T;
  }

  // POST /api/users
  if (method === 'POST' && path === '/api/users') {
    if (authUser.role !== 'Admin') {
      throw new Error('Anda tidak memiliki izin untuk tindakan ini.');
    }
    const { name, username, role, password } = (options.body ?? {}) as {
      name?: string;
      username?: string;
      role?: UserRole;
      password?: string;
    };
    const cleanName = String(name ?? '').trim();
    const cleanUsername = String(username ?? '').trim().toLowerCase();
    const cleanPassword = String(password ?? '');
    const allowedRoles: UserRole[] = ['Admin', 'Kepala Sekolah', 'Guru Piket', 'Tata Usaha'];

    if (cleanName.length < 2 || cleanUsername.length < 3 || cleanPassword.length < 6) {
      throw new Error('Lengkapi nama, username (min 3), dan kata sandi (min 6).');
    }
    if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
      throw new Error('Username hanya boleh huruf kecil, angka, titik, underscore, atau strip.');
    }
    if (!role || !allowedRoles.includes(role)) {
      throw new Error('Peran pengguna tidak valid.');
    }
    if (db.users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      throw new Error('Username sudah terdaftar.');
    }

    const created: StoredUser = {
      id: makeShortId('usr'),
      name: cleanName,
      username: cleanUsername,
      role,
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: await hashPasswordClient(cleanPassword),
    };
    db.users.push(created);
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { user: sanitizeUser(created) } as T;
  }

  // PATCH/DELETE /api/users/:id
  const userMatch = /^\/api\/users\/([^/]+)$/.exec(path);
  if (userMatch) {
    if (authUser.role !== 'Admin') {
      throw new Error('Anda tidak memiliki izin untuk tindakan ini.');
    }
    const targetId = decodeURIComponent(userMatch[1]);
    if (method === 'PATCH') {
      const target = db.users.find((u) => u.id === targetId);
      if (!target) throw new Error('Pengguna tidak ditemukan.');
      const { name, role, active, password } = (options.body ?? {}) as {
        name?: string;
        role?: UserRole;
        active?: boolean;
        password?: string;
      };
      if (typeof name === 'string' && name.trim().length >= 2) target.name = name.trim();
      const allowedRoles: UserRole[] = ['Admin', 'Kepala Sekolah', 'Guru Piket', 'Tata Usaha'];
      if (role && allowedRoles.includes(role)) target.role = role;
      if (typeof active === 'boolean') {
        if (target.id === authUser.id && !active) {
          throw new Error('Tidak dapat menonaktifkan akun Anda sendiri.');
        }
        target.active = active;
      }
      if (typeof password === 'string' && password.length > 0) {
        if (password.length < 6) throw new Error('Kata sandi baru minimal 6 karakter.');
        target.passwordHash = await hashPasswordClient(password);
      }
      saveDb(storage, db);
      await pushToGasSilent(db, fetchFn);
      return { user: sanitizeUser(target) } as T;
    }
    if (method === 'DELETE') {
      if (targetId === authUser.id) {
        throw new Error('Tidak dapat menghapus akun yang sedang aktif digunakan.');
      }
      const idx = db.users.findIndex((u) => u.id === targetId);
      if (idx === -1) throw new Error('Pengguna tidak ditemukan.');
      db.users.splice(idx, 1);
      saveDb(storage, db);
      await pushToGasSilent(db, fetchFn);
      return { ok: true } as T;
    }
  }

  // PUT /api/school
  if (method === 'PUT' && path === '/api/school') {
    if (authUser.role !== 'Admin' && authUser.role !== 'Tata Usaha') {
      throw new Error('Anda tidak memiliki izin untuk tindakan ini.');
    }
    const body = (options.body ?? {}) as Partial<SchoolProfile>;
    if (!isSafeImageSource(body.logoUrl ?? db.school.logoUrl)) {
      throw new Error('Format gambar logo tidak valid (maks 2 MB PNG/JPG/WEBP).');
    }
    if (!isSafeImageSource(body.kopSuratUrl ?? db.school.kopSuratUrl)) {
      throw new Error('Format gambar kop surat tidak valid (maks 2 MB PNG/JPG/WEBP).');
    }
    if (typeof body.gasWebAppUrl === 'string') {
      const gasCheck = validateGasUrl(body.gasWebAppUrl);
      if (!gasCheck.valid) throw new Error(gasCheck.reason ?? 'URL GAS tidak valid.');
    }

    db.school = {
      name: String(body.name ?? db.school.name).trim() || db.school.name,
      institutionHeader: String(body.institutionHeader ?? db.school.institutionHeader).trim(),
      npsn: String(body.npsn ?? db.school.npsn).trim(),
      address: String(body.address ?? db.school.address).trim(),
      city: String(body.city ?? db.school.city).trim(),
      phone: String(body.phone ?? db.school.phone).trim(),
      email: String(body.email ?? db.school.email).trim(),
      website: String(body.website ?? db.school.website).trim(),
      headmasterName: String(body.headmasterName ?? db.school.headmasterName).trim(),
      headmasterNip: String(body.headmasterNip ?? db.school.headmasterNip).trim(),
      letterUnitCode: String(body.letterUnitCode ?? db.school.letterUnitCode).trim(),
      logoUrl: body.logoUrl !== undefined ? body.logoUrl || LEGACY_DEFAULT_LOGO : db.school.logoUrl,
      kopSuratUrl: body.kopSuratUrl !== undefined ? body.kopSuratUrl : db.school.kopSuratUrl,
      gasWebAppUrl:
        body.gasWebAppUrl !== undefined ? body.gasWebAppUrl.trim() : db.school.gasWebAppUrl,
    };
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { school: db.school } as T;
  }

  // POST /api/students
  if (method === 'POST' && path === '/api/students') {
    const body = (options.body ?? {}) as Partial<Student>;
    const name = String(body.name ?? '').trim();
    const className = String(body.className ?? '').trim();
    const nisn = String(body.nisn ?? '').trim();
    const nis = String(body.nis ?? '').trim();
    if (!name || !className || (!nisn && !nis)) {
      throw new Error('Nama, Kelas, dan minimal NISN/NIS wajib diisi.');
    }
    const created: Student = {
      id: makeShortId('stu'),
      nisn: nisn || nis,
      nis: nis || nisn,
      name,
      className,
      major: String(body.major ?? 'Umum').trim() || 'Umum',
      parentName: String(body.parentName ?? '-').trim() || '-',
      parentPhone: String(body.parentPhone ?? '-').trim() || '-',
      address: String(body.address ?? '-').trim() || '-',
      active: true,
    };
    db.students.unshift(created);
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { student: created } as T;
  }

  // POST /api/students/import
  if (method === 'POST' && path === '/api/students/import') {
    const { students } = (options.body ?? {}) as { students?: Omit<Student, 'id'>[] };
    if (!Array.isArray(students) || students.length === 0) {
      throw new Error('Tidak ada data siswa yang dikirim.');
    }
    let added = 0;
    let updated = 0;
    for (const item of students) {
      const name = String(item.name ?? '').trim();
      const className = String(item.className ?? '').trim();
      const nisn = String(item.nisn ?? '').trim();
      const nis = String(item.nis ?? '').trim();
      if (!name || !className || (!nisn && !nis)) continue;

      const existing = db.students.find(
        (s) => (nisn && s.nisn === nisn) || (nis && s.nis === nis),
      );
      if (existing) {
        existing.name = name;
        existing.className = className;
        existing.major = String(item.major ?? existing.major).trim() || existing.major;
        existing.parentName =
          String(item.parentName ?? existing.parentName).trim() || existing.parentName;
        existing.parentPhone =
          String(item.parentPhone ?? existing.parentPhone).trim() || existing.parentPhone;
        existing.address = String(item.address ?? existing.address).trim() || existing.address;
        updated += 1;
      } else {
        db.students.push({
          id: makeShortId('stu'),
          nisn: nisn || nis,
          nis: nis || nisn,
          name,
          className,
          major: String(item.major ?? 'Umum').trim() || 'Umum',
          parentName: String(item.parentName ?? '-').trim() || '-',
          parentPhone: String(item.parentPhone ?? '-').trim() || '-',
          address: String(item.address ?? '-').trim() || '-',
          active: true,
        });
        added += 1;
      }
    }
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { added, updated, students: db.students } as T;
  }

  // PUT/DELETE /api/students/:id
  const stuMatch = /^\/api\/students\/([^/]+)$/.exec(path);
  if (stuMatch) {
    const targetId = decodeURIComponent(stuMatch[1]);
    if (method === 'PUT') {
      const target = db.students.find((s) => s.id === targetId);
      if (!target) throw new Error('Data siswa tidak ditemukan.');
      const body = (options.body ?? {}) as Partial<Student>;
      const name = String(body.name ?? '').trim();
      const className = String(body.className ?? '').trim();
      const nisn = String(body.nisn ?? '').trim();
      const nis = String(body.nis ?? '').trim();
      if (!name || !className || (!nisn && !nis)) {
        throw new Error('Nama, Kelas, dan minimal NISN/NIS wajib diisi.');
      }
      target.nisn = nisn || nis;
      target.nis = nis || nisn;
      target.name = name;
      target.className = className;
      target.major = String(body.major ?? target.major).trim() || 'Umum';
      target.parentName = String(body.parentName ?? '').trim() || '-';
      target.parentPhone = String(body.parentPhone ?? '').trim() || '-';
      target.address = String(body.address ?? '').trim() || '-';
      saveDb(storage, db);
      await pushToGasSilent(db, fetchFn);
      return { student: target } as T;
    }
    if (method === 'DELETE') {
      const idx = db.students.findIndex((s) => s.id === targetId);
      if (idx === -1) throw new Error('Data siswa tidak ditemukan.');
      db.students.splice(idx, 1);
      saveDb(storage, db);
      await pushToGasSilent(db, fetchFn);
      return { ok: true } as T;
    }
  }

  // POST /api/letters
  if (method === 'POST' && path === '/api/letters') {
    const body = (options.body ?? {}) as {
      studentId?: string;
      permitType?: PermitType;
      date?: string;
      startTime?: string;
      endTime?: string;
      reason?: string;
      escortName?: string;
      escortRelation?: string;
      customLetterNumber?: string;
    };
    const student = db.students.find((s) => s.id === body.studentId);
    if (!student) throw new Error('Siswa harus dipilih dari daftar siswa.');

    const allowedTypes: PermitType[] = ['SIK', 'Sakit', 'Izin Keluarga', 'Dispensasi'];
    const permitType =
      body.permitType && allowedTypes.includes(body.permitType) ? body.permitType : 'SIK';
    const date = String(body.date ?? '').trim() || new Date().toISOString().slice(0, 10);
    const startTime = String(body.startTime ?? '').trim();
    const reason = String(body.reason ?? '').trim();
    if (!startTime || reason.length < 4) {
      throw new Error('Jam keluar dan alasan izin (min 4 karakter) wajib diisi.');
    }

    const sequenceNumber = getNextSequenceNumber(db.letters, date);
    const autoNumber = formatLetterNumber({
      sequence: sequenceNumber,
      permitType,
      unitCode: db.school.letterUnitCode,
      dateStr: date,
    });
    const letterNumber =
      typeof body.customLetterNumber === 'string' && body.customLetterNumber.trim().length > 0
        ? body.customLetterNumber.trim()
        : autoNumber;

    const created: PermitLetter = {
      id: makeShortId('let'),
      letterNumber,
      sequenceNumber,
      studentId: student.id,
      studentName: student.name,
      studentNisn: student.nisn,
      studentClass: student.className,
      permitType,
      date,
      startTime,
      endTime: String(body.endTime ?? '').trim() || 'Selesai',
      reason,
      escortName: String(body.escortName ?? '').trim() || student.parentName,
      escortRelation: String(body.escortRelation ?? '').trim() || 'Wali Murid',
      status: 'Menunggu',
      createdBy: authUser.name,
      createdAt: new Date().toISOString(),
    };
    db.letters.unshift(created);
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { letter: created } as T;
  }

  // PATCH /api/letters/:id/status
  const letterStatusMatch = /^\/api\/letters\/([^/]+)\/status$/.exec(path);
  if (method === 'PATCH' && letterStatusMatch) {
    const letterId = decodeURIComponent(letterStatusMatch[1]);
    const letter = db.letters.find((l) => l.id === letterId);
    if (!letter) throw new Error('Surat izin tidak ditemukan.');
    const { status, rejectionNote } = (options.body ?? {}) as {
      status?: PermitStatus;
      rejectionNote?: string;
    };
    if (status !== 'Disetujui' && status !== 'Ditolak' && status !== 'Menunggu') {
      throw new Error('Status persetujuan tidak valid.');
    }
    if (status === 'Ditolak' && (!rejectionNote || rejectionNote.trim().length < 3)) {
      throw new Error('Harap cantumkan alasan penolakan minimal 3 karakter.');
    }

    letter.status = status;
    if (status === 'Menunggu') {
      letter.approvedBy = undefined;
      letter.approvedAt = undefined;
      letter.rejectionNote = undefined;
    } else {
      letter.approvedBy = authUser.name;
      letter.approvedAt = new Date().toISOString();
      letter.rejectionNote = status === 'Ditolak' ? rejectionNote?.trim() : undefined;
    }
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { letter } as T;
  }

  // DELETE /api/letters/:id
  const letterDeleteMatch = /^\/api\/letters\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && letterDeleteMatch) {
    if (authUser.role !== 'Admin' && authUser.role !== 'Tata Usaha') {
      throw new Error('Anda tidak memiliki izin untuk tindakan ini.');
    }
    const letterId = decodeURIComponent(letterDeleteMatch[1]);
    const idx = db.letters.findIndex((l) => l.id === letterId);
    if (idx === -1) throw new Error('Surat tidak ditemukan.');
    db.letters.splice(idx, 1);
    saveDb(storage, db);
    await pushToGasSilent(db, fetchFn);
    return { ok: true } as T;
  }

  // GAS Direct Browser Operations (for GitHub Pages / Static Hosting)
  if (method === 'POST' && path === '/api/gas/test') {
    if (authUser.role !== 'Admin' && authUser.role !== 'Tata Usaha') {
      throw new Error('Anda tidak memiliki izin untuk tindakan ini.');
    }
    const rawUrl =
      typeof (options.body as { gasWebAppUrl?: string })?.gasWebAppUrl === 'string'
        ? (options.body as { gasWebAppUrl: string }).gasWebAppUrl.trim()
        : db.school.gasWebAppUrl?.trim();
    if (!rawUrl) throw new Error('Masukkan URL Google Apps Script Web App terlebih dahulu.');
    const check = validateGasUrl(rawUrl);
    if (!check.valid) throw new Error(check.reason ?? 'URL GAS tidak valid.');

    const pingUrl = new URL(rawUrl);
    pingUrl.searchParams.set('action', 'ping');
    const response = await fetchFn(pingUrl.toString(), { method: 'GET' });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; service?: string } | null;
    if (!response.ok || !data?.ok) {
      throw new Error(
        `GAS tidak merespons valid (HTTP ${response.status}). Pastikan akses Web App diatur ke "Anyone".`,
      );
    }
    return { ok: true, service: data.service || 'Google Apps Script Connected' } as T;
  }

  if (method === 'POST' && path === '/api/gas/sync') {
    if (authUser.role !== 'Admin' && authUser.role !== 'Tata Usaha') {
      throw new Error('Anda tidak memiliki izin untuk tindakan ini.');
    }
    const gasUrl = db.school.gasWebAppUrl?.trim();
    if (!gasUrl) throw new Error('URL Google Apps Script Web App belum diatur di Profil Sekolah.');
    const check = validateGasUrl(gasUrl);
    if (!check.valid) throw new Error(check.reason ?? 'URL GAS tidak valid.');

    const response = await fetchFn(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'syncAll',
        school: db.school,
        students: db.students,
        letters: db.letters,
        users: db.users,
      }),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`GAS merespons status ${response.status}`);
    }
    return { ok: true, responseText: text.slice(0, 500) } as T;
  }

  if (method === 'POST' && path === '/api/gas/pull') {
    const gasUrl = db.school.gasWebAppUrl?.trim();
    if (!gasUrl) throw new Error('URL Google Apps Script Web App belum diatur di Profil Sekolah.');
    const check = validateGasUrl(gasUrl);
    if (!check.valid) throw new Error(check.reason ?? 'URL GAS tidak valid.');

    const targetUrl = new URL(gasUrl);
    targetUrl.searchParams.set('action', 'bootstrap');
    const response = await fetchFn(targetUrl.toString(), { method: 'GET' });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      students?: Partial<Student>[];
      letters?: Partial<PermitLetter>[];
      school?: Partial<SchoolProfile>;
      users?: Array<Partial<StoredUser>>;
    } | null;

    if (!response.ok || !payload?.ok) {
      throw new Error(`Gagal menarik data dari Google Sheet (HTTP ${response.status}).`);
    }

    applyGasPayloadToDb(db, payload, gasUrl);
    saveDb(storage, db);
    return {
      ok: true,
      school: db.school,
      students: db.students,
      letters: db.letters,
      users: db.users.map(sanitizeUser),
    } as T;
  }

  throw new Error(`Endpoint lokal tidak ditemukan: ${method} ${path}`);
}
