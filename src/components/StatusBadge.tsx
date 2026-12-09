import { CheckCircle2, Clock, FileEdit } from 'lucide-react';
import type { InvoiceStatus } from '../shared/types.ts';

interface StatusLabelProps {
  status: InvoiceStatus;
  variant?: 'dark' | 'paper';
}

export function StatusLabel({ status, variant = 'dark' }: StatusLabelProps) {
  if (variant === 'paper') {
    const paperColor =
      status === 'Paid'
        ? 'text-emerald-700 border-emerald-300 bg-emerald-50'
        : status === 'Sent'
          ? 'text-amber-700 border-amber-300 bg-amber-50'
          : 'text-slate-700 border-slate-300 bg-slate-100';

    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold rounded border whitespace-nowrap ${paperColor}`}
      >
        {status === 'Paid' && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
        {status === 'Sent' && <Clock className="w-3.5 h-3.5" aria-hidden="true" />}
        {status === 'Draft' && <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />}
        <span>{status}</span>
      </span>
    );
  }

  const darkStyle =
    status === 'Paid'
      ? 'text-emerald-400'
      : status === 'Sent'
        ? 'text-amber-400'
        : 'text-slate-400';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${darkStyle}`}>
      {status === 'Paid' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      {status === 'Sent' && <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      {status === 'Draft' && <FileEdit className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span>{status}</span>
    </span>
  );
}
