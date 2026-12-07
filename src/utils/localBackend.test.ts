import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppBootstrapData, PermitLetter, PublicSchoolInfo, SchoolProfile, Student, UserAccount } from '../types';
import { handleLocalApiRequest, type StorageLike } from './localBackend';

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
