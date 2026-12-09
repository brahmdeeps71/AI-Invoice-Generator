import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, ExternalLink, FileText, Pencil, Printer, X } from 'lucide-react';
import { formatINR } from '../shared/money.ts';
import type { InvoiceStatus, InvoiceWithDetails, OwnerProfile } from '../shared/types.ts';
import { StatusLabel } from './StatusBadge.tsx';

interface InvoicePreviewViewProps {
  invoice: InvoiceWithDetails | null;
  invoices: InvoiceWithDetails[];
  owner: OwnerProfile | null;
  onSelectInvoice: (invoiceId: string) => void;
  onEditInvoice: (invoice: InvoiceWithDetails) => void;
  onBackToHistory: () => void;
  onStatusChange: (invoiceId: string, status: InvoiceStatus) => Promise<void>;
}

export function InvoicePreviewView({
  invoice,
  invoices,
  owner,
  onSelectInvoice,
  onEditInvoice,
  onBackToHistory,
  onStatusChange,
}: InvoicePreviewViewProps) {
  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);

  useEffect(() => {
    setPrintBlockedNotice(false);
  }, [invoice?.id]);

  const standalonePreviewUrl = useMemo(() => {
    if (!invoice || typeof window === 'undefined') return '#';
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'preview');
    url.searchParams.set('invoiceId', invoice.id);
    url.searchParams.set('ownerId', invoice.owner_id);
    return url.toString();
  }, [invoice?.id, invoice?.owner_id]);

  function handlePrintClick() {
    setPrintBlockedNotice(false);
    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    try {
      window.print();
    } catch {
      window.removeEventListener('beforeprint', onBeforePrint);
      setPrintBlockedNotice(true);
      return;
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      let inIframe = false;
      try {
        inIframe = window.self !== window.top;
      } catch {
        inIframe = true;
      }
      if (!beforePrintFired && inIframe) {
        setPrintBlockedNotice(true);
      }
    }, 250);
  }

  if (!invoice) {
    return (
      <section className="bg-[#18202A] border border-[#263241] rounded-xl p-12 text-center space-y-4">
        <FileText className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
        <h1 className="text-lg font-semibold text-slate-100">No Invoice Selected</h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Select an invoice from your history or create a new invoice to preview and save it as a PDF.
        </p>
        <button
          type="button"
          onClick={onBackToHistory}
          className="px-4 py-2 text-sm font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-lg transition-colors"
        >
          Go to Invoice History
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {/* Screen Toolbar (hidden in print) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#18202A] border border-[#263241] rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onEditInvoice(invoice)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-200 hover:text-white border border-[#263241] rounded-lg transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Edit</span>
          </button>

          <button
            type="button"
            onClick={() => onEditInvoice(invoice)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-300 hover:text-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Modify Details</span>
          </button>

          {invoices.length > 1 && (
            <select
              value={invoice.id}
              onChange={(e) => onSelectInvoice(e.target.value)}
              aria-label="Switch previewed invoice"
              className="px-3 py-2 text-sm tabular-mono bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
            >
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.number} · {inv.client.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0F1419] border border-[#263241] rounded-lg">
            {(['Draft', 'Sent', 'Paid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onStatusChange(invoice.id, st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  invoice.status === st
                    ? st === 'Paid'
                      ? 'bg-[#10B981] text-[#0F1419] font-semibold'
                      : st === 'Sent'
                        ? 'bg-[#F59E0B] text-[#0F1419] font-semibold'
                        : 'bg-slate-700 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePrintClick}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print / Save as PDF</span>
          </button>
        </div>
      </div>

      {printBlockedNotice && (
        <div
          role="status"
          className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#18202A] border border-[#F59E0B]/50 rounded-xl p-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-100">
                Print dialog was blocked by the embedded preview frame
              </p>
              <p className="text-xs text-slate-400">
                Open this invoice in a full browser tab to print or save it cleanly as a PDF.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={standalonePreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open in New Tab to Print</span>
            </a>
            <button
              type="button"
              onClick={() => setPrintBlockedNotice(false)}
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded-md"
              aria-label="Dismiss print notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Crisp White Paper Sheet */}
      <article className="print-only-sheet max-w-4xl mx-auto bg-white text-[#111827] rounded-xl border border-slate-200 shadow-2xl p-8 sm:p-12 space-y-8">
        {/* Header Row */}
        <header className="flex flex-col sm:flex-row justify-between gap-6 border-b border-slate-200 pb-8">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight text-[#111827]">
              {owner?.studio_name || owner?.name || 'Freelance Studio'}
            </h1>
            {owner?.name && owner.studio_name !== owner.name && (
              <p className="text-sm font-medium text-slate-700">{owner.name}</p>
            )}
            <p className="text-sm text-slate-600 max-w-sm">{owner?.address}</p>
            <p className="text-sm text-slate-600">
              {[owner?.email, owner?.phone].filter(Boolean).join(' · ')}
            </p>
          </div>

          <div className="sm:text-right space-y-2">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Invoice</p>
            <p className="text-2xl font-bold tabular-mono text-[#111827]">{invoice.number}</p>
            <div className="flex sm:justify-end items-center gap-3 text-sm text-slate-600">
              <span className="tabular-mono">Issued {invoice.date}</span>
              <StatusLabel status={invoice.status} variant="paper" />
            </div>
          </div>
        </header>

        {/* Billed To & Payment Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Billed To</p>
            <p className="text-base font-semibold text-[#111827]">{invoice.client.name}</p>
            <p className="text-sm text-slate-600">{invoice.client.email}</p>
            <p className="text-sm text-slate-600">{invoice.client.address}</p>
          </div>

          <div className="sm:text-right space-y-1.5">
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">Amount Due</p>
            <p className="text-2xl font-bold tabular-mono text-[#111827]">
              {formatINR(invoice.totals.grand_total_paise)}
            </p>
            {owner?.upi_id && (
              <p className="text-xs text-slate-600 tabular-mono">UPI ID: {owner.upi_id}</p>
            )}
          </div>
        </div>

        {/* Itemized Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-300 text-xs font-semibold text-slate-600">
                <th className="py-3 pr-4">Description</th>
                <th className="py-3 px-4 text-right">Qty</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 pl-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {invoice.line_items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3.5 pr-4 font-medium text-[#111827]">{item.description}</td>
                  <td className="py-3.5 px-4 text-right tabular-mono text-slate-700">{item.quantity}</td>
                  <td className="py-3.5 px-4 text-right tabular-mono text-slate-700">
                    {formatINR(item.unit_price_paise)}
                  </td>
                  <td className="py-3.5 pl-4 text-right tabular-mono font-medium text-[#111827]">
                    {formatINR(item.quantity * item.unit_price_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Notes */}
        <div className="print-break-avoid grid grid-cols-1 sm:grid-cols-12 gap-8 pt-4 border-t border-slate-200">
          <div className="sm:col-span-7 space-y-2">
            {invoice.notes && (
              <>
                <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Payment Note
                </p>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {invoice.notes}
                </p>
              </>
            )}
          </div>

          <div className="sm:col-span-5">
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <dt>Subtotal</dt>
                <dd className="tabular-mono text-[#111827]">
                  {formatINR(invoice.totals.subtotal_paise)}
                </dd>
              </div>
              {invoice.totals.discount_paise > 0 && (
                <div className="flex items-center justify-between text-slate-600">
                  <dt>Discount</dt>
                  <dd className="tabular-mono text-[#111827]">
                    - {formatINR(invoice.totals.discount_paise)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600">
                <dt>Tax ({invoice.tax_rate}%)</dt>
                <dd className="tabular-mono text-[#111827]">
                  {formatINR(invoice.totals.tax_paise)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-300 pt-3 text-base font-bold text-[#111827]">
                <dt>Grand Total</dt>
                <dd className="tabular-mono text-lg">
                  {formatINR(invoice.totals.grand_total_paise)}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <footer className="pt-6 border-t border-slate-200 text-xs text-slate-500 leading-relaxed">
          Generated with AI Invoice Generator for freelance billing and PDF record-keeping only. Amounts and tax percentages are configured by the sender and do not constitute tax, accounting, or legal compliance advice.
        </footer>
      </article>
    </section>
  );
}
