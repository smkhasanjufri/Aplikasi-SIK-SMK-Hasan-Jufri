import { useState } from 'react';
import type { PermitLetter, PrintPaperFormat, SchoolProfile } from '../types';
import { resolveLogoUrl } from '../utils/assets';
import { computeValidationCode, formatIndonesianDate, getPermitLabel } from '../utils/letterLogic';

interface LetterDocumentProps {
  school: SchoolProfile;
  letter: Pick<
    PermitLetter,
    | 'letterNumber'
    | 'studentName'
    | 'studentNisn'
    | 'studentClass'
    | 'permitType'
    | 'date'
    | 'startTime'
    | 'endTime'
    | 'reason'
    | 'escortName'
    | 'escortRelation'
    | 'status'
    | 'createdBy'
    | 'approvedBy'
  >;
  format?: PrintPaperFormat;
  compact?: boolean;
}

export function LetterDocument({
  school,
  letter,
  format = 'thermal-80',
  compact = false,
}: LetterDocumentProps) {
  const [logoError, setLogoError] = useState(false);
  const [kopError, setKopError] = useState(false);

  const showCustomKop = Boolean(school.kopSuratUrl) && !kopError;
  const validationCode =
    letter.status === 'Disetujui'
      ? computeValidationCode({
          letterNumber: letter.letterNumber,
          studentNisn: letter.studentNisn,
          date: letter.date,
        })
      : null;

  if (format === 'thermal-80' || format === 'thermal-58') {
    const isNarrow = format === 'thermal-58';
    const pageRule = isNarrow
      ? '@page { size: 58mm auto; margin: 2mm; }'
      : '@page { size: 80mm auto; margin: 3mm; }';

    return (
      <>
        <style media="print">{pageRule}</style>
        <article
          data-testid="thermal-receipt-sheet"
          className={`mx-auto bg-white text-slate-950 font-mono border border-dashed border-slate-300 shadow-[0_2px_10px_rgba(15,23,42,0.06)] ${
            isNarrow
              ? 'print-only-thermal-58 w-[240px] max-w-full p-3.5 text-[11px] leading-snug'
              : 'print-only-thermal-80 w-[320px] max-w-full p-5 text-[12px] leading-relaxed'
          }`}
        >
          {/* Header Thermal */}
          <header className="text-center pb-3 border-b border-dashed border-slate-400">
            {showCustomKop ? (
              <img
                src={school.kopSuratUrl}
                alt={`Kop Surat ${school.name}`}
                referrerPolicy="no-referrer"
                onError={() => setKopError(true)}
                className="w-full max-h-14 object-contain mx-auto mb-1.5 grayscale contrast-125"
              />
            ) : (
              <>
                {school.logoUrl && !logoError && (
                  <img
                    src={resolveLogoUrl(school.logoUrl)}
                    alt={`Logo ${school.name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className={`${isNarrow ? 'h-10 w-10' : 'h-12 w-12'} object-contain mx-auto mb-1.5 grayscale contrast-125`}
                  />
                )}
                <p className="font-bold uppercase tracking-tight text-slate-950 text-[12px]">
                  {school.name}
                </p>
                {school.address && (
                  <p className="text-[10px] text-slate-700 leading-tight mt-0.5">
                    {school.address}
                    {school.city ? `, ${school.city}` : ''}
                  </p>
                )}
                {school.phone && (
                  <p className="text-[10px] text-slate-600">Telp. {school.phone}</p>
                )}
              </>
            )}
          </header>

          {/* Judul Struk */}
          <div className="text-center py-2.5 border-b border-dashed border-slate-400">
            <h3 className="font-bold uppercase tracking-wide text-slate-950">
              SURAT IZIN SISWA ({letter.permitType.toUpperCase()})
            </h3>
            <p className="mt-0.5 text-[11px] font-semibold tabular-nums break-all">
              No: {letter.letterNumber || '—'}
            </p>
          </div>

          {/* Detail Baris Thermal */}
          <div className="py-2.5 space-y-1.5 border-b border-dashed border-slate-400">
            <div className="flex justify-between gap-2">
              <span className="text-slate-600 shrink-0">Nama</span>
              <span className="font-bold text-right">{letter.studentName || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600 shrink-0">NISN</span>
              <span className="tabular-nums text-right">{letter.studentNisn || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600 shrink-0">Kelas</span>
              <span className="text-right">{letter.studentClass || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600 shrink-0">Jenis</span>
              <span className="text-right">{getPermitLabel(letter.permitType)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600 shrink-0">Tanggal</span>
              <span className="text-right">{formatIndonesianDate(letter.date)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600 shrink-0">Waktu</span>
              <span className="tabular-nums text-right">
                {letter.startTime || '—'}–{letter.endTime || 'Selesai'}
              </span>
            </div>
            <div className="pt-1 border-t border-dotted border-slate-300">
              <span className="block text-[10px] text-slate-600 uppercase">Alasan Izin:</span>
              <p className="text-slate-900 mt-0.5">{letter.reason || '—'}</p>
            </div>
            <div className="flex justify-between gap-2 pt-1 border-t border-dotted border-slate-300">
              <span className="text-slate-600 shrink-0">Penjemput</span>
              <span className="text-right">
                {letter.escortName || '—'}
                {letter.escortRelation ? ` (${letter.escortRelation})` : ''}
              </span>
            </div>
          </div>

          {/* Verifikasi & Tanda Tangan Ringkas */}
          <div className="py-2.5 text-center space-y-2 border-b border-dashed border-slate-400">
            <div className="flex justify-between gap-2 text-[11px]">
              <span className="text-slate-600">Status</span>
              <span className="font-bold uppercase">{letter.status}</span>
            </div>
            <div className="flex justify-between gap-2 text-[11px]">
              <span className="text-slate-600">Petugas</span>
              <span>{letter.approvedBy || letter.createdBy || 'Guru Piket'}</span>
            </div>

            {validationCode ? (
              <div className="mt-2 border border-slate-900 px-2 py-1.5 text-center">
                <span className="block text-[10px] font-bold tracking-wider uppercase">
                  TERVERIFIKASI SIK
                </span>
                <span className="block text-[11px] font-bold tabular-nums mt-0.5">
                  {validationCode}
                </span>
              </div>
            ) : (
              <div className="pt-2">
                <p className="text-[10px] text-slate-600">Mengetahui Guru Piket / Kepsek</p>
                <div className="h-8" />
                <p className="font-semibold border-t border-slate-400 inline-block px-3 pt-0.5 text-[11px]">
                  {school.headmasterName || 'Petugas Piket'}
                </p>
              </div>
            )}
          </div>

          {/* Footer Struk */}
          <footer className="pt-2.5 text-center text-[10px] text-slate-600 space-y-0.5">
            <p>Tunjukkan struk ini kepada petugas gerbang.</p>
            <p>Harap melapor ke Guru Piket saat kembali.</p>
            <p className="pt-1 text-slate-400">================================</p>
          </footer>
        </article>
      </>
    );
  }

  return (
    <>
      <style media="print">{'@page { size: A4 portrait; margin: 14mm 16mm; }'}</style>
      <article
        className={`print-only-sheet bg-white text-slate-900 border border-slate-200 shadow-xs ${
          compact ? 'p-6 text-[13px]' : 'p-10 text-[14px]'
        }`}
        style={{ fontFamily: 'var(--font-serif-doc)' }}
      >
        {/* Kop Surat */}
        {showCustomKop ? (
          <div className="mb-4 border-b-2 border-slate-900 pb-3">
            <img
              src={school.kopSuratUrl}
              alt={`Kop Surat ${school.name}`}
              referrerPolicy="no-referrer"
              onError={() => setKopError(true)}
              className="w-full max-h-36 object-contain mx-auto"
            />
          </div>
        ) : (
          <header className="mb-5 border-b-[3px] border-double border-slate-900 pb-3.5">
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 shrink-0 flex items-center justify-center">
                {school.logoUrl && !logoError ? (
                  <img
                    src={resolveLogoUrl(school.logoUrl)}
                    alt={`Logo ${school.name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="h-20 w-20 object-contain"
                  />
                ) : (
                  <div className="h-16 w-16 border border-slate-300 bg-slate-50 flex items-center justify-center text-xs font-semibold text-slate-600">
                    LOGO
                  </div>
                )}
              </div>
              <div className="flex-1 text-center leading-snug">
                <p className="text-[11px] font-semibold tracking-wider text-slate-700 uppercase">
                  {school.institutionHeader || 'DINAS PENDIDIKAN'}
                </p>
                <h2 className="text-lg font-bold tracking-tight text-slate-950 mt-0.5 uppercase">
                  {school.name}
                </h2>
                <p className="text-xs text-slate-700 mt-0.5">
                  {school.address}
                  {school.city ? `, ${school.city}` : ''}
                  {school.npsn ? ` · NPSN: ${school.npsn}` : ''}
                </p>
                <p className="text-[11px] text-slate-600">
                  {[
                    school.phone ? `Telp. ${school.phone}` : '',
                    school.email ? `Email: ${school.email}` : '',
                    school.website || '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="w-12 shrink-0 hidden sm:block" aria-hidden="true" />
            </div>
          </header>
        )}

        {/* Judul & Nomor Surat */}
        <div className="text-center my-5">
          <h3 className="text-base font-bold underline underline-offset-4 tracking-wide uppercase">
            SURAT IZIN SISWA ({letter.permitType === 'SIK' ? 'SIK' : letter.permitType.toUpperCase()})
          </h3>
          <p className="mt-1 font-mono text-xs text-slate-800 tabular-nums">
            Nomor: {letter.letterNumber || '—'}
          </p>
        </div>

        {/* Isi Surat */}
        <div className="space-y-4 leading-relaxed text-slate-900">
          <p>
            Yang bertanda tangan di bawah ini, Petugas Piket / Pimpinan{' '}
            <span className="font-semibold">{school.name}</span>, menerangkan dan memberikan izin kepada siswa:
          </p>

          <table className="w-full text-left border-collapse my-2">
            <tbody>
              <tr>
                <td className="py-1 w-40 align-top text-slate-700">Nama Lengkap</td>
                <td className="py-1 w-4 align-top">:</td>
                <td className="py-1 font-semibold">{letter.studentName || '—'}</td>
              </tr>
              <tr>
                <td className="py-1 align-top text-slate-700">NISN</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1 font-mono text-[13px] tabular-nums">{letter.studentNisn || '—'}</td>
              </tr>
              <tr>
                <td className="py-1 align-top text-slate-700">Kelas / Rombel</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{letter.studentClass || '—'}</td>
              </tr>
              <tr>
                <td className="py-1 align-top text-slate-700">Jenis Izin</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{getPermitLabel(letter.permitType)}</td>
              </tr>
              <tr>
                <td className="py-1 align-top text-slate-700">Hari / Tanggal</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{formatIndonesianDate(letter.date)}</td>
              </tr>
              <tr>
                <td className="py-1 align-top text-slate-700">Waktu Izin</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1 font-mono text-[13px] tabular-nums">
                  {letter.startTime || '—'} WIB s.d. {letter.endTime || 'Selesai'}
                </td>
              </tr>
              <tr>
                <td className="py-1 align-top text-slate-700">Keterangan / Alasan</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">{letter.reason || '—'}</td>
              </tr>
              <tr>
                <td className="py-1 align-top text-slate-700">Penjemput / Pendamping</td>
                <td className="py-1 align-top">:</td>
                <td className="py-1">
                  {letter.escortName || '—'}
                  {letter.escortRelation ? ` (${letter.escortRelation})` : ''}
                </td>
              </tr>
            </tbody>
          </table>

          <p>
            Demikian surat izin ini diterbitkan untuk dipergunakan sebagaimana mestinya. Siswa wajib menjaga
            keselamatan dan melapor kembali kepada Guru Piket apabila kembali ke lingkungan sekolah sebelum jam
            pembelajaran berakhir.
          </p>
        </div>

        {/* Tanda Tangan */}
        <div className="mt-10 grid grid-cols-2 gap-8 text-center">
          <div>
            <p className="text-slate-700">Orang Tua / Penjemput,</p>
            <div className="h-16" />
            <p className="font-semibold underline underline-offset-2">
              {letter.escortName || '________________________'}
            </p>
            <p className="text-xs text-slate-600">{letter.escortRelation || 'Wali Murid'}</p>
          </div>
          <div>
            <p className="text-slate-700">
              {school.city || 'Jakarta'}, {formatIndonesianDate(letter.date)}
            </p>
            <p className="text-slate-700">
              {letter.status === 'Disetujui'
                ? `Disetujui oleh ${letter.approvedBy || 'Kepala Sekolah'}`
                : `Petugas / Kepala Sekolah`}
            </p>
            <div className="h-14 flex items-center justify-center">
              {validationCode && (
                <div className="border border-emerald-700/60 px-2.5 py-0.5 text-center">
                  <span className="block text-[11px] font-mono font-semibold text-emerald-800 tracking-wider uppercase">
                    TERVERIFIKASI SIK
                  </span>
                  <span className="block text-[10px] font-mono text-emerald-700 tabular-nums">
                    {validationCode}
                  </span>
                </div>
              )}
            </div>
            <p className="font-semibold underline underline-offset-2">
              {school.headmasterName || 'Kepala Sekolah'}
            </p>
            <p className="text-xs text-slate-600 font-mono tabular-nums">
              {school.headmasterNip ? `NIP. ${school.headmasterNip}` : ''}
            </p>
          </div>
        </div>
      </article>
    </>
  );
}
