import type { PermitLetter, Student } from '../types';
import {
  computeMonthlyPermitStats,
  computeValidationCode,
  formatIndonesianDate,
  getAvailableLetterYears,
} from './letterLogic';

export const STUDENT_CSV_HEADERS = [
  'NISN',
  'NIS',
  'Nama Lengkap',
  'Kelas',
  'Jurusan / Program',
  'Nama Wali',
  'No HP Wali',
  'Alamat',
] as const;

export function generateStudentCsvTemplate(): string {
  const sampleRows = [
    [
      '0084512301',
      '24251001',
      'Ahmad Fauzi Pratama',
      'XI RPL 1',
      'Rekayasa Perangkat Lunak',
      'Budi Santoso',
      '081234567890',
      'Jl. Merdeka No. 12',
    ],
    [
      '0084512302',
      '24251002',
      'Siti Nurhaliza Putri',
      'X TKJ 2',
      'Teknik Komputer dan Jaringan',
      'Hendra Wijaya',
      '081398765432',
      'Jl. Diponegoro No. 45',
    ],
  ];

  const lines = [
    STUDENT_CSV_HEADERS.join(','),
    ...sampleRows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  return '\uFEFF' + lines.join('\r\n');
}

export function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function detectCsvDelimiter(firstLine: string): ',' | ';' {
  let commaCount = 0;
  let semiCount = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commaCount++;
      if (ch === ';') semiCount++;
    }
  }
  return semiCount > commaCount ? ';' : ',';
}

export function parseCsvText(rawText: string): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const lines: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '"') {
      if (inQuotes && cleaned[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && cleaned[i + 1] === '\n') {
        i++;
      }
      if (current.trim().length > 0) {
        lines.push(current);
      }
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) {
    lines.push(current);
  }

  if (lines.length === 0) return [];
  const delimiter = detectCsvDelimiter(lines[0]);

  return lines.map((line) => {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (ch === delimiter && !quoted) {
        cells.push(cell.trim());
        cell = '';
      } else {
        cell += ch;
      }
    }
    cells.push(cell.trim());
    return cells;
  });
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function mapRowsToStudents(
  rows: Array<Array<string | number | boolean | Date | null | undefined>>,
): {
  valid: Omit<Student, 'id'>[];
  errors: string[];
} {
  if (rows.length < 2) {
    return {
      valid: [],
      errors: ['Berkas harus memiliki baris header dan minimal 1 baris data siswa.'],
    };
  }

  const headerCells = rows[0].map((c) => normalizeHeader(String(c ?? '')));

  const findCol = (aliases: string[], fallbackIndex: number): number => {
    for (const alias of aliases) {
      const idx = headerCells.indexOf(alias);
      if (idx !== -1) return idx;
    }
    return fallbackIndex;
  };

  const nisnIdx = findCol(['nisn'], 0);
  const nisIdx = findCol(['nis'], 1);
  const nameIdx = findCol(['namalengkap', 'nama', 'namasiswa', 'studentname'], 2);
  const classIdx = findCol(['kelas', 'class', 'rombel'], 3);
  const majorIdx = findCol(['jurusanprogram', 'jurusan', 'program', 'kompetensi', 'major'], 4);
  const parentNameIdx = findCol(['namawali', 'wali', 'orangtua', 'parentname'], 5);
  const parentPhoneIdx = findCol(['nohpwali', 'hpwali', 'teleponwali', 'nohp', 'phone'], 6);
  const addressIdx = findCol(['alamat', 'address'], 7);

  const valid: Omit<Student, 'id'>[] = [];
  const errors: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) {
      continue;
    }

    const getCell = (idx: number): string => String(row[idx] ?? '').trim();

    const nisn = getCell(nisnIdx);
    const nis = getCell(nisIdx);
    const name = getCell(nameIdx);
    const className = getCell(classIdx);
    const major = getCell(majorIdx);
    const parentName = getCell(parentNameIdx);
    const parentPhone = getCell(parentPhoneIdx);
    const address = getCell(addressIdx);

    if (!name) {
      errors.push(`Baris ${r + 1}: Nama Lengkap wajib diisi.`);
      continue;
    }
    if (!className) {
      errors.push(`Baris ${r + 1} (${name}): Kelas wajib diisi.`);
      continue;
    }
    if (!nisn && !nis) {
      errors.push(`Baris ${r + 1} (${name}): Minimal NISN atau NIS harus diisi.`);
      continue;
    }

    valid.push({
      nisn: nisn || nis,
      nis: nis || nisn,
      name,
      className,
      major: major || 'Umum',
      parentName: parentName || '-',
      parentPhone: parentPhone || '-',
      address: address || '-',
      active: true,
    });
  }

  return { valid, errors };
}

export function exportLettersToCsv(letters: PermitLetter[]): string {
  const headers = [
    'Nomor Surat',
    'Tanggal',
    'NISN',
    'Nama Siswa',
    'Kelas',
    'Jenis Izin',
    'Jam Keluar',
    'Jam Kembali',
    'Alasan',
    'Penjemput',
    'Hubungan',
    'Status',
    'Petugas Pembuat',
    'Penyetuju',
  ];

  const rows = letters.map((l) => [
    l.letterNumber,
    l.date,
    l.studentNisn,
    l.studentName,
    l.studentClass,
    l.permitType,
    l.startTime,
    l.endTime || '-',
    l.reason,
    l.escortName || '-',
    l.escortRelation || '-',
    l.status,
    l.createdBy,
    l.approvedBy || '-',
  ]);

  const lines = [headers.join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];
  return '\uFEFF' + lines.join('\r\n');
}

export function exportStudentsToCsv(students: Student[]): string {
  const rows = students.map((s) => [
    s.nisn,
    s.nis,
    s.name,
    s.className,
    s.major,
    s.parentName,
    s.parentPhone,
    s.address,
  ]);
  const lines = [
    STUDENT_CSV_HEADERS.join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export const LETTER_RECAP_HEADERS = [
  'No',
  'Nomor Surat',
  'Tanggal',
  'NISN',
  'Nama Siswa',
  'Kelas',
  'Jenis Izin',
  'Jam Keluar',
  'Perkiraan Kembali',
  'Alasan',
  'Penjemput',
  'Hubungan',
  'Status',
  'Petugas Pembuat',
  'Penyetuju',
  'Kode Validasi',
] as const;

export function buildLettersExcelRows(letters: PermitLetter[]): Array<Array<string | number>> {
  return letters.map((l, idx) => [
    idx + 1,
    l.letterNumber,
    formatIndonesianDate(l.date),
    l.studentNisn,
    l.studentName,
    l.studentClass,
    l.permitType,
    l.startTime,
    l.endTime || 'Selesai',
    l.reason,
    l.escortName || '-',
    l.escortRelation || '-',
    l.status,
    l.createdBy,
    l.approvedBy || '-',
    l.status === 'Disetujui'
      ? computeValidationCode({
          letterNumber: l.letterNumber,
          studentNisn: l.studentNisn,
          date: l.date,
        })
      : '-',
  ]);
}

export function buildMonthlySummaryRows(
  letters: PermitLetter[],
  targetYear?: number,
): Array<Array<string | number>> {
  const years = getAvailableLetterYears(letters);
  const year = targetYear ?? years[0];
  const { months } = computeMonthlyPermitStats(letters, year);
  return months.map((m) => [
    `${m.monthName} ${year}`,
    m.total,
    m.approved,
    m.pending,
    m.rejected,
    `${m.sharePct.toFixed(1)}%`,
  ]);
}


