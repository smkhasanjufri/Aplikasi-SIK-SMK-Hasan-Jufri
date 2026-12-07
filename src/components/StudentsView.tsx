import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Download, FileSpreadsheet, Filter, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { readSheet } from 'read-excel-file/browser';
import type { Student } from '../types';
import { apiRequest, triggerTextDownload } from '../utils/api';
import {
  exportStudentsToCsv,
  generateStudentCsvTemplate,
  mapRowsToStudents,
  parseCsvText,
} from '../utils/csvLogic';
import { extractClassOptions, filterStudents, suggestMajorForClass } from '../utils/studentLogic';

interface StudentsViewProps {
  students: Student[];
  onStudentAdded: (student: Student) => void;
  onStudentUpdated: (student: Student) => void;
  onStudentsImported: (students: Student[]) => void;
  onStudentDeleted: (id: string) => void;
}

export function StudentsView({
  students,
  onStudentAdded,
  onStudentUpdated,
  onStudentsImported,
  onStudentDeleted,
}: StudentsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customClassMode, setCustomClassMode] = useState(false);

  const [nisn, setNisn] = useState('');
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [major, setMajor] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [importPreview, setImportPreview] = useState<{
    fileName: string;
    valid: Omit<Student, 'id'>[];
    errors: string[];
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const classOptions = useMemo(() => extractClassOptions(students), [students]);

  const activeClassFilter = useMemo(() => {
    if (classFilter === 'ALL') return 'ALL';
    return classOptions.some((opt) => opt.className === classFilter) ? classFilter : 'ALL';
  }, [classFilter, classOptions]);

  const filtered = useMemo(
    () => filterStudents(students, { search, classFilter: activeClassFilter }),
    [students, search, activeClassFilter],
  );

  const handleDownloadTemplate = () => {
    triggerTextDownload('templat_data_siswa.csv', generateStudentCsvTemplate());
    setStatusMessage('Templat CSV siswa berhasil diunduh (templat_data_siswa.csv).');
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const lower = file.name.toLowerCase();
      let rows: Array<Array<string | number | boolean | Date | null | undefined>> = [];

      if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        const text = await file.text();
        rows = parseCsvText(text);
      } else if (lower.endsWith('.xlsx')) {
        rows = await readSheet(file);
      } else {
        throw new Error('Gunakan file berformat .csv atau .xlsx (Excel).');
      }

      const mapped = mapRowsToStudents(rows);
      setImportPreview({
        fileName: file.name,
        valid: mapped.valid,
        errors: mapped.errors,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca berkas impor.');
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.valid.length === 0) return;
    setImporting(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ added: number; updated: number; students: Student[] }>(
        '/api/students/import',
        {
          method: 'POST',
          body: { students: importPreview.valid },
        },
      );
      onStudentsImported(res.students);
      setStatusMessage(
        `Impor selesai: ${res.added} siswa baru ditambahkan, ${res.updated} data siswa diperbarui.`,
      );
      setImportPreview(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data impor.');
    } finally {
      setImporting(false);
    }
  };

  const resetStudentForm = () => {
    setEditingId(null);
    setCustomClassMode(classOptions.length === 0);
    setNisn('');
    setNis('');
    setName('');
    setClassName('');
    setMajor('');
    setParentName('');
    setParentPhone('');
    setAddress('');
  };

  const handleOpenAddForm = () => {
    if (showAddForm && !editingId) {
      resetStudentForm();
      setShowAddForm(false);
      return;
    }
    resetStudentForm();
    if (activeClassFilter !== 'ALL') {
      setCustomClassMode(false);
      setClassName(activeClassFilter);
      const suggested = suggestMajorForClass(students, activeClassFilter);
      if (suggested) setMajor(suggested);
    }
    setShowAddForm(true);
    setErrorMsg(null);
    setStatusMessage(null);
  };

  const handleStartEdit = (stu: Student) => {
    setEditingId(stu.id);
    setNisn(stu.nisn);
    setNis(stu.nis);
    setName(stu.name);
    setClassName(stu.className);
    setCustomClassMode(!classOptions.some((opt) => opt.className === stu.className));
    setMajor(stu.major);
    setParentName(stu.parentName === '-' ? '' : stu.parentName);
    setParentPhone(stu.parentPhone === '-' ? '' : stu.parentPhone);
    setAddress(stu.address === '-' ? '' : stu.address);
    setShowAddForm(true);
    setErrorMsg(null);
    setStatusMessage(null);
  };

  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanClass = className.trim();
    if (!cleanClass) {
      setErrorMsg('Pilih kelas atau ketik nama kelas baru terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        const res = await apiRequest<{ student: Student }>(`/api/students/${editingId}`, {
          method: 'PUT',
          body: { nisn, nis, name, className: cleanClass, major, parentName, parentPhone, address },
        });
        onStudentUpdated(res.student);
        if (activeClassFilter !== 'ALL' && activeClassFilter !== res.student.className) {
          setClassFilter(res.student.className);
        }
        setStatusMessage(`Data siswa "${res.student.name}" berhasil diperbarui.`);
      } else {
        const res = await apiRequest<{ student: Student }>('/api/students', {
          method: 'POST',
          body: { nisn, nis, name, className: cleanClass, major, parentName, parentPhone, address },
        });
        onStudentAdded(res.student);
        if (activeClassFilter !== 'ALL' && activeClassFilter !== res.student.className) {
          setClassFilter(res.student.className);
        }
        setStatusMessage(`Siswa "${res.student.name}" berhasil ditambahkan.`);
      }
      resetStudentForm();
      setShowAddForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (stu: Student) => {
    setErrorMsg(null);
    try {
      await apiRequest(`/api/students/${stu.id}`, { method: 'DELETE' });
      onStudentDeleted(stu.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data siswa.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Data Siswa ({students.length})
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola direktori siswa, unduh templat CSV resmi, atau impor massal dari berkas CSV maupun Excel (.xlsx).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Templat CSV
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx"
            className="hidden"
            aria-label="Pilih berkas CSV atau Excel"
            onChange={(e) => {
              handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import CSV / Excel
          </button>

          <button
            type="button"
            onClick={() => triggerTextDownload('data_siswa.csv', exportStudentsToCsv(filtered))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Ekspor CSV
          </button>

          <button
            type="button"
            onClick={handleOpenAddForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-3.5 py-2 text-xs font-semibold text-white shadow-xs whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah Siswa
          </button>
        </div>
      </div>

      {statusMessage && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {statusMessage}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Import Preview Panel */}
      {importPreview && (
        <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-5 w-5 text-[#0F4C75]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Pratinjau Impor: {importPreview.fileName}
                </h2>
                <p className="text-xs text-slate-600">
                  {importPreview.valid.length} baris valid siap disimpan
                  {importPreview.errors.length > 0 ? ` · ${importPreview.errors.length} baris bermasalah` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setImportPreview(null)}
              aria-label="Batalkan impor"
              className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {importPreview.errors.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
              {importPreview.errors.slice(0, 5).map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          {importPreview.valid.length > 0 && (
            <>
              <div className="overflow-x-auto max-h-56 border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">NISN</th>
                      <th className="py-2 px-3">Nama Lengkap</th>
                      <th className="py-2 px-3">Kelas</th>
                      <th className="py-2 px-3">Jurusan</th>
                      <th className="py-2 px-3">Wali</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importPreview.valid.slice(0, 10).map((s, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-3 font-mono tabular-nums">{s.nisn}</td>
                        <td className="py-1.5 px-3 font-medium text-slate-900">{s.name}</td>
                        <td className="py-1.5 px-3">{s.className}</td>
                        <td className="py-1.5 px-3">{s.major}</td>
                        <td className="py-1.5 px-3">{s.parentName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleConfirmImport}
                  className="rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  {importing ? 'Menyimpan...' : `Simpan ${importPreview.valid.length} Siswa`}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Manual Add / Edit Student Form */}
      {showAddForm && (
        <form
          onSubmit={handleSaveStudent}
          className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              {editingId ? 'Edit Data Siswa' : 'Tambah Data Siswa Manual'}
            </h2>
            <button
              type="button"
              onClick={() => {
                resetStudentForm();
                setShowAddForm(false);
              }}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Tutup
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="stu-nisn" className="block text-xs font-medium text-slate-700 mb-1">
                NISN *
              </label>
              <input
                id="stu-nisn"
                required
                value={nisn}
                onChange={(e) => setNisn(e.target.value)}
                placeholder="0084512309"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="stu-nis" className="block text-xs font-medium text-slate-700 mb-1">
                NIS
              </label>
              <input
                id="stu-nis"
                value={nis}
                onChange={(e) => setNis(e.target.value)}
                placeholder="24251009"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="stu-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                id="stu-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap siswa"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor={customClassMode ? 'stu-class' : 'stu-class-select'}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Kelas *
              </label>
              <select
                id="stu-class-select"
                aria-label="Pilih kelas siswa"
                value={customClassMode ? '__custom__' : className}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    setCustomClassMode(true);
                    setClassName('');
                  } else {
                    setCustomClassMode(false);
                    setClassName(val);
                    const suggested = suggestMajorForClass(students, val);
                    if (suggested && (!major.trim() || major === suggestMajorForClass(students, className))) {
                      setMajor(suggested);
                    }
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">-- Pilih Kelas --</option>
                {classOptions.map((opt) => (
                  <option key={opt.className} value={opt.className}>
                    {opt.className}
                  </option>
                ))}
                <option value="__custom__">+ Tambah Kelas Baru...</option>
              </select>
              {customClassMode && (
                <input
                  id="stu-class"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Ketik kelas baru, misal: X RPL 1"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              )}
            </div>
            <div>
              <label htmlFor="stu-major" className="block text-xs font-medium text-slate-700 mb-1">
                Jurusan / Program
              </label>
              <input
                id="stu-major"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="Rekayasa Perangkat Lunak"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="stu-parent" className="block text-xs font-medium text-slate-700 mb-1">
                Nama Orang Tua / Wali
              </label>
              <input
                id="stu-parent"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="Nama wali"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="stu-phone" className="block text-xs font-medium text-slate-700 mb-1">
                No HP Wali
              </label>
              <input
                id="stu-phone"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                placeholder="0812..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <div>
            <label htmlFor="stu-address" className="block text-xs font-medium text-slate-700 mb-1">
              Alamat
            </label>
            <input
              id="stu-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat tempat tinggal siswa"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#0F4C75] hover:bg-[#16608F] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Class Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              aria-label="Cari data siswa"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NISN, kelas, atau jurusan..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#0F4C75] focus:outline-none"
            />
          </div>

          <div className="relative sm:w-56 shrink-0">
            <Filter className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <select
              id="filter-class"
              aria-label="Pilih Kelas"
              value={activeClassFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm font-medium text-slate-800 focus:border-[#0F4C75] focus:outline-none cursor-pointer"
            >
              <option value="ALL">Semua Kelas ({students.length})</option>
              {classOptions.map((opt) => (
                <option key={opt.className} value={opt.className}>
                  {opt.className} ({opt.count})
                </option>
              ))}
            </select>
          </div>

          {(activeClassFilter !== 'ALL' || search.trim() !== '') && (
            <button
              type="button"
              onClick={() => {
                setClassFilter('ALL');
                setSearch('');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Filter
            </button>
          )}
        </div>

        <p className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
          Menampilkan {filtered.length} dari {students.length} siswa
        </p>
      </div>

      {/* Students Table */}
      <div className="rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              Tidak ada data siswa yang sesuai dengan pilihan kelas atau kata kunci pencarian.
            </p>
            {(activeClassFilter !== 'ALL' || search.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setClassFilter('ALL');
                  setSearch('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Tampilkan Semua Kelas
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">NISN / NIS</th>
                  <th className="py-3 px-4">Nama Lengkap</th>
                  <th className="py-3 px-4">Kelas &amp; Jurusan</th>
                  <th className="py-3 px-4">Orang Tua / Wali</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      <div>{stu.nisn}</div>
                      <div className="text-slate-400">NIS {stu.nis}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{stu.name}</div>
                      <div className="text-xs text-slate-500">{stu.address}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{stu.className}</div>
                      <div className="text-xs text-slate-500">{stu.major}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{stu.parentName}</div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums">
                        {stu.parentPhone}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(stu)}
                          aria-label={`Edit siswa ${stu.name}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-[#0F4C75] hover:border-slate-300 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(stu)}
                          aria-label={`Hapus siswa ${stu.name}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-red-700 hover:border-red-200 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
