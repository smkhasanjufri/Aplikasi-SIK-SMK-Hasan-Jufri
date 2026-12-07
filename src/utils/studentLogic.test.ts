import assert from 'node:assert/strict';
import test from 'node:test';
import type { Student } from '../types';
import { extractClassOptions, filterStudents, suggestMajorForClass } from './studentLogic';

const SAMPLE_STUDENTS: Student[] = [
  {
    id: '1',
    nisn: '0084512301',
    nis: '24251001',
    name: 'Ahmad Fauzi',
    className: 'XI RPL 1',
    major: 'Rekayasa Perangkat Lunak',
    parentName: 'Budi',
    parentPhone: '0812',
    address: 'Jl. A',
    active: true,
  },
  {
    id: '2',
    nisn: '0084512302',
    nis: '24251002',
    name: 'Siti Nurhaliza',
    className: 'X TKJ 2',
    major: 'Teknik Komputer & Jaringan',
    parentName: 'Hendra',
    parentPhone: '0813',
    address: 'Jl. B',
    active: true,
  },
  {
    id: '3',
    nisn: '0084512303',
    nis: '24251003',
    name: 'Bagas Prakoso',
    className: 'XII AKL 1',
    major: 'Akuntansi & Keuangan Lembaga',
    parentName: 'Slamet',
    parentPhone: '0814',
    address: 'Jl. C',
    active: true,
  },
  {
    id: '4',
    nisn: '0084512304',
    nis: '24251004',
    name: 'Rina Marlina',
    className: 'XI RPL 1',
    major: 'Rekayasa Perangkat Lunak',
    parentName: 'Yusuf',
    parentPhone: '0815',
    address: 'Jl. D',
    active: true,
  },
];

test('extractClassOptions returns sorted unique classes with student counts and default major', () => {
  const options = extractClassOptions(SAMPLE_STUDENTS);
  assert.deepEqual(
    options.map((o) => ({ className: o.className, count: o.count })),
    [
      { className: 'X TKJ 2', count: 1 },
      { className: 'XI RPL 1', count: 2 },
      { className: 'XII AKL 1', count: 1 },
    ],
  );
  assert.equal(options[1].defaultMajor, 'Rekayasa Perangkat Lunak');
});

test('filterStudents filters accurately by classFilter and search query', () => {
  const byClass = filterStudents(SAMPLE_STUDENTS, { classFilter: 'XI RPL 1' });
  assert.equal(byClass.length, 2);
  assert.ok(byClass.every((s) => s.className === 'XI RPL 1'));

  const byClassAndSearch = filterStudents(SAMPLE_STUDENTS, {
    classFilter: 'XI RPL 1',
    search: 'rina',
  });
  assert.equal(byClassAndSearch.length, 1);
  assert.equal(byClassAndSearch[0].name, 'Rina Marlina');

  const all = filterStudents(SAMPLE_STUDENTS, { classFilter: 'ALL', search: '' });
  assert.equal(all.length, 4);
});

test('suggestMajorForClass returns dominant major for an existing class', () => {
  assert.equal(suggestMajorForClass(SAMPLE_STUDENTS, 'XI RPL 1'), 'Rekayasa Perangkat Lunak');
  assert.equal(suggestMajorForClass(SAMPLE_STUDENTS, 'X DKV 9'), '');
});
