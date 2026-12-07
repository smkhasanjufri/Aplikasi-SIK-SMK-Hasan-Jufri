import { useState } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import type { PermitLetter, PermitStatus } from '../types';
import { apiRequest } from '../utils/api';
import { formatIndonesianDate } from '../utils/letterLogic';
import { StatusLabel } from './StatusLabel';

interface ApprovalsViewProps {
  letters: PermitLetter[];
  onLetterUpdated: (letter: PermitLetter) => void;
}

export function ApprovalsView({ letters, onLetterUpdated }: ApprovalsViewProps) {
  const [filter, setFilter] = useState<'Semua' | PermitStatus>('Menunggu');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const counts = {
    Semua: letters.length,
    Menunggu: letters.filter((l) => l.status === 'Menunggu').length,
    Disetujui: letters.filter((l) => l.status === 'Disetujui').length,
    Ditolak: letters.filter((l) => l.status === 'Ditolak').length,
  };

  const filtered = filter === 'Semua' ? letters : letters.filter((l) => l.status === filter);

  const updateStatus = async (id: string, status: PermitStatus, note?: string) => {
    setErrorMsg(null);
    setBusyId(id);
    try {
      const res = await apiRequest<{ letter: PermitLetter }>(`/api/letters/${id}/status`, {
        method: 'PATCH',
        body: { status, rejectionNote: note },
      });
      onLetterUpdated(res.letter);
      setRejectingId(null);
      setRejectionNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status SIK.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Persetujuan Surat Izin Keluar (SIK)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verifikasi pengajuan izin siswa oleh Guru Piket atau Kepala Sekolah sebelum surat dicetak.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
          {(['Menunggu', 'Disetujui', 'Ditolak', 'Semua'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200/90 bg-white p-12 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <p className="text-sm font-medium text-slate-700">
            Tidak ada pengajuan surat izin dengan status &ldquo;{filter}&rdquo;.
          </p>
          {filter !== 'Semua' && (
            <button
              type="button"
              onClick={() => setFilter('Semua')}
              className="mt-3 text-xs font-semibold text-[#0F4C75] hover:underline cursor-pointer"
            >
              Tampilkan semua pengajuan
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#0F4C75] tabular-nums">
                    {item.letterNumber}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <StatusLabel status={item.status} />
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-500">
                    {item.permitType} · {formatIndonesianDate(item.date)} ({item.startTime}–{item.endTime || 'Selesai'})
                  </span>
                </div>

                <h2 className="text-base font-semibold text-slate-900">
                  {item.studentName}{' '}
                  <span className="text-sm font-normal text-slate-600">
                    — {item.studentClass} (NISN {item.studentNisn})
                  </span>
                </h2>

                <p className="text-sm text-slate-700">{item.reason}</p>

                <p className="text-xs text-slate-500">
                  Penjemput: {item.escortName} ({item.escortRelation}) · Dibuat oleh {item.createdBy}
                  {item.approvedBy ? ` · Diproses oleh ${item.approvedBy}` : ''}
                </p>

                {item.status === 'Ditolak' && item.rejectionNote && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5 mt-2">
                    Catatan penolakan: {item.rejectionNote}
                  </p>
                )}

                {rejectingId === item.id && (
                  <div className="mt-3 flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      aria-label={`Alasan penolakan untuk ${item.studentName}`}
                      value={rejectionNote}
                      onChange={(e) => setRejectionNote(e.target.value)}
                      placeholder="Tuliskan alasan penolakan SIK..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-red-600 focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => updateStatus(item.id, 'Ditolak', rejectionNote)}
                        className="rounded-lg bg-red-700 hover:bg-red-800 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                      >
                        Konfirmasi Tolak
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectionNote('');
                        }}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.status !== 'Disetujui' && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => updateStatus(item.id, 'Disetujui')}
                    aria-label={`Setujui SIK ${item.studentName} (${item.letterNumber})`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Setujui SIK
                  </button>
                )}

                {item.status !== 'Ditolak' && rejectingId !== item.id && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => {
                      setRejectingId(item.id);
                      setRejectionNote('');
                    }}
                    aria-label={`Tolak SIK ${item.studentName} (${item.letterNumber})`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Tolak
                  </button>
                )}

                {item.status !== 'Menunggu' && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => updateStatus(item.id, 'Menunggu')}
                    aria-label={`Kembalikan ke menunggu ${item.studentName} (${item.letterNumber})`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 px-3 py-2 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Tinjau Ulang
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
