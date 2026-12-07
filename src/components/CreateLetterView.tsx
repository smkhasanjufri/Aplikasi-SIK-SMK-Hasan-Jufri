import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, FilePlus2, Printer, Search } from 'lucide-react';
import type { PermitLetter, PermitType, PrintPaperFormat, SchoolProfile, Student } from '../types';
import { apiRequest } from '../utils/api';
import { formatLetterNumber, getNextSequenceNumber } from '../utils/letterLogic';
import { LetterDocument } from './LetterDocument';

interface CreateLetterViewProps {
  school: SchoolProfile;
  students: Student[];
  letters: PermitLetter[];
  currentUserName: string;
  onLetterCreated: (letter: PermitLetter) => void;
  onGoToApprovals: () => void;
}

const PREVIEW_FORMATS: { id: PrintPaperFormat; label: string }[] = [
  { id: 'thermal-80', label: 'Thermal 80mm' },
  { id: 'thermal-58', label: 'Thermal 58mm' },
  { id: 'a4', label: 'Surat A4' },
];

export function CreateLetterView({
  school,
  students,
  letters,
  currentUserName,
  onLetterCreated,
  onGoToApprovals,
}: CreateLetterViewProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentId, setStudentId] = useState<string>(students[0]?.id ?? '');
  const [permitType, setPermitType] = useState<PermitType>('SIK');
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:30');
  const [reason, setReason] = useState('');
  const [escortName, setEscortName] = useState('');
  const [escortRelation, setEscortRelation] = useState('Orang Tua / Wali');
  const [useCustomNumber, setUseCustomNumber] = useState(false);
  const [customNumber, setCustomNumber] = useState('');
  const [previewFormat, setPreviewFormat] = useState<PrintPaperFormat>('thermal-80');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdLetter, setCreatedLetter] = useState<PermitLetter | null>(null);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  const selectedStudent = students.find((s) => s.id === studentId) ?? students[0];

  const nextSequence = useMemo(() => getNextSequenceNumber(letters, date), [letters, date]);

  const autoLetterNumber = useMemo(
    () =>
      formatLetterNumber({
        sequence: nextSequence,
        permitType,
        unitCode: school.letterUnitCode,
        dateStr: date,
      }),
    [school.letterUnitCode, nextSequence, permitType, date],
  );

  const previewLetterNumber = useCustomNumber && customNumber.trim() ? customNumber.trim() : autoLetterNumber;

  const handleSelectStudent = (id: string) => {
    setStudentId(id);
    const stu = students.find((s) => s.id === id);
    if (stu && !escortName) {
      setEscortName(stu.parentName !== '-' ? stu.parentName : '');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCreatedLetter(null);

    if (!selectedStudent) {
      setErrorMsg('Pilih siswa terlebih dahulu (tambahkan siswa di menu Data Siswa jika masih kosong).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ letter: PermitLetter }>('/api/letters', {
        method: 'POST',
        body: {
          studentId: selectedStudent.id,
          permitType,
          date,
          startTime,
          endTime,
          reason,
          escortName: escortName.trim() || selectedStudent.parentName,
          escortRelation,
          customLetterNumber: useCustomNumber ? customNumber.trim() : undefined,
        },
      });
      onLetterCreated(res.letter);
      setCreatedLetter(res.letter);
      setReason('');
      setUseCustomNumber(false);
      setCustomNumber('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat surat izin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Buat Surat Izin Siswa</h1>
          <p className="mt-1 text-sm text-slate-600">
            Lengkapi formulir untuk melihat pratinjau nomor surat dan struk cetak kertas thermal secara langsung.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg border border-slate-200">
            {PREVIEW_FORMATS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setPreviewFormat(fmt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  previewFormat === fmt.id
                    ? 'bg-white text-[#0F4C75] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#0F4C75]" aria-hidden="true" />
            Cetak Pratinjau
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Column */}
        <form
          onSubmit={handleSubmit}
          className="no-print lg:col-span-5 rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 space-y-4"
        >
          {/* Live Letter Number Banner */}
          <div className="rounded-lg border border-sky-200/70 bg-sky-50/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0F4C75]">Pratinjau Nomor Surat</span>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomNumber}
                  onChange={(e) => {
                    setUseCustomNumber(e.target.checked);
                    if (e.target.checked && !customNumber) {
                      setCustomNumber(autoLetterNumber);
                    }
                  }}
                  className="rounded border-slate-300 text-[#0F4C75]"
                />
                Edit manual
              </label>
            </div>
            {useCustomNumber ? (
              <input
                type="text"
                aria-label="Nomor Surat Manual"
                value={customNumber}
                onChange={(e) => setCustomNumber(e.target.value)}
                className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-[#0F4C75] tabular-nums focus:border-[#0F4C75] focus:outline-none"
              />
            ) : (
              <p
                data-testid="letter-number-preview"
                className="mt-1.5 font-mono text-base font-bold text-[#0F4C75] tabular-nums break-all"
              >
                {previewLetterNumber}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-600">
              Nomor urut ke-{String(nextSequence).padStart(3, '0')} tahun {date.slice(0, 4)}
            </p>
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          {createdLetter && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 space-y-2"
            >
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Surat diterbitkan ({createdLetter.letterNumber})
              </div>
              <p className="text-xs text-emerald-800">
                Status saat ini <strong>Menunggu</strong> persetujuan SIK oleh Guru Piket / Kepala Sekolah.
              </p>
              <button
                type="button"
                onClick={onGoToApprovals}
                className="text-xs font-semibold text-emerald-900 underline cursor-pointer"
              >
                Buka Antrean Persetujuan SIK
              </button>
            </div>
          )}

          <div>
            <label htmlFor="student-search" className="block text-sm font-medium text-slate-700 mb-1">
              Cari &amp; Pilih Siswa
            </label>
            <div className="relative mb-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="student-search"
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Ketik nama, NISN, atau kelas..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
              />
            </div>
            <select
              id="student-select"
              aria-label="Pilih Siswa"
              value={selectedStudent?.id ?? ''}
              onChange={(e) => handleSelectStudent(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
            >
              {filteredStudents.length === 0 ? (
                <option value="">Tidak ada siswa cocok</option>
              ) : (
                filteredStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.className} ({s.nisn})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="permit-type" className="block text-sm font-medium text-slate-700 mb-1">
                Jenis Surat Izin
              </label>
              <select
                id="permit-type"
                value={permitType}
                onChange={(e) => setPermitType(e.target.value as PermitType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
              >
                <option value="SIK">Surat Izin Keluar (SIK)</option>
                <option value="Sakit">Izin Sakit</option>
                <option value="Izin Keluarga">Izin Keperluan Keluarga</option>
                <option value="Dispensasi">Dispensasi Kegiatan</option>
              </select>
            </div>

            <div>
              <label htmlFor="permit-date" className="block text-sm font-medium text-slate-700 mb-1">
                Tanggal Izin
              </label>
              <input
                id="permit-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-mono tabular-nums focus:border-[#0F4C75] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="start-time" className="block text-sm font-medium text-slate-700 mb-1">
                Jam Keluar
              </label>
              <input
                id="start-time"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-mono tabular-nums focus:border-[#0F4C75] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="end-time" className="block text-sm font-medium text-slate-700 mb-1">
                Perkiraan Kembali
              </label>
              <input
                id="end-time"
                type="text"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                placeholder="11:30 atau Pulang"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="permit-reason" className="block text-sm font-medium text-slate-700 mb-1">
              Alasan / Keterangan Izin
            </label>
            <textarea
              id="permit-reason"
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Menghadiri acara keluarga / kontrol kesehatan di klinik..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="escort-name" className="block text-sm font-medium text-slate-700 mb-1">
                Nama Penjemput / Wali
              </label>
              <input
                id="escort-name"
                type="text"
                value={escortName}
                onChange={(e) => setEscortName(e.target.value)}
                placeholder={selectedStudent?.parentName || 'Nama penjemput'}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="escort-relation" className="block text-sm font-medium text-slate-700 mb-1">
                Hubungan
              </label>
              <input
                id="escort-relation"
                type="text"
                value={escortRelation}
                onChange={(e) => setEscortRelation(e.target.value)}
                placeholder="Orang Tua / Kakak / Guru"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedStudent}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Menyimpan Surat...' : 'Terbitkan & Ajukan SIK'}
          </button>
        </form>

        {/* Live Letter Preview Column */}
        <div className="lg:col-span-7 flex justify-center">
          <div className={previewFormat === 'a4' ? 'w-full' : 'w-full py-4 rounded-xl border border-slate-200/80 bg-slate-100/70 print:border-0 print:bg-white print:p-0'}>
            <LetterDocument
              school={school}
              format={previewFormat}
              compact
              letter={{
                letterNumber: previewLetterNumber,
                studentName: selectedStudent?.name ?? 'Belum ada siswa terpilih',
                studentNisn: selectedStudent?.nisn ?? '-',
                studentClass: selectedStudent?.className ?? '-',
                permitType,
                date,
                startTime,
                endTime,
                reason: reason.trim() || 'Keperluan izin keluar lingkungan sekolah.',
                escortName: escortName.trim() || selectedStudent?.parentName || 'Wali Murid',
                escortRelation,
                status: 'Menunggu',
                createdBy: currentUserName,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
