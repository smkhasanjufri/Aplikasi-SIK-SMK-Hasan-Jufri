import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLettersExcelRows,
  buildMonthlySummaryRows,
  exportLettersToCsv,
  exportStudentsToCsv,
  generateStudentCsvTemplate,
  mapRowsToStudents,
  parseCsvText,
} from './csvLogic';

test('generateStudentCsvTemplate generates valid CSV with headers and sample rows', () => {
  const csv = generateStudentCsvTemplate();
  const rows = parseCsvText(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[0][0], 'NISN');
  assert.equal(rows[0][2], 'Nama Lengkap');
  assert.equal(rows[1][2], 'Ahmad Fauzi Pratama');
});

test('parseCsvText handles semicolon delimiters and quoted commas', () => {
  const sample = 'NISN;Nama Lengkap;Kelas;Alamat\n001;"Dewi, Lestari";XI IPA 1;"Jl. Anggrek; No 2"';
  const rows = parseCsvText(sample);
  assert.equal(rows.length, 2);
  assert.equal(rows[1][1], 'Dewi, Lestari');
  assert.equal(rows[1][3], 'Jl. Anggrek; No 2');
});

test('mapRowsToStudents validates required fields and collects row errors', () => {
  const rows = [
    ['NISN', 'NIS', 'Nama Lengkap', 'Kelas', 'Jurusan / Program', 'Nama Wali', 'No HP Wali', 'Alamat'],
    ['0099887766', '2401', 'Rizky Ramadhan', 'XII TKJ 1', 'TKJ', 'Suparman', '081211112222', 'Jl. Melati'],
    ['0099887767', '2402', '', 'XII TKJ 1', 'TKJ', 'Agus', '0812', 'Jl. Mawar'],
  ];
  const result = mapRowsToStudents(rows);
  assert.equal(result.valid.length, 1);
  assert.equal(result.valid[0].name, 'Rizky Ramadhan');
  assert.equal(result.errors.length, 1);
});

test('exportLettersToCsv produces parseable CSV rows', () => {
  const csv = exportLettersToCsv([
    {
      id: '1',
      letterNumber: '421.3/001/SIK/XII/2026',
      sequenceNumber: 1,
      studentId: 's1',
      studentName: 'Ahmad Fauzi',
      studentNisn: '0084512301',
      studentClass: 'XI RPL 1',
      permitType: 'SIK',
      date: '2026-12-06',
      startTime: '09:30',
      endTime: '11:30',
      reason: 'Kontrol kesehatan gigi',
      escortName: 'Budi Santoso',
      escortRelation: 'Orang Tua',
      status: 'Disetujui',
      createdBy: 'Guru Piket',
      createdAt: '2026-12-06T02:30:00.000Z',
      approvedBy: 'Kepala Sekolah',
      approvedAt: '2026-12-06T02:35:00.000Z',
    },
  ]);
  const rows = parseCsvText(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[1][0], '421.3/001/SIK/XII/2026');
  assert.equal(rows[1][11], 'Disetujui');
});

test('exportStudentsToCsv exports student rows with headers', () => {
  const csv = exportStudentsToCsv([
    {
      id: 'stu-1',
      nisn: '0084512301',
      nis: '2401',
      name: 'Ahmad Fauzi Pratama',
      className: 'XI RPL 1',
      major: 'RPL',
      parentName: 'Budi Santoso',
      parentPhone: '081234567890',
      address: 'Jl. Merdeka No. 10',
      active: true,
    },
  ]);
  const rows = parseCsvText(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0][0], 'NISN');
  assert.equal(rows[1][0], '0084512301');
  assert.equal(rows[1][2], 'Ahmad Fauzi Pratama');
  assert.equal(rows[1][3], 'XI RPL 1');
});

test('buildLettersExcelRows and buildMonthlySummaryRows prepare Excel export data', () => {
  const letters = [
    {
      id: '1',
      letterNumber: '001/SIK-SMKN1/XII/2026',
      sequenceNumber: 1,
      studentId: 's1',
      studentName: 'Ahmad Fauzi',
      studentNisn: '0084512301',
      studentClass: 'XI RPL 1',
      permitType: 'SIK' as const,
      date: '2026-12-06',
      startTime: '09:30',
      endTime: '11:30',
      reason: 'Kontrol gigi',
      escortName: 'Budi Santoso',
      escortRelation: 'Orang Tua',
      status: 'Disetujui' as const,
      createdBy: 'Guru Piket',
      createdAt: '2026-12-06T02:30:00.000Z',
      approvedBy: 'Kepala Sekolah',
    },
  ];
  const excelRows = buildLettersExcelRows(letters);
  assert.equal(excelRows.length, 1);
  assert.equal(excelRows[0][1], '001/SIK-SMKN1/XII/2026');
  assert.match(String(excelRows[0][15]), /^SIK-/);

  const summary = buildMonthlySummaryRows(letters, 2026);
  assert.equal(summary.length, 12);
  assert.equal(summary[11][0], 'Desember 2026');
  assert.equal(summary[11][5], '100.0%');
});


