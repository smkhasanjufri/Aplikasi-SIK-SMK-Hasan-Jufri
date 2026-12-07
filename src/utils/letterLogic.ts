import type { PermitLetter, PermitType } from '../types';

const ROMAN_MONTHS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
];

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function toRomanMonth(monthIndexZeroBased: number): string {
  if (monthIndexZeroBased < 0 || monthIndexZeroBased > 11 || Number.isNaN(monthIndexZeroBased)) {
    return 'I';
  }
  return ROMAN_MONTHS[monthIndexZeroBased];
}

export function getPermitCode(permitType: PermitType): string {
  switch (permitType) {
    case 'SIK':
      return 'SIK';
    case 'Sakit':
      return 'SKT';
    case 'Izin Keluarga':
      return 'IZN';
    case 'Dispensasi':
      return 'DSP';
    default:
      return 'SIK';
  }
}

export function getPermitLabel(permitType: PermitType): string {
  switch (permitType) {
    case 'SIK':
      return 'Surat Izin Keluar (SIK)';
    case 'Sakit':
      return 'Izin Sakit';
    case 'Izin Keluarga':
      return 'Izin Keperluan Keluarga';
    case 'Dispensasi':
      return 'Dispensasi Kegiatan';
    default:
      return permitType;
  }
}

export function parseDateParts(dateStr: string): { year: number; monthZeroBased: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (match) {
    const year = Number(match[1]);
    const monthZeroBased = Number(match[2]) - 1;
    const day = Number(match[3]);
    if (monthZeroBased >= 0 && monthZeroBased <= 11 && day >= 1 && day <= 31) {
      return { year, monthZeroBased, day };
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    monthZeroBased: now.getMonth(),
    day: now.getDate(),
  };
}

export function formatLetterNumber(params: {
  sequence: number;
  permitType: PermitType;
  unitCode: string;
  dateStr: string;
}): string {
  const unitCode = params.unitCode.trim();
  const seqPadded = String(Math.max(1, Math.floor(params.sequence))).padStart(3, '0');
  const typeCode = getPermitCode(params.permitType);
  const { year, monthZeroBased } = parseDateParts(params.dateStr);
  const romanMonth = toRomanMonth(monthZeroBased);

  if (unitCode) {
    return `${seqPadded}/${typeCode}-${unitCode}/${romanMonth}/${year}`;
  }
  return `${seqPadded}/${typeCode}/${romanMonth}/${year}`;
}

export function getNextSequenceNumber(letters: Pick<PermitLetter, 'sequenceNumber' | 'date'>[], dateStr: string): number {
  const { year } = parseDateParts(dateStr);
  let maxSeq = 0;
  for (const letter of letters) {
    const letterYear = parseDateParts(letter.date).year;
    if (letterYear === year && typeof letter.sequenceNumber === 'number') {
      if (letter.sequenceNumber > maxSeq) {
        maxSeq = letter.sequenceNumber;
      }
    }
  }
  return maxSeq + 1;
}

export function formatIndonesianDate(dateStr: string): string {
  const { year, monthZeroBased, day } = parseDateParts(dateStr);
  const monthName = INDONESIAN_MONTHS[monthZeroBased] ?? 'Januari';
  return `${String(day).padStart(2, '0')} ${monthName} ${year}`;
}

export function validateGasUrl(rawUrl: string): { valid: boolean; reason?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, reason: 'URL Google Apps Script harus menggunakan HTTPS.' };
    }
    const host = parsed.hostname.toLowerCase();
    const isGoogleScriptHost =
      host === 'script.google.com' || host === 'script.googleusercontent.com';
    if (!isGoogleScriptHost) {
      return {
        valid: false,
        reason: 'Host URL harus berasal dari script.google.com.',
      };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Format URL tidak valid.' };
  }
}

export function computeValidationCode(params: {
  letterNumber: string;
  studentNisn: string;
  date: string;
}): string {
  const input = `${params.letterNumber}|${params.studentNisn}|${params.date}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(0, 8);
  return `SIK-${code}`;
}

export interface MonthlyPermitStat {
  monthIndex: number;
  monthName: string;
  shortLabel: string;
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  sharePct: number;
  approvalRatePct: number;
}

const SHORT_INDONESIAN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function getAvailableLetterYears(letters: Pick<PermitLetter, 'date'>[]): number[] {
  const years = new Set<number>();
  for (const letter of letters) {
    years.add(parseDateParts(letter.date).year);
  }
  if (years.size === 0) {
    years.add(new Date().getFullYear());
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function computeMonthlyPermitStats(
  letters: Pick<PermitLetter, 'date' | 'status'>[],
  targetYear: number,
): {
  yearTotal: number;
  months: MonthlyPermitStat[];
} {
  const buckets = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx,
    monthName: INDONESIAN_MONTHS[idx],
    shortLabel: SHORT_INDONESIAN_MONTHS[idx],
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
  }));

  let yearTotal = 0;
  for (const letter of letters) {
    const { year, monthZeroBased } = parseDateParts(letter.date);
    if (year !== targetYear) continue;
    const bucket = buckets[monthZeroBased];
    if (!bucket) continue;
    yearTotal += 1;
    bucket.total += 1;
    if (letter.status === 'Disetujui') bucket.approved += 1;
    else if (letter.status === 'Ditolak') bucket.rejected += 1;
    else bucket.pending += 1;
  }

  const months: MonthlyPermitStat[] = buckets.map((b) => ({
    ...b,
    sharePct: yearTotal > 0 ? Math.round((b.total / yearTotal) * 1000) / 10 : 0,
    approvalRatePct: b.total > 0 ? Math.round((b.approved / b.total) * 1000) / 10 : 0,
  }));

  return { yearTotal, months };
}


