import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppBootstrapData, PermitLetter, PublicSchoolInfo, SchoolProfile, Student, UserAccount } from '../types';
import { shouldUseStandaloneBackend } from './api';
import { handleLocalApiRequest, resetStandaloneSyncFlag, type StorageLike } from './localBackend';
import { encodeSnapshotToUrl, type ShareableSnapshotPayload } from './shareSync';

function createMockStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

test('standalone GitHub Pages fallback handles initial setup, login, CRUD, and session persistence', async () => {
  const storage = createMockStorage();

  const pubInitial = await handleLocalApiRequest<PublicSchoolInfo>('/api/public/school', {
    storage,
  });
  assert.equal(pubInitial.needsSetup, true);
  assert.equal(pubInitial.authenticated, false);

  const claimRes = await handleLocalApiRequest<{ user: UserAccount; token: string }>(
    '/api/auth/claim-admin',
    {
      method: 'POST',
      body: { name: 'Admin Sekolah', username: 'admin', password: 'password123' },
      storage,
    },
  );
  assert.equal(claimRes.user.role, 'Admin');
  assert.ok(claimRes.token.startsWith('local:'));

  const pubAfterClaim = await handleLocalApiRequest<PublicSchoolInfo>('/api/public/school', {
    storage,
  });
  assert.equal(pubAfterClaim.needsSetup, false);
  assert.equal(pubAfterClaim.authenticated, true);

  const boot = await handleLocalApiRequest<AppBootstrapData>('/api/bootstrap', { storage });
  assert.equal(boot.user.username, 'admin');
  assert.ok(boot.students.length >= 6);
  assert.ok(boot.letters.length >= 5);

  const stuRes = await handleLocalApiRequest<{ student: Student }>('/api/students', {
    method: 'POST',
    body: {
      nisn: '0099887766',
      nis: '2425999',
      name: 'Dewi Lestari',
      className: 'XI TKJ 1',
      major: 'Teknik Komputer & Jaringan',
    },
    storage,
  });
  assert.equal(stuRes.student.name, 'Dewi Lestari');

  const letRes = await handleLocalApiRequest<{ letter: PermitLetter }>('/api/letters', {
    method: 'POST',
    body: {
      studentId: stuRes.student.id,
      permitType: 'SIK',
      date: '2026-12-07',
      startTime: '09:00',
      endTime: '11:00',
      reason: 'Mengikuti lomba karya ilmiah remaja.',
    },
    storage,
  });
  assert.match(letRes.letter.letterNumber, /^\d{3}\/SIK-SMKN1\/XII\/2026$/);
  assert.equal(letRes.letter.status, 'Menunggu');

  const approved = await handleLocalApiRequest<{ letter: PermitLetter }>(
    `/api/letters/${letRes.letter.id}/status`,
    {
      method: 'PATCH',
      body: { status: 'Disetujui' },
      storage,
    },
  );
  assert.equal(approved.letter.status, 'Disetujui');

  const updatedSchool = await handleLocalApiRequest<{ school: SchoolProfile }>('/api/school', {
    method: 'PUT',
    body: { name: 'SMK Negeri 1 GitHub', city: 'Bandung' },
    storage,
  });
  assert.equal(updatedSchool.school.name, 'SMK Negeri 1 GitHub');

  await handleLocalApiRequest('/api/auth/logout', { method: 'POST', storage });
  await assert.rejects(
    () =>
      handleLocalApiRequest('/api/auth/login', {
        method: 'POST',
        body: { username: 'admin', password: 'wrong' },
        storage,
      }),
    /Username atau kata sandi salah/,
  );

  const relogin = await handleLocalApiRequest<{ user: UserAccount; token: string }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: { username: 'admin', password: 'password123' },
      storage,
    },
  );
  assert.equal(relogin.user.username, 'admin');
});

test('standalone fallback connects directly to Google Apps Script endpoints', async () => {
  const storage = createMockStorage();
  await handleLocalApiRequest('/api/auth/claim-admin', {
    method: 'POST',
    body: { name: 'Admin', username: 'admin', password: 'password123' },
    storage,
  });
  await handleLocalApiRequest('/api/school', {
    method: 'PUT',
    body: { gasWebAppUrl: 'https://script.google.com/macros/s/demo-id/exec' },
    storage,
  });

  let capturedPostHeaders: Record<string, string> | undefined;
  const mockFetch: typeof fetch = async (_input, init) => {
    if (init?.method === 'POST') {
      capturedPostHeaders = init.headers as Record<string, string>;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({ ok: true, service: 'SIK Sekolah Google Apps Script' }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    );
  };

  const pingRes = await handleLocalApiRequest<{ ok: boolean; service: string }>('/api/gas/test', {
    method: 'POST',
    body: {},
    storage,
    fetchFn: mockFetch,
  });
  assert.equal(pingRes.ok, true);

  const syncRes = await handleLocalApiRequest<{ ok: boolean }>('/api/gas/sync', {
    method: 'POST',
    storage,
    fetchFn: mockFetch,
  });
  assert.equal(syncRes.ok, true);
  assert.equal(capturedPostHeaders?.['Content-Type'], 'text/plain;charset=utf-8');
});

test('cross-browser GAS auto-push & auto-pull preserves changes and credentials across browsers', async () => {
  const gasCloudStore: {
    school?: unknown;
    students?: unknown;
    letters?: unknown;
    users?: unknown;
  } = {};

  const mockGasFetch: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (init?.method === 'POST') {
      const payload = JSON.parse(String(init.body ?? '{}')) as {
        action?: string;
        school?: unknown;
        students?: unknown;
        letters?: unknown;
        users?: unknown;
      };
      if (payload.action === 'syncAll') {
        gasCloudStore.school = payload.school;
        gasCloudStore.students = payload.students;
        gasCloudStore.letters = payload.letters;
        gasCloudStore.users = payload.users;
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    const u = new URL(urlStr);
    if (u.searchParams.get('action') === 'bootstrap') {
      return new Response(
        JSON.stringify({
          ok: true,
          school: gasCloudStore.school ?? {},
          students: gasCloudStore.students ?? [],
          letters: gasCloudStore.letters ?? [],
          users: gasCloudStore.users ?? [],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({ ok: false }), { status: 404 });
  };

  // Browser A: set up admin, connect GAS, rename school
  const browserA = createMockStorage();
  const gasUrl = 'https://script.google.com/macros/s/cross-browser-sync/exec';

  await handleLocalApiRequest('/api/auth/claim-admin', {
    method: 'POST',
    body: { name: 'Admin A', username: 'admina', password: 'secret123' },
    storage: browserA,
    fetchFn: mockGasFetch,
  });

  await handleLocalApiRequest('/api/school', {
    method: 'PUT',
    body: { name: 'SMK Negeri Lintas Browser', city: 'Yogyakarta', gasWebAppUrl: gasUrl },
    storage: browserA,
    fetchFn: mockGasFetch,
  });

  // Verify auto-push saved Browser A changes to GAS cloud store
  assert.ok(gasCloudStore.school);
  assert.equal((gasCloudStore.school as SchoolProfile).name, 'SMK Negeri Lintas Browser');
  assert.equal((gasCloudStore.users as Array<{ username: string }>).length, 1);

  // Browser B: fresh storage with GAS URL pre-populated (like opening ?gas=... link)
  const browserB = createMockStorage();
  browserB.setItem(
    'sik_sekolah_standalone_db_v1',
    JSON.stringify({
      users: [],
      school: { gasWebAppUrl: gasUrl },
      students: [],
      letters: [],
    }),
  );
  resetStandaloneSyncFlag();

  const pubB = await handleLocalApiRequest<PublicSchoolInfo>('/api/public/school', {
    storage: browserB,
    fetchFn: mockGasFetch,
  });
  assert.equal(pubB.name, 'SMK Negeri Lintas Browser');
  assert.equal(pubB.city, 'Yogyakarta');
  assert.equal(pubB.needsSetup, false);

  // Browser B can sign in using Browser A's synced user credentials
  const loginB = await handleLocalApiRequest<{ user: UserAccount; token: string }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: { username: 'admina', password: 'secret123' },
      storage: browserB,
      fetchFn: mockGasFetch,
    },
  );
  assert.equal(loginB.user.username, 'admina');
});

test('snapshot export/restore and compressed #snapshot= URL work without Google Sheets', async () => {
  const browserA = createMockStorage();
  await handleLocalApiRequest('/api/auth/claim-admin', {
    method: 'POST',
    body: { name: 'Admin Lokal', username: 'adminlokal', password: 'password99' },
    storage: browserA,
  });
  await handleLocalApiRequest('/api/school', {
    method: 'PUT',
    body: { name: 'SMA Harapan Bangsa', city: 'Surabaya' },
    storage: browserA,
  });

  const snapshot = await handleLocalApiRequest<ShareableSnapshotPayload>('/api/snapshot/export', {
    storage: browserA,
  });
  const shareUrl = await encodeSnapshotToUrl(snapshot);
  assert.ok(shareUrl.includes('#snapshot='));

  // Browser B receives snapshot JSON (or decoded from #snapshot=) before setup
  const browserB = createMockStorage();
  const restoreRes = await handleLocalApiRequest<{
    ok: boolean;
    school: SchoolProfile;
    users: UserAccount[];
  }>('/api/snapshot/restore', {
    method: 'POST',
    body: snapshot,
    storage: browserB,
  });

  assert.equal(restoreRes.ok, true);
  assert.equal(restoreRes.school.name, 'SMA Harapan Bangsa');
  assert.equal(restoreRes.users[0].username, 'adminlokal');

  const pubB = await handleLocalApiRequest<PublicSchoolInfo>('/api/public/school', {
    storage: browserB,
  });
  assert.equal(pubB.needsSetup, false);
  assert.equal(pubB.name, 'SMA Harapan Bangsa');

  const loginB = await handleLocalApiRequest<{ user: UserAccount }>('/api/auth/login', {
    method: 'POST',
    body: { username: 'adminlokal', password: 'password99' },
    storage: browserB,
  });
  assert.equal(loginB.user.username, 'adminlokal');
});

test('shouldUseStandaloneBackend detects Vercel, GitHub Pages, and VITE_STANDALONE_MODE cleanly', () => {
  assert.equal(shouldUseStandaloneBackend('sik-sekolah.vercel.app'), true);
  assert.equal(shouldUseStandaloneBackend('sekolahku.github.io'), true);
  assert.equal(shouldUseStandaloneBackend('sik.sekolah.sch.id', 'true'), true);
  assert.equal(shouldUseStandaloneBackend('localhost'), false);
  assert.equal(shouldUseStandaloneBackend('ais-dev-example.run.app'), false);
});


