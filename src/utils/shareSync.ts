import type { PermitLetter, SchoolProfile, Student, UserAccount } from '../types';
import { validateGasUrl } from './letterLogic';

export interface ShareableSnapshotPayload {
  v: 1;
  school: SchoolProfile;
  students: Student[];
  letters: PermitLetter[];
  users?: Array<UserAccount & { passwordHash?: string }>;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function compressText(text: string): Promise<string> {
  const raw = new TextEncoder().encode(text);
  if (typeof CompressionStream === 'function') {
    const cs = new CompressionStream('deflate-raw');
    const bufPromise = new Response(cs.readable).arrayBuffer();
    const writer = cs.writable.getWriter();
    await writer.write(raw);
    await writer.close();
    const buf = await bufPromise;
    return `z:${bytesToBase64Url(new Uint8Array(buf))}`;
  }
  return `u:${bytesToBase64Url(raw)}`;
}

async function decompressText(encoded: string): Promise<string> {
  if (encoded.startsWith('z:') && typeof DecompressionStream === 'function') {
    const bytes = base64UrlToBytes(encoded.slice(2));
    const ds = new DecompressionStream('deflate-raw');
    const bufPromise = new Response(ds.readable).arrayBuffer();
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(bytes));
    await writer.close();
    const buf = await bufPromise;
    return new TextDecoder().decode(buf);
  }
  if (encoded.startsWith('u:')) {
    const bytes = base64UrlToBytes(encoded.slice(2));
    return new TextDecoder().decode(bytes);
  }
  throw new Error('Format snapshot URL tidak didukung.');
}

export function getGasUrlFromLocation(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = (params.get('gas') || '').trim();
    if (fromQuery && validateGasUrl(fromQuery).valid) {
      return fromQuery;
    }
    const envGas = (import.meta.env?.VITE_GAS_WEB_APP_URL as string | undefined)?.trim() || '';
    if (envGas && validateGasUrl(envGas).valid) {
      return envGas;
    }
  } catch {
    // Ignore URL parse error
  }
  return '';
}

export function syncGasUrlInAddressBar(gasUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    const current = new URL(window.location.href);
    const trimmed = gasUrl.trim();
    if (trimmed && validateGasUrl(trimmed).valid) {
      current.searchParams.set('gas', trimmed);
    } else {
      current.searchParams.delete('gas');
    }
    window.history.replaceState(null, '', current.toString());
  } catch {
    // Ignore history API error
  }
}

export async function encodeSnapshotToUrl(payload: ShareableSnapshotPayload): Promise<string> {
  // Keep URL under browser limits by dropping oversized (>25KB) base64 images only if needed
  const slimSchool: SchoolProfile = { ...payload.school };
  if (slimSchool.kopSuratUrl && slimSchool.kopSuratUrl.length > 25000) {
    slimSchool.kopSuratUrl = '';
  }
  if (slimSchool.logoUrl && slimSchool.logoUrl.startsWith('data:image/') && slimSchool.logoUrl.length > 25000) {
    slimSchool.logoUrl = '/src/assets/images/school_emblem_default_1796615794308.jpg';
  }
  const cleanPayload: ShareableSnapshotPayload = {
    v: 1,
    school: slimSchool,
    students: payload.students,
    letters: payload.letters,
    users: payload.users,
  };
  const encoded = await compressText(JSON.stringify(cleanPayload));
  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://example.github.io/';
  return `${baseUrl}#snapshot=${encoded}`;
}

export async function extractSnapshotFromLocation(): Promise<ShareableSnapshotPayload | null> {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const match = /^#snapshot=(.+)$/.exec(hash);
  if (!match) return null;
  const raw = await decompressText(match[1]);
  const parsed = JSON.parse(raw) as ShareableSnapshotPayload;
  if (!parsed || parsed.v !== 1 || !parsed.school || !Array.isArray(parsed.students) || !Array.isArray(parsed.letters)) {
    return null;
  }
  // Clean hash after reading so reload doesn't repeatedly overwrite newer edits
  const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  window.history.replaceState(null, '', cleanUrl);
  return parsed;
}
