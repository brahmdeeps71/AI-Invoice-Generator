import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Eye,
  Plus,
  Save,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import {
  calculateInvoiceTotals,
  formatINR,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../shared/money.ts';
import type {
  AiAssistResponse,
  AiTone,
  Client,
  InvoiceStatus,
  InvoiceWithDetails,
} from '../shared/types.ts';

interface EditableLineItem {
  key: string;
  description: string;
  quantityStr: string;
  unitPriceStr: string;
}

interface CreateInvoiceViewProps {
  clients: Client[];
  editingInvoice: InvoiceWithDetails | null;
  preselectedClientId: string | null;
  suggestedNumber: string;
  aiStatusLabel: string;
  aiConfigured: boolean;
  onClientsChanged: () => Promise<void>;
  onSaved: (invoice: InvoiceWithDetails, openPreview: boolean) => Promise<void>;
  onCancel: () => void;
}

function makeItemKey(): string {
  return `row_${Math.random().toString(36).slice(2, 10)}`;
}

function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const STATUS_DEFAULT_NOTES: Record<InvoiceStatus, string> = {
  Draft: 'Draft invoice — scope and deliverables remain open to review prior to finalizing.',
  Sent: 'Thank you for your business. Kindly remit payment within 7 days via UPI or bank transfer.',
  Paid: 'Payment received in full with thanks. Thank you for collaborating with us!',
};

const DEFAULT_NOTE_SET = new Set<string>(Object.values(STATUS_DEFAULT_NOTES));

function isUntouchedDefaultNote(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === '' || DEFAULT_NOTE_SET.has(trimmed);
}


export function CreateInvoiceView({
  clients,
  editingInvoice,
  preselectedClientId,
  suggestedNumber,
  aiStatusLabel,
  aiConfigured,
  onClientsChanged,
  onSaved,
  onCancel,
}: CreateInvoiceViewProps) {
  const [number, setNumber] = useState(editingInvoice?.number ?? suggestedNumber);
  const [clientId, setClientId] = useState(
    editingInvoice?.client_id ?? preselectedClientId ?? clients[0]?.id ?? '',
  );
  const [date, setDate] = useState(editingInvoice?.date ?? todayISO());
  const [status, setStatus] = useState<InvoiceStatus>(editingInvoice?.status ?? 'Draft');
  const [taxRateStr, setTaxRateStr] = useState(
    editingInvoice ? String(editingInvoice.tax_rate) : '0',
  );
  const [discountStr, setDiscountStr] = useState(
    editingInvoice ? paiseToRupeesInput(editingInvoice.discount_paise) : '0',
  );
  const [notes, setNotes] = useState(
    editingInvoice?.notes ?? STATUS_DEFAULT_NOTES['Draft'],
  );
  const [notesCustomized, setNotesCustomized] = useState<boolean>(() => {
    if (!editingInvoice) return false;
    return !isUntouchedDefaultNote(editingInvoice.notes);
  });
  const [items, setItems] = useState<EditableLineItem[]>(() => {
    if (editingInvoice && editingInvoice.line_items.length > 0) {
      return editingInvoice.line_items.map((li) => ({
        key: makeItemKey(),
        description: li.description,
        quantityStr: String(li.quantity),
        unitPriceStr: paiseToRupeesInput(li.unit_price_paise),
      }));
    }
    return [
      {
        key: makeItemKey(),
        description: '',
        quantityStr: '1',
        unitPriceStr: '',
      },
    ];
  });

  // Sync form when switching between editing/creating or suggested number arrives
  useEffect(() => {
    if (editingInvoice) {
      setNumber(editingInvoice.number);
      setClientId(editingInvoice.client_id);
      setDate(editingInvoice.date);
      setStatus(editingInvoice.status);
      setTaxRateStr(String(editingInvoice.tax_rate));
      setDiscountStr(paiseToRupeesInput(editingInvoice.discount_paise));
      setNotes(editingInvoice.notes);
      setNotesCustomized(!isUntouchedDefaultNote(editingInvoice.notes));
      setItems(
        editingInvoice.line_items.map((li) => ({
          key: makeItemKey(),
          description: li.description,
          quantityStr: String(li.quantity),
          unitPriceStr: paiseToRupeesInput(li.unit_price_paise),
        })),
      );
    } else {
      setNumber(suggestedNumber);
      if (preselectedClientId) {
        setClientId(preselectedClientId);
      } else if (!clientId && clients[0]?.id) {
        setClientId(clients[0].id);
      }
    }
    setError(null);
    setFieldErrors({});
  }, [editingInvoice, preselectedClientId, suggestedNumber]);

  // Quick-add client inline state
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcEmail, setQcEmail] = useState('');
  const [qcAddress, setQcAddress] = useState('');
  const [qcSaving, setQcSaving] = useState(false);
  const [qcError, setQcError] = useState<string | null>(null);

  // AI Assist state
  const [aiSummary, setAiSummary] = useState('');
  const [aiTone, setAiTone] = useState<AiTone>('polite');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiAssistResponse | null>(null);

  // Save state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const parsedItems = useMemo(() => {
    return items.map((row) => {
      const qtyNum = Number.parseInt(row.quantityStr, 10);
      const quantity = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0;
      const paise = rupeesToPaise(row.unitPriceStr) ?? 0;
      return {
        key: row.key,
        description: row.description,
        quantity,
        unit_price_paise: paise,
        line_total_paise: quantity * paise,
      };
    });
  }, [items]);

  const parsedDiscountPaise = useMemo(() => {
    if (!discountStr.trim()) return 0;
    return rupeesToPaise(discountStr) ?? 0;
  }, [discountStr]);

  const parsedTaxRate = useMemo(() => {
    const val = Number.parseFloat(taxRateStr);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  }, [taxRateStr]);

  const totals = useMemo(() => {
    return calculateInvoiceTotals(parsedItems, parsedTaxRate, parsedDiscountPaise);
  }, [parsedItems, parsedTaxRate, parsedDiscountPaise]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) ?? null,
    [clients, clientId],
  );

  function addLineItem() {
    setItems((prev) => [
      ...prev,
      { key: makeItemKey(), description: '', quantityStr: '1', unitPriceStr: '' },
    ]);
  }

  function removeLineItem(key: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.key !== key) : prev));
  }

  function updateItem(key: string, patch: Partial<EditableLineItem>) {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  async function handleQuickAddClient(e: React.FormEvent) {
    e.preventDefault();
    setQcSaving(true);
    setQcError(null);
    try {
      const res = await api.createClient({
        name: qcName,
        email: qcEmail,
        address: qcAddress,
      });
      await onClientsChanged();
      setClientId(res.client.id);
      setQcName('');
      setQcEmail('');
      setQcAddress('');
      setQuickAddOpen(false);
    } catch (err) {
      setQcError(err instanceof ApiError ? err.message : 'Unable to add client.');
    } finally {
      setQcSaving(false);
    }
  }

  async function handleAiAssist(requestedTone: AiTone = aiTone) {
    setAiLoading(true);
    setAiError(null);
    try {
      const suggestion = await api.aiAssist({
        summary: aiSummary,
        clientName: selectedClient?.name,
        tone: requestedTone,
      });
      setAiResult(suggestion);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI Assist request failed.');
    } finally {
      setAiLoading(false);
    }
  }

  function handleToneSelect(nextTone: AiTone) {
    setAiTone(nextTone);
    if (!aiResult) return;

    const matchedNote = aiResult.paymentNotesByTone?.[nextTone];
    if (matchedNote) {
      setAiResult({
        ...aiResult,
        tone: nextTone,
        paymentNote: matchedNote,
      });
    } else if (aiSummary.trim().length >= 5 && !aiLoading) {
      void handleAiAssist(nextTone);
    }
  }

  function handleStatusSelect(nextStatus: InvoiceStatus) {
    setStatus(nextStatus);
    if (!notesCustomized && isUntouchedDefaultNote(notes)) {
      setNotes(STATUS_DEFAULT_NOTES[nextStatus]);
    }
  }

  function handleNotesChange(value: string) {
    setNotes(value);
    if (value.trim() === '') {
      setNotesCustomized(false);
    } else {
      setNotesCustomized(!DEFAULT_NOTE_SET.has(value.trim()));
    }
  }

  function applyAiSuggestion(mode: 'replace' | 'append') {
    if (!aiResult) return;
    const mapped: EditableLineItem[] = aiResult.lineItems.map((li) => ({
      key: makeItemKey(),
      description: li.description,
      quantityStr: String(li.quantity),
      unitPriceStr: paiseToRupeesInput(li.unit_price_paise),
    }));

    if (mode === 'replace') {
      setItems(mapped);
    } else {
      setItems((prev) => {
        const nonEmpty = prev.filter(
          (row) => row.description.trim() !== '' || row.unitPriceStr.trim() !== '',
        );
        return [...nonEmpty, ...mapped];
      });
    }
    setNotes(aiResult.paymentNote);
    setNotesCustomized(true);
  }

  async function submitInvoice(openPreview: boolean) {
    setSaving(true);
    setError(null);
    setFieldErrors({});

    const discountPaise = discountStr.trim() === '' ? 0 : rupeesToPaise(discountStr);
    if (discountPaise === null) {
      setError('Discount must be a valid rupee amount (e.g. 500 or 250.50).');
      setFieldErrors({ discount_paise: 'Enter a valid non-negative rupee amount.' });
      setSaving(false);
      return;
    }

    const taxRate = taxRateStr.trim() === '' ? 0 : Number(taxRateStr);
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      setError('Tax rate must be between 0% and 100%.');
      setFieldErrors({ tax_rate: 'Tax rate must be between 0% and 100%.' });
      setSaving(false);
      return;
    }

    const lineItemsPayload = items.map((row) => ({
      description: row.description.trim(),
      quantity: Number.parseInt(row.quantityStr, 10) || 0,
      unit_price_paise: rupeesToPaise(row.unitPriceStr) ?? 0,
    }));

    const payload = {
      number: number.trim(),
      client_id: clientId,
      date,
      status,
      tax_rate: taxRate,
      discount_paise: discountPaise,
      notes: notes.trim(),
      line_items: lineItemsPayload,
    };

    try {
      const res = editingInvoice
        ? await api.updateInvoice(editingInvoice.id, payload)
        : await api.createInvoice(payload);
      await onSaved(res.invoice, openPreview);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to save invoice. Please check your inputs and try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            {editingInvoice ? `Edit Invoice · ${editingInvoice.number}` : 'Create Invoice'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Build itemized client invoices with exact integer paise totals and AI-assisted drafting.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-slate-100 border border-[#263241] rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitInvoice(false)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-100 bg-[#18202A] hover:bg-[#1f2936] border border-[#263241] rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Invoice'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitInvoice(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
            <span>Save &amp; Preview PDF</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 text-sm text-red-300 bg-red-950/50 border border-red-800/60 rounded-lg">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Invoice Editor */}
        <div className="lg:col-span-7 bg-[#18202A] border border-[#263241] rounded-xl p-6 space-y-6">
          {/* Client Selection + Quick Add */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="invoice-client" className="text-xs font-medium text-slate-300">
                Bill To (Client)
              </label>
              <button
                type="button"
                onClick={() => setQuickAddOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                {quickAddOpen ? (
                  <>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Close Quick Add</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Quick Add Client</span>
                  </>
                )}
              </button>
            </div>

            <select
              id="invoice-client"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
            >
              <option value="">Select a client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </select>
            {fieldErrors.client_id && (
              <p className="text-xs text-red-400">{fieldErrors.client_id}</p>
            )}

            {quickAddOpen && (
              <form
                onSubmit={handleQuickAddClient}
                className="bg-[#0F1419] border border-[#263241] rounded-lg p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-200">Quick Add Client</p>
                {qcError && <p className="text-xs text-red-400">{qcError}</p>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={qcName}
                    onChange={(e) => setQcName(e.target.value)}
                    placeholder="Client name"
                    required
                    className="px-3 py-2 text-sm bg-[#18202A] border border-[#263241] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                  />
                  <input
                    type="email"
                    value={qcEmail}
                    onChange={(e) => setQcEmail(e.target.value)}
                    placeholder="Billing email"
                    required
                    className="px-3 py-2 text-sm bg-[#18202A] border border-[#263241] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                  />
                  <input
                    type="text"
                    value={qcAddress}
                    onChange={(e) => setQcAddress(e.target.value)}
                    placeholder="Street, City, PIN"
                    required
                    className="sm:col-span-2 px-3 py-2 text-sm bg-[#18202A] border border-[#263241] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickAddOpen(false)}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={qcSaving}
                    className="px-3.5 py-1.5 text-xs font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-md disabled:opacity-60"
                  >
                    {qcSaving ? 'Adding...' : 'Add & Select'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#263241]">
            <div>
              <label htmlFor="invoice-number" className="block text-xs font-medium text-slate-300 mb-1.5">
                Invoice Number
              </label>
              <input
                id="invoice-number"
                type="text"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="INV-2026-005"
                className="w-full px-3.5 py-2 text-sm tabular-mono bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
              />
              {fieldErrors.number && <p className="mt-1 text-xs text-red-400">{fieldErrors.number}</p>}
            </div>

            <div>
              <label htmlFor="invoice-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                Invoice Date
              </label>
              <input
                id="invoice-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm tabular-mono bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
              />
              {fieldErrors.date && <p className="mt-1 text-xs text-red-400">{fieldErrors.date}</p>}
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-300 mb-1.5">Status</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#0F1419] border border-[#263241] rounded-lg">
                {(['Draft', 'Sent', 'Paid'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleStatusSelect(opt)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      status === opt
                        ? opt === 'Paid'
                          ? 'bg-[#10B981] text-[#0F1419] font-semibold'
                          : opt === 'Sent'
                            ? 'bg-[#F59E0B] text-[#0F1419] font-semibold'
                            : 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="invoice-tax" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Tax Rate (%)
                </label>
                <input
                  id="invoice-tax"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={taxRateStr}
                  onChange={(e) => setTaxRateStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-mono bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
                />
                {fieldErrors.tax_rate && (
                  <p className="mt-1 text-xs text-red-400">{fieldErrors.tax_rate}</p>
                )}
              </div>

              <div>
                <label htmlFor="invoice-discount" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Discount (₹)
                </label>
                <input
                  id="invoice-discount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountStr}
                  onChange={(e) => setDiscountStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-mono bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 focus:outline-none focus:border-[#10B981]"
                />
                {fieldErrors.discount_paise && (
                  <p className="mt-1 text-xs text-red-400">{fieldErrors.discount_paise}</p>
                )}
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3 pt-2 border-t border-[#263241]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-200">Line Items</h2>
              <button
                type="button"
                onClick={addLineItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 border border-[#263241] hover:border-emerald-500/40 rounded-md transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Item</span>
              </button>
            </div>

            {fieldErrors.line_items && (
              <p className="text-xs text-red-400">{fieldErrors.line_items}</p>
            )}

            <div className="space-y-3">
              <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-1 text-xs font-medium text-slate-400">
                <div className="col-span-6">Description</div>
                <div className="col-span-2 text-right">Qty</div>
                <div className="col-span-2 text-right">Unit (₹)</div>
                <div className="col-span-2 text-right">Amount</div>
              </div>

              {items.map((row, idx) => {
                const computed = parsedItems[idx];
                const descErr = fieldErrors[`line_items.${idx}.description`];
                const qtyErr = fieldErrors[`line_items.${idx}.quantity`];
                const priceErr = fieldErrors[`line_items.${idx}.unit_price_paise`];

                return (
                  <div
                    key={row.key}
                    className="bg-[#0F1419] border border-[#263241] rounded-lg p-3 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                      <div className="sm:col-span-6">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) => updateItem(row.key, { description: e.target.value })}
                          placeholder="Deliverable or service description"
                          aria-label={`Item ${idx + 1} description`}
                          className="w-full px-3 py-2 text-sm bg-[#18202A] border border-[#263241] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                        />
                      </div>

                      <div className="grid grid-cols-3 sm:contents gap-2">
                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={row.quantityStr}
                            onChange={(e) => updateItem(row.key, { quantityStr: e.target.value })}
                            aria-label={`Item ${idx + 1} quantity`}
                            className="w-full px-2.5 py-2 text-sm text-right tabular-mono bg-[#18202A] border border-[#263241] rounded-md text-slate-100 focus:outline-none focus:border-[#10B981]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={row.unitPriceStr}
                            onChange={(e) => updateItem(row.key, { unitPriceStr: e.target.value })}
                            placeholder="500"
                            aria-label={`Item ${idx + 1} unit price in rupees`}
                            className="w-full px-2.5 py-2 text-sm text-right tabular-mono bg-[#18202A] border border-[#263241] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
                          />
                        </div>

                        <div className="sm:col-span-2 flex items-center justify-end gap-2">
                          <span className="text-sm tabular-mono text-slate-200 truncate">
                            {formatINR(computed?.line_total_paise ?? 0)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeLineItem(row.key)}
                            disabled={items.length === 1}
                            className="p-1 text-slate-500 hover:text-red-400 disabled:opacity-30 transition-colors"
                            aria-label={`Remove item ${idx + 1}`}
                            title="Remove line item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {(descErr || qtyErr || priceErr) && (
                      <p className="text-xs text-red-400">{descErr || qtyErr || priceErr}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment Notes */}
          <div className="space-y-2 pt-2 border-t border-[#263241]">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="invoice-notes" className="block text-xs font-medium text-slate-300">
                Payment Note / Terms
              </label>
              {notes.trim() !== STATUS_DEFAULT_NOTES[status] && (
                <button
                  type="button"
                  onClick={() => {
                    setNotes(STATUS_DEFAULT_NOTES[status]);
                    setNotesCustomized(false);
                  }}
                  className="text-xs text-slate-400 hover:text-[#10B981] transition-colors whitespace-nowrap"
                >
                  Use {status.toLowerCase()} note template
                </button>
              )}
            </div>
            <textarea
              id="invoice-notes"
              rows={3}
              value={notes}
              onChange={(e) => handleNotesChange(e.target.value)}
              placeholder="Polite payment note, due window, or UPI instructions..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
            />
          </div>
        </div>

        {/* Right Column: AI Assist & Live Totals */}
        <div className="lg:col-span-5 space-y-6">
          {/* AI Assist Panel */}
          <div className="bg-[#18202A] border border-[#263241] rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-100">AI Invoice Assist</h2>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Turn a quick job summary into structured line items and a polite payment note.
                </p>
              </div>
            </div>

            <div className="text-xs text-amber-300/90 bg-[#0F1419] border border-[#263241] rounded-lg px-3 py-2">
              Engine: <span className="font-medium">{aiResult?.modeLabel ?? aiStatusLabel}</span>
              {!aiConfigured && !aiResult && (
                <span className="text-slate-400"> — runs deterministic demo fallback when no server key is set.</span>
              )}
            </div>

            <div>
              <label htmlFor="ai-summary" className="block text-xs font-medium text-slate-300 mb-1.5">
                Plain-Text Job Summary
              </label>
              <textarea
                id="ai-summary"
                rows={3}
                value={aiSummary}
                onChange={(e) => setAiSummary(e.target.value)}
                placeholder="e.g. Built a 3-page responsive portfolio site in React and designed 2 launch posters for a campus event."
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#0F1419] border border-[#263241] rounded-lg">
                {(['polite', 'concise', 'warm'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleToneSelect(t)}
                    className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors ${
                      aiTone === t
                        ? 'bg-amber-500/20 text-[#F59E0B]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={aiLoading || aiSummary.trim().length < 5}
                onClick={() => void handleAiAssist(aiTone)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F1419] bg-[#F59E0B] hover:bg-amber-400 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>{aiLoading ? 'Generating...' : 'Generate Items & Note'}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {aiError && (
              <div className="px-3.5 py-2.5 text-xs text-red-300 bg-red-950/50 border border-red-800/60 rounded-lg">
                {aiError}
              </div>
            )}

            {aiResult && (
              <div className="bg-[#0F1419] border border-[#263241] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Suggested Line Items ({aiResult.lineItems.length})</span>
                  <span className="text-amber-300 font-medium">
                    {aiResult.mode === 'live-gemini' ? 'Live Gemini' : 'Demo Fallback'}
                  </span>
                </div>

                <ul className="divide-y divide-[#263241] text-xs">
                  {aiResult.lineItems.map((li, i) => (
                    <li key={i} className="py-2 flex items-center justify-between gap-3">
                      <span className="text-slate-200">
                        {li.description} <span className="text-slate-500 tabular-mono">× {li.quantity}</span>
                      </span>
                      <span className="tabular-mono text-slate-100 shrink-0">
                        {formatINR(li.unit_price_paise)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="pt-2 border-t border-[#263241] text-xs text-slate-300">
                  <span className="text-slate-400 block mb-1">
                    Suggested Payment Note ({aiResult.tone.charAt(0).toUpperCase() + aiResult.tone.slice(1)}):
                  </span>
                  <p className="leading-relaxed">{aiResult.paymentNote}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => applyAiSuggestion('replace')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-md transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Replace Items &amp; Note</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyAiSuggestion('append')}
                    className="px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white border border-[#263241] rounded-md transition-colors"
                  >
                    Append Items
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Transparent Breakdown Card */}
          <div className="bg-[#18202A] border border-[#263241] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#263241] pb-3">
              <h2 className="text-base font-semibold text-slate-100">Transparent Breakdown</h2>
              <span className="text-xs text-slate-400 tabular-mono">Integer Paise Math</span>
            </div>

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">
                  Subtotal <span className="text-xs tabular-mono text-slate-500">({totals.subtotal_paise} paise)</span>
                </dt>
                <dd className="tabular-mono text-slate-100">{formatINR(totals.subtotal_paise)}</dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Discount</dt>
                <dd className="tabular-mono text-amber-400">- {formatINR(totals.discount_paise)}</dd>
              </div>

              <div className="flex items-center justify-between border-t border-[#263241] pt-2.5">
                <dt className="text-slate-400">Taxable Base</dt>
                <dd className="tabular-mono text-slate-200">{formatINR(totals.taxable_paise)}</dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Tax ({parsedTaxRate}%)</dt>
                <dd className="tabular-mono text-slate-200">{formatINR(totals.tax_paise)}</dd>
              </div>

              <div className="flex items-center justify-between border-t border-[#263241] pt-3">
                <dt className="text-base font-semibold text-slate-100">Grand Total</dt>
                <dd className="text-xl font-semibold tabular-mono text-[#10B981]">
                  {formatINR(totals.grand_total_paise)}
                </dd>
              </div>
            </dl>

            <p className="text-xs text-slate-400 leading-relaxed pt-2 border-t border-[#263241]">
              For invoicing and printable PDF generation only. Rates and totals are user-configured and do not constitute tax, accounting, or legal compliance advice.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
