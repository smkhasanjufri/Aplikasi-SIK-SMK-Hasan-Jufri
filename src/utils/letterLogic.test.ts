import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMonthlyPermitStats,
  computeValidationCode,
  formatIndonesianDate,
  formatLetterNumber,
  getAvailableLetterYears,
  getNextSequenceNumber,
  toRomanMonth,
  validateGasUrl,
} from './letterLogic';

test('toRomanMonth converts 0-indexed months accurately', () => {
  assert.equal(toRomanMonth(0), 'I');
  assert.equal(toRomanMonth(7), 'VIII');
  assert.equal(toRomanMonth(11), 'XII');
  assert.equal(toRomanMonth(-1), 'I');
});

test('formatLetterNumber generates clean school letter numbers without classification prefix', () => {
  const num = formatLetterNumber({
    sequence: 4,
    permitType: 'SIK',
    unitCode: 'SMK',
    dateStr: '2026-12-06',
  });
  assert.equal(num, '004/SIK-SMK/XII/2026');

  const noUnit = formatLetterNumber({
    sequence: 12,
    permitType: 'Sakit',
    unitCode: '',
    dateStr: '2026-03-15',
  });
  assert.equal(noUnit, '012/SKT/III/2026');
});

test('getNextSequenceNumber increments per year', () => {
  const letters = [
    { sequenceNumber: 1, date: '2025-11-10' },
    { sequenceNumber: 2, date: '2026-01-05' },
    { sequenceNumber: 5, date: '2026-12-01' },
  ];
  assert.equal(getNextSequenceNumber(letters, '2026-12-06'), 6);
  assert.equal(getNextSequenceNumber(letters, '2027-01-02'), 1);
});

test('formatIndonesianDate formats ISO dates to Indonesian prose', () => {
  assert.equal(formatIndonesianDate('2026-12-06'), '06 Desember 2026');
  assert.equal(formatIndonesianDate('2026-08-17'), '17 Agustus 2026');
});

test('validateGasUrl allows empty or official script.google.com HTTPS URLs only', () => {
  assert.equal(validateGasUrl('').valid, true);
  assert.equal(
    validateGasUrl('https://script.google.com/macros/s/AKfycbx123/exec').valid,
    true,
  );
  assert.equal(validateGasUrl('http://script.google.com/macros/s/abc/exec').valid, false);
  assert.equal(validateGasUrl('http://127.0.0.1:8080/exec').valid, false);
  assert.equal(validateGasUrl('https://evil.example.com/exec').valid, false);
});

test('computeValidationCode returns deterministic SIK verification code', () => {
  const first = computeValidationCode({
    letterNumber: '001/SIK/XII/2026',
    studentNisn: '0084512301',
    date: '2026-12-06',
  });
  const second = computeValidationCode({
    letterNumber: '001/SIK/XII/2026',
    studentNisn: '0084512301',
    date: '2026-12-06',
  });
  assert.equal(first, second);
  assert.match(first, /^SIK-[A-Z0-9]{7,8}$/);
});

test('computeMonthlyPermitStats computes monthly distribution percentages accurately', () => {
  const sample = [
    { date: '2026-10-05', status: 'Disetujui' as const },
    { date: '2026-11-12', status: 'Menunggu' as const },
    { date: '2026-12-01', status: 'Disetujui' as const },
    { date: '2026-12-06', status: 'Ditolak' as const },
  ];
  assert.deepEqual(getAvailableLetterYears(sample), [2026]);
  const stats = computeMonthlyPermitStats(sample, 2026);
  assert.equal(stats.yearTotal, 4);
  assert.equal(stats.months[9].total, 1);
  assert.equal(stats.months[9].sharePct, 25);
  assert.equal(stats.months[11].total, 2);
  assert.equal(stats.months[11].sharePct, 50);
  assert.equal(stats.months[11].approvalRatePct, 50);
});

