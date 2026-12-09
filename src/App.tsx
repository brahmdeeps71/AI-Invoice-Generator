import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import { api, setActiveOwnerId } from './lib/api.ts';
import type { Client, InvoiceStatus, InvoiceWithDetails, OwnerProfile } from './shared/types.ts';
import { ClientsView } from './components/ClientsView.tsx';
import { CreateInvoiceView } from './components/CreateInvoiceView.tsx';
import { InvoiceHistoryView } from './components/InvoiceHistoryView.tsx';
import { InvoicePreviewView } from './components/InvoicePreviewView.tsx';
import { StudioProfileModal } from './components/StudioProfileModal.tsx';

type AppView = 'history' | 'create' | 'preview' | 'clients';

function readInitialUrlParams(): {
  view: AppView;
  invoiceId: string | null;
  ownerId: string | null;
} {
  if (typeof window === 'undefined') {
    return { view: 'history', invoiceId: null, ownerId: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view');
  const view: AppView =
    rawView === 'preview' || rawView === 'create' || rawView === 'clients' || rawView === 'history'
      ? rawView
      : 'history';
  const invoiceId = params.get('invoiceId')?.trim() || null;
  const ownerId = params.get('ownerId')?.trim() || null;
  if (ownerId) {
    setActiveOwnerId(ownerId);
  }
  return { view, invoiceId, ownerId };
}

export default function App() {
  const initialParams = useMemo(() => readInitialUrlParams(), []);
  const [view, setView] = useState<AppView>(initialParams.view);
  const [owners, setOwners] = useState<OwnerProfile[]>([]);
  const [currentOwner, setCurrentOwner] = useState<OwnerProfile | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [invoices, setInvoices] = useState<InvoiceWithDetails[]>([]);
  const [suggestedNumber, setSuggestedNumber] = useState('INV-2026-001');
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiStatusLabel, setAiStatusLabel] = useState('Checking AI engine...');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editingInvoice, setEditingInvoice] = useState<InvoiceWithDetails | null>(null);
  const [preselectedClientId, setPreselectedClientId] = useState<string | null>(null);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(initialParams.invoiceId);
  const [studioModalOpen, setStudioModalOpen] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [healthRes, ownersRes, clientsRes, invoicesRes, nextNumRes] = await Promise.all([
        api.health(),
        api.getOwners(),
        api.listClients(),
        api.listInvoices(),
        api.getNextInvoiceNumber(),
      ]);

      setAiConfigured(healthRes.aiConfigured);
      setAiStatusLabel(healthRes.aiModeLabel);
      setOwners(ownersRes.owners);
      setCurrentOwner(ownersRes.currentOwner);
      setClients(clientsRes.clients);
      setInvoices(invoicesRes.invoices);
      setSuggestedNumber(nextNumRes.nextNumber);

      setPreviewInvoiceId((prev) => {
        if (prev && invoicesRes.invoices.some((i) => i.id === prev)) return prev;
        return invoicesRes.invoices[0]?.id ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const refreshClients = useCallback(async () => {
    const res = await api.listClients();
    setClients(res.clients);
  }, []);

  const refreshInvoices = useCallback(async () => {
    const [invRes, nextRes] = await Promise.all([
      api.listInvoices(),
      api.getNextInvoiceNumber(),
    ]);
    setInvoices(invRes.invoices);
    setSuggestedNumber(nextRes.nextNumber);
  }, []);

  const previewInvoice = useMemo(() => {
    if (invoices.length === 0) return null;
    if (previewInvoiceId) {
      const found = invoices.find((inv) => inv.id === previewInvoiceId);
      if (found) return found;
    }
    return invoices[0];
  }, [invoices, previewInvoiceId]);

  function startNewInvoice(clientId: string | null = null) {
    setEditingInvoice(null);
    setPreselectedClientId(clientId);
    setView('create');
  }

  function startEditInvoice(invoice: InvoiceWithDetails) {
    setEditingInvoice(invoice);
    setPreselectedClientId(null);
    setView('create');
  }

  function openPreview(invoice: InvoiceWithDetails) {
    setPreviewInvoiceId(invoice.id);
    setView('preview');
  }

  async function handleInvoiceSaved(saved: InvoiceWithDetails, shouldOpenPreview: boolean) {
    await refreshInvoices();
    setEditingInvoice(null);
    setPreselectedClientId(null);
    setPreviewInvoiceId(saved.id);
    setView(shouldOpenPreview ? 'preview' : 'history');
  }

  async function handleStatusChange(invoiceId: string, status: InvoiceStatus) {
    await api.updateInvoiceStatus(invoiceId, status);
    await refreshInvoices();
  }

  async function handleDeleteInvoice(invoiceId: string) {
    await api.deleteInvoice(invoiceId);
    await refreshInvoices();
    if (previewInvoiceId === invoiceId) {
      setPreviewInvoiceId(null);
    }
  }

  async function handleSwitchOwner(ownerId: string) {
    setActiveOwnerId(ownerId);
    setEditingInvoice(null);
    setPreselectedClientId(null);
    setPreviewInvoiceId(null);
    await loadWorkspaceData();
  }

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'history', label: 'Invoice History' },
    { id: 'create', label: 'Create Invoice' },
    { id: 'preview', label: 'Invoice Preview' },
    { id: 'clients', label: 'Clients' },
  ];

  return (
    <div className="print-app-shell min-h-screen bg-[#0F1419] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 bg-[#0F1419]/95 backdrop-blur border-b border-[#263241]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setView('history')}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
          >
            AI Invoice Generator
          </button>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'create' && !editingInvoice) {
                      startNewInvoice(null);
                    } else {
                      setView(item.id);
                    }
                  }}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#10B981] border-[#10B981]'
                      : 'text-slate-400 border-transparent hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => startNewInvoice(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0F1419] bg-[#10B981] hover:bg-emerald-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Invoice</span>
            </button>
          </div>
        </div>

        {/* Mobile Compact Nav Tabs */}
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-[#263241] px-4 flex items-center gap-4 overflow-x-auto"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'create' && !editingInvoice) {
                    startNewInvoice(null);
                  } else {
                    setView(item.id);
                  }
                }}
                className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[#10B981] border-[#10B981]'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Workspace Context Sub-bar */}
      <div className="no-print border-b border-[#263241] bg-[#18202A]/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="workspace-owner" className="text-slate-400 whitespace-nowrap">
              Workspace:
            </label>
            <select
              id="workspace-owner"
              value={currentOwner?.id ?? 'owner_aarav'}
              onChange={(e) => void handleSwitchOwner(e.target.value)}
              className="bg-[#0F1419] border border-[#263241] rounded-md px-2.5 py-1 text-xs font-medium text-slate-200 focus:outline-none focus:border-[#10B981]"
            >
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.studio_name} ({o.id})
                </option>
              ))}
            </select>

            {currentOwner && (
              <button
                type="button"
                onClick={() => setStudioModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-[#10B981] transition-colors whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Studio Header</span>
              </button>
            )}
          </div>

          <p className="text-slate-400">
            Invoicing &amp; PDF tool only · Not tax or legal compliance advice
          </p>
        </div>
      </div>

      {/* Main Content */}
      <main className="print-main flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {loadError && (
          <div className="no-print mb-6 flex items-center justify-between gap-4 px-4 py-3 text-sm text-red-300 bg-red-950/50 border border-red-800/60 rounded-lg">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              className="px-3 py-1 text-xs font-medium bg-red-900/70 hover:bg-red-800 text-red-100 rounded whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        )}

        {view === 'history' && (
          <InvoiceHistoryView
            invoices={invoices}
            loading={loading}
            onCreateNew={() => startNewInvoice(null)}
            onPreview={openPreview}
            onEdit={startEditInvoice}
            onStatusChange={handleStatusChange}
            onDelete={handleDeleteInvoice}
          />
        )}

        {view === 'create' && (
          <CreateInvoiceView
            clients={clients}
            editingInvoice={editingInvoice}
            preselectedClientId={preselectedClientId}
            suggestedNumber={suggestedNumber}
            aiStatusLabel={aiStatusLabel}
            aiConfigured={aiConfigured}
            onClientsChanged={refreshClients}
            onSaved={handleInvoiceSaved}
            onCancel={() => {
              setEditingInvoice(null);
              setPreselectedClientId(null);
              setView('history');
            }}
          />
        )}

        {view === 'preview' && (
          <InvoicePreviewView
            invoice={previewInvoice}
            invoices={invoices}
            owner={currentOwner}
            onSelectInvoice={(id) => setPreviewInvoiceId(id)}
            onEditInvoice={startEditInvoice}
            onBackToHistory={() => setView('history')}
            onStatusChange={handleStatusChange}
          />
        )}

        {view === 'clients' && (
          <ClientsView
            clients={clients}
            invoices={invoices}
            loading={loading}
            onClientsChanged={async () => {
              await refreshClients();
              await refreshInvoices();
            }}
            onCreateInvoiceForClient={(clientId) => startNewInvoice(clientId)}
          />
        )}
      </main>

      {studioModalOpen && currentOwner && (
        <StudioProfileModal
          owner={currentOwner}
          onClose={() => setStudioModalOpen(false)}
          onSaved={(updated) => {
            setCurrentOwner(updated);
            setOwners((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
          }}
        />
      )}
    </div>
  );
}
