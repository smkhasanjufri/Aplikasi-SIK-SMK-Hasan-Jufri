import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { PermitStatus } from '../types';

export function StatusLabel({ status }: { status: PermitStatus }) {
  if (status === 'Disetujui') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
        Disetujui
      </span>
    );
  }
  if (status === 'Ditolak') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
        Ditolak
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
      Menunggu
    </span>
  );
}
