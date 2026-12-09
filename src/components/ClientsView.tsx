import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import type { Client, InvoiceWithDetails } from '../shared/types.ts';

interface ClientsViewProps {
  clients: Client[];
  invoices: InvoiceWithDetails[];
  loading: boolean;
  onClientsChanged: () => Promise<void>;
  onCreateInvoiceForClient: (clientId: string) => void;
}

export function ClientsView({
  clients,
  invoices,
  loading,
  onClientsChanged,
  onCreateInvoiceForClient,
}: ClientsViewProps) {
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const invoiceCountByClient = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of invoices) {
      map.set(inv.client_id, (map.get(inv.client_id) ?? 0) + 1);
    }
    return map;
  }, [invoices]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  }, [clients, search]);

  function openNewForm() {
    setEditingClient(null);
    setName('');
    setEmail('');
    setAddress('');
    setError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEditForm(client: Client) {
    setEditingClient(client);
    setName(client.name);
    setEmail(client.email);
    setAddress(client.address);
    setError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingClient(null);
    setError(null);
    setFieldErrors({});
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      if (editingClient) {
        await api.updateClient(editingClient.id, { name, email, address });
      } else {
        await api.createClient({ name, email, address });
      }
      await onClientsChanged();
      closeForm();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to save client record. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(clientId: string) {
    setDeleteError(null);
    try {
      await api.deleteClient(clientId);
      setConfirmDeleteId(null);
      await onClientsChanged();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete client.');
      setConfirmDeleteId(null);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">Clients</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage client contact details and billing addresses for your invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0F1419] bg-[#10B981] rounded-lg hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Client</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#18202A] border border-[#263241] rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-[#263241] pb-4">
            <h2 className="text-base font-semibold text-slate-100">
              {editingClient ? `Edit Client · ${editingClient.name}` : 'New Client Record'}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded-md transition-colors"
              aria-label="Close client form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div className="px-4 py-3 text-sm text-red-300 bg-red-950/50 border border-red-800/60 rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="client-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Client or Organization Name
              </label>
              <input
                id="client-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. ChaiLoop Roasters"
                required
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
              />
              {fieldErrors.name && <p className="mt-1 text-xs text-red-400">{fieldErrors.name}</p>}
            </div>

            <div>
              <label htmlFor="client-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Billing Email
              </label>
              <input
                id="client-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="accounts@company.in"
                required
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
              />
              {fieldErrors.email && <p className="mt-1 text-xs text-red-400">{fieldErrors.email}</p>}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="client-address" className="block text-xs font-medium text-slate-300 mb-1.5">
                Billing Address
              </label>
              <input
                id="client-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, Locality, City, PIN"
                required
                className="w-full px-3.5 py-2.5 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
              />
              {fieldErrors.address && <p className="mt-1 text-xs text-red-400">{fieldErrors.address}</p>}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={closeForm}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-slate-100 border border-[#263241] rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-[#0F1419] bg-[#10B981] rounded-lg hover:bg-emerald-400 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Saving...' : editingClient ? 'Save Changes' : 'Save Client'}
            </button>
          </div>
        </form>
      )}

      {deleteError && (
        <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm text-amber-200 bg-amber-950/40 border border-amber-700/50 rounded-lg">
          <span>{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="text-amber-300 hover:text-amber-100 text-xs font-medium whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-[#18202A] border border-[#263241] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#263241] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clients by name, email, or city..."
              aria-label="Search clients"
              className="w-full pl-10 pr-4 py-2 text-sm bg-[#0F1419] border border-[#263241] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <p className="text-xs text-slate-400 tabular-mono">
            {filteredClients.length} of {clients.length} client{clients.length === 1 ? '' : 's'}
          </p>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 bg-[#0F1419]/70 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Users className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-200">
              {clients.length === 0 ? 'No clients added yet' : 'No clients match your search'}
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {clients.length === 0
                ? 'Add your first client record to start generating itemized invoices.'
                : 'Try searching with a different name, email, or city keyword.'}
            </p>
            {clients.length === 0 && (
              <button
                type="button"
                onClick={openNewForm}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0F1419] bg-[#10B981] rounded-lg hover:bg-emerald-400 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add First Client</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#263241] text-xs font-medium text-slate-400">
                  <th className="py-3 px-4">Client Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4 text-right">Invoices</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263241] text-sm">
                {filteredClients.map((client) => {
                  const linkedCount = invoiceCountByClient.get(client.id) ?? 0;
                  const confirming = confirmDeleteId === client.id;

                  return (
                    <tr key={client.id} className="hover:bg-[#0F1419]/50 transition-colors">
                      <td className="py-3.5 px-4 font-medium text-slate-100">{client.name}</td>
                      <td className="py-3.5 px-4 text-slate-300">{client.email}</td>
                      <td className="py-3.5 px-4 text-slate-400 max-w-xs truncate" title={client.address}>
                        {client.address}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-mono text-slate-300">{linkedCount}</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onCreateInvoiceForClient(client.id)}
                            className="px-2.5 py-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 border border-[#263241] hover:border-emerald-500/40 rounded-md transition-colors whitespace-nowrap"
                          >
                            New Invoice
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(client)}
                            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-md transition-colors"
                            aria-label={`Edit ${client.name}`}
                            title="Edit client"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {confirming ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDelete(client.id)}
                                className="px-2 py-1 text-xs font-medium text-red-200 bg-red-900/70 hover:bg-red-800 rounded transition-colors whitespace-nowrap"
                              >
                                Confirm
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
                              onClick={() => setConfirmDeleteId(client.id)}
                              className="p-1.5 text-slate-400 hover:text-red-400 rounded-md transition-colors"
                              aria-label={`Delete ${client.name}`}
                              title="Delete client"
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
