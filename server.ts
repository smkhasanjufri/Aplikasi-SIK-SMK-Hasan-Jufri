import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  PermitLetter,
  PermitStatus,
  PermitType,
  SchoolProfile,
  Student,
  UserAccount,
  UserRole,
} from './src/types';
import { formatLetterNumber, getNextSequenceNumber, validateGasUrl } from './src/utils/letterLogic';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'db.json');
const DEFAULT_LOGO = '/src/assets/images/school_emblem_default_1796615794308.jpg';
const SESSION_COOKIE = 'sik_session';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface StoredUser extends UserAccount {
  passwordHash: string;
}

interface DatabaseState {
  users: StoredUser[];
  school: SchoolProfile;
  students: Student[];
  letters: PermitLetter[];
}

function createInitialState(): DatabaseState {
  const today = new Date().toISOString().slice(0, 10);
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
    logoUrl: DEFAULT_LOGO,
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

  const year = today.slice(0, 4);
  const sepDate = `${year}-09-14`;
  const octDate = `${year}-10-18`;
  const novDate = `${year}-11-11`;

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
        permitType: 'Dispensasi',
        unitCode: school.letterUnitCode,
        dateStr: today,
      }),
      sequenceNumber: 4,
      studentId: 'stu-2',
      studentName: 'Siti Nurhaliza Putri',
      studentNisn: '0084512302',
      studentClass: 'XI TKJ 2',
      permitType: 'Dispensasi',
      date: today,
      startTime: '08:00',
      endTime: '14:30',
      reason: 'Mengikuti Lomba Kompetensi Siswa (LKS) bidang IT Network tingkat Kota.',
      escortName: 'Pak Hendra (Pembina)',
      escortRelation: 'Guru Pendamping',
      status: 'Disetujui',
      createdBy: 'Tata Usaha',
      createdAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
      approvedBy: 'Kepala Sekolah',
      approvedAt: new Date(Date.now() - 3600_000 * 2).toISOString(),
    },
    {
      id: 'let-3',
      letterNumber: formatLetterNumber({
        sequence: 3,
        permitType: 'Sakit',
        unitCode: school.letterUnitCode,
        dateStr: novDate,
      }),
      sequenceNumber: 3,
      studentId: 'stu-4',
      studentName: 'Nadia Kusuma Wardani',
      studentNisn: '0084512304',
      studentClass: 'X DKV 1',
      permitType: 'Sakit',
      date: novDate,
      startTime: '10:15',
      endTime: 'Pulang',
      reason: 'Mengalami demam dan pusing di ruang UKS, dijemput orang tua untuk istirahat di rumah.',
      escortName: 'Ratna Dewi',
      escortRelation: 'Ibu Kandung',
      status: 'Disetujui',
      createdBy: 'Petugas UKS / Piket',
      createdAt: new Date(`${novDate}T03:15:00.000Z`).toISOString(),
      approvedBy: 'Kepala Sekolah',
      approvedAt: new Date(`${novDate}T03:25:00.000Z`).toISOString(),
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
      endTime: '13:00',
      reason: 'Pengurusan perpanjangan KTP & Kartu Keluarga di Kantor Dukcapil.',
      escortName: 'Mandiri (Dengan Surat Wali)',
      escortRelation: 'Siswa',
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

function loadDatabase(): DatabaseState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialState();
    saveDatabase(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseState;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      school: { ...createInitialState().school, ...(parsed.school || {}) },
      students: Array.isArray(parsed.students) ? parsed.students : [],
      letters: Array.isArray(parsed.letters) ? parsed.letters : [],
    };
  } catch {
    const fallback = createInitialState();
    saveDatabase(fallback);
    return fallback;
  }
}

function saveDatabase(state: DatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

let db: DatabaseState = loadDatabase();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(12).toString('hex');
  const derived = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return `pbkdf2$${salt}$${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derived = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeCompareText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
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
  if (trimmed === DEFAULT_LOGO) return true;
  if (/^(\.\/|\/)?assets\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp|svg)$/i.test(trimmed)) {
    return true;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 2_800_000;
  }
  if (
    (trimmed.startsWith('https://') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(trimmed)) &&
    trimmed.length <= 2048
  ) {
    return true;
  }
  return false;
}

function signSessionToken(userId: string): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeCompareText(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      out[key] = decodeURIComponent(val);
    }
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAge = 60 * 60 * 24 * 7;
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`,
    );
  }
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
  }
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let fromCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE]) {
      token = cookies[SESSION_COOKIE];
      fromCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk kembali.' });
    return;
  }

  if (fromCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] || req.headers.host) as string | undefined;
    let sameOrigin = false;
    if (origin && host) {
      try {
        sameOrigin = new URL(origin).host === host;
      } catch {
        sameOrigin = false;
      }
    }
    if (!hasCustomHeader && !sameOrigin) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
  }

  const uid = verifySessionToken(token);
  if (!uid) {
    res.status(401).json({ error: 'Sesi kedaluwarsa. Silakan masuk kembali.' });
    return;
  }

  const user = db.users.find((u) => u.id === uid && u.active);
  if (!user) {
    res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
    return;
  }

  req.authUser = user;
  next();
}

function requireRole(roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin untuk tindakan ini.' });
      return;
    }
    next();
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/public/school', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const needsSetup = !envPasscode && db.users.length === 0;
    const cookies = parseCookies(req.headers.cookie);
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : cookies[SESSION_COOKIE] || '';
    const uid = token ? verifySessionToken(token) : null;
    const authenticated = Boolean(uid && db.users.some((u) => u.id === uid && u.active));

    res.json({
      name: db.school.name,
      institutionHeader: db.school.institutionHeader,
      city: db.school.city,
      logoUrl: db.school.logoUrl || DEFAULT_LOGO,
      needsSetup,
      authenticated,
    });
  });

  app.post('/api/public/logo', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const needsSetup = !envPasscode && db.users.length === 0;
    if (!needsSetup) {
      res.status(403).json({
        error: 'Logo sekolah hanya dapat diubah bebas sebelum admin diklaim, atau setelah masuk sebagai Admin/TU.',
      });
      return;
    }
    const { logoUrl } = req.body as { logoUrl?: unknown };
    if (!isSafeImageSource(logoUrl)) {
      res.status(400).json({ error: 'Format gambar logo harus PNG/JPG/WEBP maksimal 2 MB.' });
      return;
    }
    db.school.logoUrl = logoUrl || DEFAULT_LOGO;
    saveDatabase(db);
    res.json({ logoUrl: db.school.logoUrl });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode || db.users.length > 0) {
      res.status(409).json({ error: 'Akun admin awal sudah diaktifkan.' });
      return;
    }
    const { name, username, password } = req.body as {
      name?: string;
      username?: string;
      password?: string;
    };
    const cleanName = String(name ?? '').trim();
    const cleanUser = String(username ?? '').trim().toLowerCase();
    const cleanPass = String(password ?? '');

    if (cleanName.length < 2 || cleanUser.length < 3 || cleanPass.length < 6) {
      res.status(400).json({
        error: 'Nama minimal 2 karakter, username minimal 3 karakter, dan kata sandi minimal 6 karakter.',
      });
      return;
    }
    if (!/^[a-z0-9._-]+$/.test(cleanUser)) {
      res.status(400).json({
        error: 'Username hanya boleh berisi huruf kecil, angka, titik, garis bawah, atau tanda hubung.',
      });
      return;
    }

    const adminUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      username: cleanUser,
      role: 'Admin',
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(cleanPass),
    };

    db.users.push(adminUser);
    saveDatabase(db);

    const token = signSessionToken(adminUser.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ user: sanitizeUser(adminUser), token });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = String(username ?? '').trim().toLowerCase();
    const cleanPass = String(password ?? '');

    if (!cleanUser || !cleanPass) {
      res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let matchedUser = db.users.find((u) => u.username.toLowerCase() === cleanUser);

    if (envPasscode && cleanUser === 'admin' && safeCompareText(cleanPass, envPasscode)) {
      if (!matchedUser) {
        matchedUser = {
          id: `usr-${crypto.randomUUID().slice(0, 8)}`,
          name: 'Administrator Sekolah',
          username: 'admin',
          role: 'Admin',
          active: true,
          createdAt: new Date().toISOString(),
          passwordHash: hashPassword(envPasscode),
        };
        db.users.push(matchedUser);
        saveDatabase(db);
      }
    } else if (!matchedUser || !verifyPassword(cleanPass, matchedUser.passwordHash)) {
      res.status(401).json({ error: 'Username atau kata sandi salah.' });
      return;
    }

    if (!matchedUser.active) {
      res.status(403).json({ error: 'Akun ini sedang dinonaktifkan oleh Administrator.' });
      return;
    }

    const token = signSessionToken(matchedUser.id);
    setSessionCookie(req, res, token);
    res.json({ user: sanitizeUser(matchedUser), token });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: sanitizeUser(req.authUser!),
      school: db.school,
      students: db.students,
      letters: db.letters,
      users: db.users.map(sanitizeUser),
    });
  });

  // Users CRUD (Admin only)
  app.post('/api/users', requireAuth, requireRole(['Admin']), (req, res) => {
    const { name, username, role, password } = req.body as {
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
      res.status(400).json({ error: 'Lengkapi nama, username (min 3), dan kata sandi (min 6).' });
      return;
    }
    if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
      res.status(400).json({ error: 'Username hanya boleh huruf kecil, angka, titik, underscore, atau strip.' });
      return;
    }
    if (!role || !allowedRoles.includes(role)) {
      res.status(400).json({ error: 'Peran pengguna tidak valid.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      res.status(409).json({ error: 'Username sudah terdaftar.' });
      return;
    }

    const created: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      username: cleanUsername,
      role,
      active: true,
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(cleanPassword),
    };
    db.users.push(created);
    saveDatabase(db);
    res.status(201).json({ user: sanitizeUser(created) });
  });

  app.patch('/api/users/:id', requireAuth, requireRole(['Admin']), (req: AuthedRequest, res) => {
    const { id } = req.params;
    const target = db.users.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const { name, role, active, password } = req.body as {
      name?: string;
      role?: UserRole;
      active?: boolean;
      password?: string;
    };
    if (typeof name === 'string' && name.trim().length >= 2) {
      target.name = name.trim();
    }
    const allowedRoles: UserRole[] = ['Admin', 'Kepala Sekolah', 'Guru Piket', 'Tata Usaha'];
    if (role && allowedRoles.includes(role)) {
      target.role = role;
    }
    if (typeof active === 'boolean') {
      if (target.id === req.authUser!.id && !active) {
        res.status(400).json({ error: 'Tidak dapat menonaktifkan akun Anda sendiri.' });
        return;
      }
      target.active = active;
    }
    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 6) {
        res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        return;
      }
      target.passwordHash = hashPassword(password);
    }
    saveDatabase(db);
    res.json({ user: sanitizeUser(target) });
  });

  app.delete('/api/users/:id', requireAuth, requireRole(['Admin']), (req: AuthedRequest, res) => {
    const { id } = req.params;
    if (id === req.authUser!.id) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' });
      return;
    }
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    db.users.splice(idx, 1);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // School Profile
  app.put('/api/school', requireAuth, requireRole(['Admin', 'Tata Usaha']), (req, res) => {
    const body = req.body as Partial<SchoolProfile>;
    if (!isSafeImageSource(body.logoUrl ?? db.school.logoUrl)) {
      res.status(400).json({ error: 'Format gambar logo tidak valid (maks 2 MB PNG/JPG/WEBP).' });
      return;
    }
    if (!isSafeImageSource(body.kopSuratUrl ?? db.school.kopSuratUrl)) {
      res.status(400).json({ error: 'Format gambar kop surat tidak valid (maks 2 MB PNG/JPG/WEBP).' });
      return;
    }
    if (typeof body.gasWebAppUrl === 'string') {
      const gasCheck = validateGasUrl(body.gasWebAppUrl);
      if (!gasCheck.valid) {
        res.status(400).json({ error: gasCheck.reason });
        return;
      }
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
      logoUrl: body.logoUrl !== undefined ? body.logoUrl || DEFAULT_LOGO : db.school.logoUrl,
      kopSuratUrl: body.kopSuratUrl !== undefined ? body.kopSuratUrl : db.school.kopSuratUrl,
      gasWebAppUrl: body.gasWebAppUrl !== undefined ? body.gasWebAppUrl.trim() : db.school.gasWebAppUrl,
    };
    saveDatabase(db);
    res.json({ school: db.school });
  });

  // Students CRUD & Import
  app.post('/api/students', requireAuth, (req, res) => {
    const body = req.body as Partial<Student>;
    const name = String(body.name ?? '').trim();
    const className = String(body.className ?? '').trim();
    const nisn = String(body.nisn ?? '').trim();
    const nis = String(body.nis ?? '').trim();
    if (!name || !className || (!nisn && !nis)) {
      res.status(400).json({ error: 'Nama, Kelas, dan minimal NISN/NIS wajib diisi.' });
      return;
    }
    const created: Student = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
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
    saveDatabase(db);
    res.status(201).json({ student: created });
  });

  app.put('/api/students/:id', requireAuth, (req, res) => {
    const target = db.students.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
      return;
    }
    const body = req.body as Partial<Student>;
    const name = String(body.name ?? '').trim();
    const className = String(body.className ?? '').trim();
    const nisn = String(body.nisn ?? '').trim();
    const nis = String(body.nis ?? '').trim();
    if (!name || !className || (!nisn && !nis)) {
      res.status(400).json({ error: 'Nama, Kelas, dan minimal NISN/NIS wajib diisi.' });
      return;
    }
    target.nisn = nisn || nis;
    target.nis = nis || nisn;
    target.name = name;
    target.className = className;
    target.major = String(body.major ?? target.major).trim() || 'Umum';
    target.parentName = String(body.parentName ?? '').trim() || '-';
    target.parentPhone = String(body.parentPhone ?? '').trim() || '-';
    target.address = String(body.address ?? '').trim() || '-';
    saveDatabase(db);
    res.json({ student: target });
  });

  app.post('/api/students/import', requireAuth, (req, res) => {
    const { students } = req.body as { students?: Omit<Student, 'id'>[] };
    if (!Array.isArray(students) || students.length === 0) {
      res.status(400).json({ error: 'Tidak ada data siswa yang dikirim.' });
      return;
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
        existing.parentName = String(item.parentName ?? existing.parentName).trim() || existing.parentName;
        existing.parentPhone = String(item.parentPhone ?? existing.parentPhone).trim() || existing.parentPhone;
        existing.address = String(item.address ?? existing.address).trim() || existing.address;
        updated++;
      } else {
        db.students.push({
          id: `stu-${crypto.randomUUID().slice(0, 8)}`,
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
        added++;
      }
    }

    saveDatabase(db);
    res.json({ added, updated, students: db.students });
  });

  app.delete('/api/students/:id', requireAuth, (req, res) => {
    const idx = db.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
      return;
    }
    db.students.splice(idx, 1);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Permit Letters CRUD & SIK Approval
  app.post('/api/letters', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as {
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
    if (!student) {
      res.status(400).json({ error: 'Siswa harus dipilih dari daftar siswa.' });
      return;
    }

    const allowedTypes: PermitType[] = ['SIK', 'Sakit', 'Izin Keluarga', 'Dispensasi'];
    const permitType = body.permitType && allowedTypes.includes(body.permitType) ? body.permitType : 'SIK';
    const date = String(body.date ?? '').trim() || new Date().toISOString().slice(0, 10);
    const startTime = String(body.startTime ?? '').trim();
    const reason = String(body.reason ?? '').trim();

    if (!startTime || reason.length < 4) {
      res.status(400).json({ error: 'Jam keluar dan alasan izin (min 4 karakter) wajib diisi.' });
      return;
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
      id: `let-${crypto.randomUUID().slice(0, 8)}`,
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
      createdBy: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };

    db.letters.unshift(created);
    saveDatabase(db);
    res.status(201).json({ letter: created });
  });

  app.patch('/api/letters/:id/status', requireAuth, (req: AuthedRequest, res) => {
    const letter = db.letters.find((l) => l.id === req.params.id);
    if (!letter) {
      res.status(404).json({ error: 'Surat izin tidak ditemukan.' });
      return;
    }
    const { status, rejectionNote } = req.body as {
      status?: PermitStatus;
      rejectionNote?: string;
    };
    if (status !== 'Disetujui' && status !== 'Ditolak' && status !== 'Menunggu') {
      res.status(400).json({ error: 'Status persetujuan tidak valid.' });
      return;
    }
    if (status === 'Ditolak' && (!rejectionNote || rejectionNote.trim().length < 3)) {
      res.status(400).json({ error: 'Harap cantumkan alasan penolakan minimal 3 karakter.' });
      return;
    }

    letter.status = status;
    if (status === 'Menunggu') {
      letter.approvedBy = undefined;
      letter.approvedAt = undefined;
      letter.rejectionNote = undefined;
    } else {
      letter.approvedBy = req.authUser!.name;
      letter.approvedAt = new Date().toISOString();
      letter.rejectionNote = status === 'Ditolak' ? rejectionNote?.trim() : undefined;
    }

    saveDatabase(db);
    res.json({ letter });
  });

  app.delete('/api/letters/:id', requireAuth, requireRole(['Admin', 'Tata Usaha']), (req, res) => {
    const idx = db.letters.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Surat tidak ditemukan.' });
      return;
    }
    db.letters.splice(idx, 1);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Sync, Test, and Pull with Google Apps Script Web App (/exec)
  app.post('/api/gas/test', requireAuth, requireRole(['Admin', 'Tata Usaha']), async (req, res) => {
    const rawUrl = typeof (req.body as { gasWebAppUrl?: string })?.gasWebAppUrl === 'string'
      ? (req.body as { gasWebAppUrl: string }).gasWebAppUrl.trim()
      : db.school.gasWebAppUrl?.trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'Masukkan URL Google Apps Script Web App terlebih dahulu.' });
      return;
    }
    const check = validateGasUrl(rawUrl);
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }

    try {
      const pingUrl = new URL(rawUrl);
      pingUrl.searchParams.set('action', 'ping');
      const response = await fetch(pingUrl.toString(), { method: 'GET' });
      const data = await response.json().catch(() => null) as { ok?: boolean; service?: string } | null;
      if (!response.ok || !data?.ok) {
        res.status(502).json({ error: `GAS tidak merespons valid (HTTP ${response.status}). Pastikan akses Web App diatur ke "Anyone".` });
        return;
      }
      res.json({ ok: true, service: data.service || 'Google Apps Script Connected' });
    } catch (err) {
      res.status(502).json({
        error: `Gagal menghubungi Google Apps Script: ${err instanceof Error ? err.message : 'Network error'}`,
      });
    }
  });

  // Snapshot Export / Restore for cross-browser backup
  app.get('/api/snapshot/export', requireAuth, requireRole(['Admin', 'Tata Usaha']), (_req, res) => {
    res.json({
      v: 1,
      school: db.school,
      students: db.students,
      letters: db.letters,
      users: db.users,
    });
  });

  app.post('/api/snapshot/restore', (req, res) => {
    const authHeader = req.headers.authorization;
    const cookies = parseCookies(req.headers.cookie);
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : cookies[SESSION_COOKIE] || '';
    const uid = token ? verifySessionToken(token) : null;
    const authUser = uid ? db.users.find((u) => u.id === uid && u.active) : null;

    if (db.users.length > 0 && (!authUser || (authUser.role !== 'Admin' && authUser.role !== 'Tata Usaha'))) {
      res.status(403).json({ error: 'Hanya Admin atau Tata Usaha yang dapat memulihkan cadangan data.' });
      return;
    }

    const body = (req.body ?? {}) as {
      school?: Partial<SchoolProfile>;
      students?: Partial<Student>[];
      letters?: Partial<PermitLetter>[];
      users?: Array<Partial<StoredUser>>;
    };
    if (!body.school || !Array.isArray(body.students) || !Array.isArray(body.letters)) {
      res.status(400).json({ error: 'Format berkas cadangan data tidak valid.' });
      return;
    }

    const s = body.school;
    if (s.name) db.school.name = String(s.name).trim();
    if (s.institutionHeader !== undefined) db.school.institutionHeader = String(s.institutionHeader).trim();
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
    if (s.kopSuratUrl !== undefined && isSafeImageSource(s.kopSuratUrl)) db.school.kopSuratUrl = String(s.kopSuratUrl);
    if (typeof s.gasWebAppUrl === 'string' && validateGasUrl(s.gasWebAppUrl).valid) {
      db.school.gasWebAppUrl = s.gasWebAppUrl.trim();
    }

    db.students = body.students
      .filter((st) => st.name && st.className)
      .map((st) => ({
        id: String(st.id || `stu-${crypto.randomUUID().slice(0, 8)}`),
        nisn: String(st.nisn || st.nis || '-'),
        nis: String(st.nis || st.nisn || '-'),
        name: String(st.name),
        className: String(st.className),
        major: String(st.major || 'Umum'),
        parentName: String(st.parentName || '-'),
        parentPhone: String(st.parentPhone || '-'),
        address: String(st.address || '-'),
        active: st.active !== false,
      }));

    const validTypes: PermitType[] = ['SIK', 'Sakit', 'Izin Keluarga', 'Dispensasi'];
    const validStatuses: PermitStatus[] = ['Menunggu', 'Disetujui', 'Ditolak'];
    db.letters = body.letters
      .filter((l) => l.letterNumber && l.studentName)
      .map((l, idx) => ({
        id: String(l.id || `let-${crypto.randomUUID().slice(0, 8)}`),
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
        createdBy: String(l.createdBy || 'Cadangan'),
        createdAt: String(l.createdAt || new Date().toISOString()),
        approvedBy: l.approvedBy ? String(l.approvedBy) : undefined,
        approvedAt: l.approvedAt ? String(l.approvedAt) : undefined,
        rejectionNote: l.rejectionNote ? String(l.rejectionNote) : undefined,
      }));

    if (Array.isArray(body.users) && body.users.length > 0) {
      const validRoles: UserRole[] = ['Admin', 'Kepala Sekolah', 'Guru Piket', 'Tata Usaha'];
      db.users = body.users
        .filter((u) => u.username && u.name && u.passwordHash)
        .map((u) => ({
          id: String(u.id || `usr-${crypto.randomUUID().slice(0, 8)}`),
          name: String(u.name),
          username: String(u.username).toLowerCase(),
          role: validRoles.includes(u.role as UserRole) ? (u.role as UserRole) : 'Guru Piket',
          active: u.active !== false,
          createdAt: String(u.createdAt || new Date().toISOString()),
          passwordHash: String(u.passwordHash),
        }));
    }

    saveDatabase(db);
    res.json({
      ok: true,
      school: db.school,
      students: db.students,
      letters: db.letters,
      users: db.users.map(sanitizeUser),
    });
  });

  app.post('/api/gas/sync', requireAuth, requireRole(['Admin', 'Tata Usaha']), async (_req, res) => {
    const gasUrl = db.school.gasWebAppUrl?.trim();
    if (!gasUrl) {
      res.status(400).json({ error: 'URL Google Apps Script Web App belum diatur di Profil Sekolah.' });
      return;
    }
    const check = validateGasUrl(gasUrl);
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }

    try {
      const response = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
        res.status(502).json({ error: `GAS merespons status ${response.status}` });
        return;
      }
      res.json({ ok: true, responseText: text.slice(0, 500) });
    } catch (err) {
      res.status(502).json({
        error: `Gagal menghubungi Google Apps Script: ${err instanceof Error ? err.message : 'Network error'}`,
      });
    }
  });

  app.post('/api/gas/pull', requireAuth, async (_req, res) => {
    const gasUrl = db.school.gasWebAppUrl?.trim();
    if (!gasUrl) {
      res.status(400).json({ error: 'URL Google Apps Script Web App belum diatur di Profil Sekolah.' });
      return;
    }
    const check = validateGasUrl(gasUrl);
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }

    try {
      const targetUrl = new URL(gasUrl);
      targetUrl.searchParams.set('action', 'bootstrap');
      const response = await fetch(targetUrl.toString(), { method: 'GET' });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        students?: Partial<Student>[];
        letters?: Partial<PermitLetter>[];
        school?: Partial<SchoolProfile>;
        users?: Array<Partial<StoredUser>>;
      } | null;

      if (!response.ok || !payload?.ok) {
        res.status(502).json({ error: `Gagal menarik data dari Google Sheet (HTTP ${response.status}).` });
        return;
      }

      if (Array.isArray(payload.students) && payload.students.length > 0) {
        db.students = payload.students
          .filter((s) => s.name && s.className)
          .map((s) => ({
            id: String(s.id || `stu-${crypto.randomUUID().slice(0, 8)}`),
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
            id: String(l.id || `let-${crypto.randomUUID().slice(0, 8)}`),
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
        const imported = payload.users
          .filter((u) => u.username && u.name)
          .map((u) => ({
            id: String(u.id || `usr-${crypto.randomUUID().slice(0, 8)}`),
            name: String(u.name),
            username: String(u.username).toLowerCase(),
            role: validRoles.includes(u.role as UserRole) ? (u.role as UserRole) : 'Guru Piket',
            active: u.active !== false && String(u.active).toLowerCase() !== 'false',
            createdAt: String(u.createdAt || new Date().toISOString()),
            passwordHash: String(u.passwordHash || ''),
          }));
        if (imported.length > 0) {
          db.users = imported.map((u) => {
            if (!u.passwordHash) {
              const prev = db.users.find((pu) => pu.username.toLowerCase() === u.username.toLowerCase());
              if (prev) return { ...u, passwordHash: prev.passwordHash };
            }
            return u;
          });
        }
      }

      if (payload.school && typeof payload.school === 'object') {
        const s = payload.school;
        if (s.name) db.school.name = String(s.name).trim();
        if (s.institutionHeader !== undefined) db.school.institutionHeader = String(s.institutionHeader).trim();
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
        if (s.kopSuratUrl !== undefined && isSafeImageSource(s.kopSuratUrl)) db.school.kopSuratUrl = String(s.kopSuratUrl);
      }

      saveDatabase(db);
      res.json({
        ok: true,
        school: db.school,
        students: db.students,
        letters: db.letters,
        users: db.users.map(sanitizeUser),
      });
    } catch (err) {
      res.status(502).json({
        error: `Gagal menarik data dari Google Apps Script: ${err instanceof Error ? err.message : 'Network error'}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIK Sekolah server running on http://localhost:${PORT}`);
  });
}

startServer();
