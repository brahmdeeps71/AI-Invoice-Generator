import { useMemo, useState } from 'react';
import { Eye, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { formatINR } from '../shared/money.ts';
import type { InvoiceStatus, InvoiceWithDetails } from '../shared/types.ts';
import { StatusLabel } from './StatusBadge.tsx';

interface InvoiceHistoryViewProps {
  invoices: InvoiceWithDetails[];
  loading: boolean;
  onCreateNew: () => void;
  onPreview: (invoice: InvoiceWithDetails) => void;
  onEdit: (invoice: InvoiceWithDetails) => void;
  onStatusChange: (invoiceId: string, status: InvoiceStatus) => Promise<void>;
  onDelete: (invoiceId: string) => Promise<void>;
}

export function InvoiceHistoryView({
  invoices,
  loading,
  onCreateNew,
  onPreview,
  onEdit,
  onStatusChange,
  onDelete,
}: InvoiceHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | InvoiceStatus>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const metrics = useMemo(() => {
    let totalPaise = 0;
    let paidPaise = 0;
    let sentPaise = 0;
    let draftCount = 0;

    for (const inv of invoices) {
      totalPaise += inv.totals.grand_total_paise;
      if (inv.status === 'Paid') paidPaise += inv.totals.grand_total_paise;
      if (inv.status === 'Sent') sentPaise += inv.totals.grand_total_paise;
      if (inv.status === 'Draft') draftCount += 1;
    }

    return {
      totalPaise,
      paidPaise,
      sentPaise,
      draftCount,
      totalCount: invoices.length,
    };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'All' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.number.toLowerCase().includes(q) ||
        inv.client.name.toLowerCase().includes(q) ||
        inv.client.email.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter]);

  function nextStatus(current: InvoiceStatus): InvoiceStatus {
    if (current === 'Draft') return 'Sent';
    if (current === 'Sent') return 'Paid';
    return 'Draft';
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">Invoice History</h1>
          <p className="mt-1 text-sm text-slate-400">
            Track issued invoices, update payment statuses, and export printable PDFs.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Invoice</span>
        </button>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#18202A] border border-[#263241] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Total Ledger Volume</p>
          <p className="text-xl font-semibold tabular-mono text-slate-100">
            {formatINR(metrics.totalPaise)}
          </p>
          <p className="text-xs text-slate-500 tabular-mono">
            {metrics.totalCount} saved invoice{metrics.totalCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-[#18202A] border border-[#263241] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Paid &amp; Collected</p>
          <p className="text-xl font-semibold tabular-mono text-[#10B981]">
            {formatINR(metrics.paidPaise)}
          </p>
          <p className="text-xs text-slate-500">Settled invoices</p>
        </div>

        <div className="bg-[#18202A] border border-[#263241] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Awaiting Payment</p>
          <p className="text-xl font-semibold tabular-mono text-[#F59E0B]">
            {formatINR(metrics.sentPaise)}
          </p>
          <p className="text-xs text-slate-500">Marked as Sent</p>
        </div>

        <div className="bg-[#18202A] border border-[#263241] rounded-xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Active Drafts</p>
          <p className="text-xl font-semibold tabular-mono text-slate-100">{metrics.draftCount}</p>
          <p className="text-xs text-slate-500">Ready to finalize</p>
        </div>
      </div>

      {/* Filter Bar & Table */}
      <div className="bg-[#18202A] border border-[#263241] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#263241] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative w-full md:max-w-sm">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by invoice # or client..."
              aria-label="Search invoices"
              className="w-full pl-10 pr-4 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0F1419] border border-[#263241] rounded-lg self-start md:self-auto">
            {(['All', 'Paid', 'Sent', 'Draft'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === tab
                    ? 'bg-[#18202A] text-slate-100 border border-[#263241]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 bg-[#0F1419]/70 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <FileText className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-200">
              {invoices.length === 0 ? 'No invoices saved yet' : 'No invoices match these filters'}
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {invoices.length === 0
                ? 'Create your first invoice with itemized line entries and printable PDF formatting.'
                : 'Try clearing your search query or switching to All statuses.'}
            </p>
            {invoices.length === 0 && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create First Invoice</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#263241] text-xs font-medium text-slate-400">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263241] text-sm">
                {filteredInvoices.map((inv) => {
                  const confirming = confirmDeleteId === inv.id;

                  return (
                    <tr key={inv.id} className="hover:bg-[#0F1419]/50 transition-colors">
                      <td className="py-3.5 px-4 tabular-mono font-medium text-slate-100 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onPreview(inv)}
                          className="hover:text-[#10B981] transition-colors"
                        >
                          {inv.number}
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-200">{inv.client.name}</div>
                        <div className="text-xs text-slate-400">{inv.client.email}</div>
                      </td>
                      <td className="py-3.5 px-4 tabular-mono text-slate-300 whitespace-nowrap">
                        {inv.date}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onStatusChange(inv.id, nextStatus(inv.status))}
                          title={`Click to cycle status (next: ${nextStatus(inv.status)})`}
                          className="px-2 py-1 rounded-md hover:bg-[#0F1419] border border-transparent hover:border-[#263241] transition-colors"
                        >
                          <StatusLabel status={inv.status} />
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-mono font-semibold text-slate-100 whitespace-nowrap">
                        {formatINR(inv.totals.grand_total_paise)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPreview(inv)}
                            className="p-1.5 text-slate-400 hover:text-[#10B981] rounded-md transition-colors"
                            aria-label={`Preview ${inv.number}`}
                            title="Preview & Print PDF"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(inv)}
                            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-md transition-colors"
                            aria-label={`Edit ${inv.number}`}
                            title="Edit invoice"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {confirming ? (
                            <div className="inline-flex items-center gap-1.5 ml-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDelete(inv.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-xs font-medium text-red-200 bg-red-900/70 hover:bg-red-800 rounded transition-colors whitespace-nowrap"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(inv.id)}
                              className="p-1.5 text-slate-400 hover:text-red-400 rounded-md transition-colors"
                              aria-label={`Delete ${inv.number}`}
                              title="Delete invoice"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
