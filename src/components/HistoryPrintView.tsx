import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer, Search, Trash2, X } from 'lucide-react';
import writeXlsxFile from 'write-excel-file/browser';
import type { PermitLetter, PermitStatus, PrintPaperFormat, SchoolProfile, UserRole } from '../types';
import { apiRequest, triggerTextDownload } from '../utils/api';
import {
  buildLettersExcelRows,
  buildMonthlySummaryRows,
  exportLettersToCsv,
  LETTER_RECAP_HEADERS,
} from '../utils/csvLogic';
import { formatIndonesianDate, getAvailableLetterYears } from '../utils/letterLogic';
import { LetterDocument } from './LetterDocument';
import { StatusLabel } from './StatusLabel';

interface HistoryPrintViewProps {
  school: SchoolProfile;
  letters: PermitLetter[];
  userRole: UserRole;
  onLetterDeleted: (id: string) => void;
}

const FORMAT_OPTIONS: { id: PrintPaperFormat; label: string }[] = [
  { id: 'thermal-80', label: 'Thermal 80mm' },
  { id: 'thermal-58', label: 'Thermal 58mm' },
  { id: 'a4', label: 'Surat A4' },
];

export function HistoryPrintView({
  school,
  letters,
  userRole,
  onLetterDeleted,
}: HistoryPrintViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | PermitStatus>('Semua');
  const [selectedLetter, setSelectedLetter] = useState<PermitLetter | null>(null);
  const [printFormat, setPrintFormat] = useState<PrintPaperFormat>('thermal-80');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canDelete = userRole === 'Admin' || userRole === 'Tata Usaha';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return letters.filter((l) => {
      if (statusFilter !== 'Semua' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.letterNumber.toLowerCase().includes(q) ||
        l.studentName.toLowerCase().includes(q) ||
        l.studentNisn.toLowerCase().includes(q) ||
        l.studentClass.toLowerCase().includes(q)
      );
    });
  }, [letters, search, statusFilter]);

  const handleDownloadExcel = async () => {
    setErrorMsg(null);
    setExportingExcel(true);
    try {
      const recapRows = buildLettersExcelRows(filtered);
      const headerRow = LETTER_RECAP_HEADERS.map((title) => ({
        value: title,
        fontWeight: 'bold' as const,
        backgroundColor: '#0F4C75',
        color: '#FFFFFF',
      }));

      const dataRows = recapRows.map((row) =>
        row.map((cell) => ({
          value: cell,
          type: typeof cell === 'number' ? Number : String,
        })),
      );

      const recapColumns = [
        { width: 6 },
        { width: 24 },
        { width: 18 },
        { width: 15 },
        { width: 26 },
        { width: 14 },
        { width: 16 },
        { width: 12 },
        { width: 18 },
        { width: 36 },
        { width: 22 },
        { width: 18 },
        { width: 13 },
        { width: 20 },
        { width: 20 },
        { width: 16 },
      ];

      const latestYear = getAvailableLetterYears(filtered)[0];
      const monthlyRows = buildMonthlySummaryRows(filtered, latestYear);
      const monthlyHeaders = [
        'Bulan',
        'Total Surat',
        'Disetujui',
        'Menunggu',
        'Ditolak',
        'Persentase Tahunan',
      ].map((title) => ({
        value: title,
        fontWeight: 'bold' as const,
        backgroundColor: '#0D9488',
        color: '#FFFFFF',
      }));

      const monthlyDataRows = monthlyRows.map((row) =>
        row.map((cell) => ({
          value: cell,
          type: typeof cell === 'number' ? Number : String,
        })),
      );

      const monthlyColumns = [
        { width: 20 },
        { width: 14 },
        { width: 14 },
        { width: 14 },
        { width: 14 },
        { width: 20 },
      ];

      await writeXlsxFile([
        {
          sheet: 'Rekap Surat Izin',
          data: [headerRow, ...dataRows],
          columns: recapColumns,
        },
        {
          sheet: `Persentase ${latestYear}`,
          data: [monthlyHeaders, ...monthlyDataRows],
          columns: monthlyColumns,
        },
      ]).toFile(`rekap_riwayat_surat_izin_${latestYear}.xlsx`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat berkas Excel.');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleDelete = async (letter: PermitLetter) => {
    setErrorMsg(null);
    try {
      await apiRequest(`/api/letters/${letter.id}`, { method: 'DELETE' });
      onLetterDeleted(letter.id);
      if (selectedLetter?.id === letter.id) {
        setSelectedLetter(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus surat.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Riwayat &amp; Cetak Surat Izin
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unduh rekap Excel (.xlsx) atau CSV, lalu cetak struk izin siswa dalam format kertas thermal atau A4.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={exportingExcel}
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            {exportingExcel ? 'Menyiapkan Excel...' : `Download Excel (${filtered.length})`}
          </button>

          <button
            type="button"
            onClick={() => triggerTextDownload('riwayat_surat_izin.csv', exportLettersToCsv(filtered))}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Ekspor CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            aria-label="Cari riwayat surat"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor surat, nama siswa, NISN, atau kelas..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg border border-slate-200 self-start">
          {(['Semua', 'Disetujui', 'Menunggu', 'Ditolak'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-[#0F4C75] shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="no-print rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Table */}
      <div className="no-print rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-600">
            Tidak ada surat izin yang sesuai filter pencarian.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nomor Surat</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4">Tanggal &amp; Jam</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#0F4C75] font-medium tabular-nums whitespace-nowrap">
                      {item.letterNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{item.studentName}</div>
                      <div className="text-xs text-slate-500">
                        {item.studentClass} · NISN {item.studentNisn}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{item.permitType}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <div>{formatIndonesianDate(item.date)}</div>
                      <div className="font-mono tabular-nums text-slate-500">
                        {item.startTime}–{item.endTime || 'Selesai'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={item.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLetter(item)}
                          aria-label={`Cetak surat ${item.studentName} (${item.letterNumber})`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5 text-[#0F4C75]" aria-hidden="true" />
                          Pratinjau &amp; Cetak
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            aria-label={`Hapus surat ${item.letterNumber}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Print Modal */}
      {selectedLetter && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau Cetak ${selectedLetter.letterNumber}`}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[1px] flex items-start justify-center overflow-y-auto p-4 sm:p-6 print:static print:bg-white print:p-0"
        >
          <div className="w-full max-w-3xl bg-white rounded-xl overflow-hidden shadow-xl print:shadow-none print:rounded-none print:max-w-full">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  Pratinjau Cetak — {selectedLetter.letterNumber}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
                  {FORMAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPrintFormat(opt.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        printFormat === opt.id
                          ? 'bg-white text-[#0F4C75] shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Cetak Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLetter(null)}
                  aria-label="Tutup pratinjau cetak"
                  className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-8 bg-slate-100 print:p-0 print:bg-white">
              <LetterDocument
                school={school}
                letter={selectedLetter}
                format={printFormat}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
