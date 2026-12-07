import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, CheckCircle2, Clock, FileText, Users } from 'lucide-react';
import type { NavSection, PermitLetter, PermitType, Student } from '../types';
import {
  computeMonthlyPermitStats,
  formatIndonesianDate,
  getAvailableLetterYears,
} from '../utils/letterLogic';
import { StatusLabel } from './StatusLabel';

interface DashboardViewProps {
  letters: PermitLetter[];
  students: Student[];
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({ letters, students, onNavigate }: DashboardViewProps) {
  const availableYears = useMemo(() => getAvailableLetterYears(letters), [letters]);
  const [selectedYear, setSelectedYear] = useState<number>(() => availableYears[0]);
  const [onlyActiveMonths, setOnlyActiveMonths] = useState(false);

  const effectiveYear = availableYears.includes(selectedYear) ? selectedYear : availableYears[0];
  const monthlyData = useMemo(
    () => computeMonthlyPermitStats(letters, effectiveYear),
    [letters, effectiveYear],
  );

  const totalLetters = letters.length;
  const pendingCount = letters.filter((l) => l.status === 'Menunggu').length;
  const approvedCount = letters.filter((l) => l.status === 'Disetujui').length;
  const activeStudents = students.length;

  const permitTypes: { key: PermitType; label: string; barColor: string }[] = [
    { key: 'SIK', label: 'Surat Izin Keluar (SIK)', barColor: 'bg-[#0F4C75]' },
    { key: 'Sakit', label: 'Izin Sakit', barColor: 'bg-amber-600' },
    { key: 'Izin Keluarga', label: 'Izin Keluarga', barColor: 'bg-[#0D9488]' },
    { key: 'Dispensasi', label: 'Dispensasi Kegiatan', barColor: 'bg-emerald-600' },
  ];

  const peakMonth = useMemo(() => {
    let top = monthlyData.months[0];
    for (const m of monthlyData.months) {
      if (m.total > top.total) top = m;
    }
    return top;
  }, [monthlyData]);

  const maxMonthlyShare = useMemo(
    () => Math.max(...monthlyData.months.map((m) => m.sharePct), 1),
    [monthlyData],
  );

  const displayedMonths = onlyActiveMonths
    ? monthlyData.months.filter((m) => m.total > 0)
    : monthlyData.months;

  const recentLetters = letters.slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Administrasi SIK
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ringkasan penerbitan surat izin siswa, persentase bulanan, dan antrean persetujuan SIK.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('approvals')}
            className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            Tinjau Antrean ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => onNavigate('create-letter')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors whitespace-nowrap cursor-pointer"
          >
            Buat Surat Izin
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-sm font-medium">Total Surat Terbit</span>
            <span className="h-8 w-8 rounded-lg bg-[#0F4C75]/10 text-[#0F4C75] flex items-center justify-center">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {totalLetters}
          </p>
          <p className="mt-1 text-xs text-slate-500">Arsip surat izin tercatat</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-sm font-medium">Menunggu Persetujuan</span>
            <span className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-amber-700 font-mono tabular-nums">
            {pendingCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Perlu verifikasi piket / kepsek</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-sm font-medium">SIK Disetujui</span>
            <span className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-700 font-mono tabular-nums">
            {approvedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Siap dicetak &amp; divalidasi</p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-sm font-medium">Siswa Terdaftar</span>
            <span className="h-8 w-8 rounded-lg bg-teal-50 text-[#0D9488] flex items-center justify-center">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900 font-mono tabular-nums">
            {activeStudents}
          </p>
          <p className="mt-1 text-xs text-slate-500">Basis data aktif sekolah</p>
        </div>
      </div>

      {/* Monthly Percentage Analytics */}
      <section
        aria-labelledby="monthly-percentage-heading"
        className="rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-5"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="h-9 w-9 rounded-lg bg-[#0F4C75]/10 text-[#0F4C75] flex items-center justify-center shrink-0 mt-0.5">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="monthly-percentage-heading" className="text-base font-semibold text-slate-900">
                Persentase Surat Izin Per Bulan
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Proporsi bulanan dari total{' '}
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
                  {monthlyData.yearTotal}
                </span>{' '}
                surat pada tahun {effectiveYear}
                {peakMonth.total > 0
                  ? ` · Puncak: ${peakMonth.monthName} (${peakMonth.sharePct}%)`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setOnlyActiveMonths(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  !onlyActiveMonths
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                12 Bulan
              </button>
              <button
                type="button"
                onClick={() => setOnlyActiveMonths(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  onlyActiveMonths
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bulan Aktif
              </button>
            </div>

            <label htmlFor="dashboard-year-select" className="sr-only">
              Pilih Tahun Persentase
            </label>
            <select
              id="dashboard-year-select"
              value={effectiveYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 font-mono tabular-nums focus:border-[#0F4C75] focus:outline-none cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 12-Month Vertical Column Comparison */}
        <div className="grid grid-cols-6 sm:grid-cols-12 gap-2.5 pt-2">
          {monthlyData.months.map((m) => {
            const barHeightPct =
              m.total > 0 ? Math.max(12, Math.round((m.sharePct / maxMonthlyShare) * 100)) : 4;
            const isPeak = m.total > 0 && m.monthIndex === peakMonth.monthIndex;

            return (
              <div key={m.monthIndex} className="flex flex-col items-center">
                <span
                  className={`font-mono text-[11px] tabular-nums mb-1.5 ${
                    m.total > 0 ? 'font-semibold text-slate-800' : 'text-slate-400'
                  }`}
                >
                  {m.sharePct}%
                </span>
                <div className="w-full h-28 rounded-lg bg-slate-100/90 flex items-end p-1">
                  <div
                    className={`w-full rounded-md transition-all ${
                      m.total === 0
                        ? 'bg-slate-200/80'
                        : isPeak
                          ? 'bg-[#0F4C75]'
                          : 'bg-[#0D9488]'
                    }`}
                    style={{ height: `${barHeightPct}%` }}
                    title={`${m.monthName} ${effectiveYear}: ${m.total} surat (${m.sharePct}%)`}
                  />
                </div>
                <span className="mt-1.5 text-xs font-medium text-slate-700">{m.shortLabel}</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {m.total} surat
                </span>
              </div>
            );
          })}
        </div>

        {/* Monthly Breakdown Grid */}
        {displayedMonths.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-600">
            Belum ada surat izin yang tercatat pada tahun {effectiveYear}.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            {displayedMonths.map((m) => (
              <div
                key={m.monthIndex}
                className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">{m.monthName}</p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {m.total} surat · {m.approved} disetujui
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-sm font-bold text-[#0F4C75] tabular-nums">
                    {m.sharePct}%
                  </span>
                  <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                    Acc {m.approvalRatePct}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main Grid: Recent Activity Table & Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Pengajuan Surat Izin Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[#0F4C75] hover:underline whitespace-nowrap cursor-pointer"
            >
              Lihat Semua Riwayat
            </button>
          </div>

          {recentLetters.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-600">Belum ada surat izin yang diterbitkan.</p>
              <button
                type="button"
                onClick={() => onNavigate('create-letter')}
                className="mt-3 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Buat Surat Pertama
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Nomor Surat</th>
                    <th className="py-2.5 px-4">Siswa</th>
                    <th className="py-2.5 px-4">Jenis</th>
                    <th className="py-2.5 px-4">Tanggal</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentLetters.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {item.letterNumber}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{item.studentName}</div>
                        <div className="text-xs text-slate-500">
                          {item.studentClass} · NISN {item.studentNisn}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{item.permitType}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatIndonesianDate(item.date)}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusLabel status={item.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200/90 bg-white p-5 flex flex-col justify-between shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Distribusi Jenis Izin</h2>
            <p className="mt-1 text-xs text-slate-500">
              Proporsi surat izin siswa berdasarkan kategori keperluan.
            </p>

            <div className="mt-5 space-y-4">
              {permitTypes.map((pt) => {
                const count = letters.filter((l) => l.permitType === pt.key).length;
                const pct = totalLetters > 0 ? Math.round((count / totalLetters) * 100) : 0;
                return (
                  <div key={pt.key}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-700">{pt.label}</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${pt.barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-600 flex items-center justify-between">
            <span>Format Nomor &amp; Kop</span>
            <button
              type="button"
              onClick={() => onNavigate('school-profile')}
              className="font-semibold text-[#0F4C75] hover:underline cursor-pointer"
            >
              Atur Kop &amp; Nomor
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

