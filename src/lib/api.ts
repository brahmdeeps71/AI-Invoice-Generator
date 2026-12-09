import type {
  AiAssistResponse,
  ApiErrorResponse,
  Client,
  ClientPayload,
  InvoicePayload,
  InvoiceStatus,
  InvoiceWithDetails,
  OwnerProfile,
} from '../shared/types.ts';

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;

  constructor(message: string, status: number, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

let activeOwnerId = 'owner_aarav';

export function setActiveOwnerId(ownerId: string): void {
  activeOwnerId = ownerId;
}

export function getActiveOwnerId(): string {
  return activeOwnerId;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('x-owner-id', activeOwnerId);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errPayload = data as ApiErrorResponse;
    throw new ApiError(
      errPayload?.error || `Request failed with status ${res.status}`,
      res.status,
      errPayload?.fieldErrors,
    );
  }

  return data as T;
}

export const api = {
  health: () =>
    request<{ ok: boolean; aiConfigured: boolean; aiModeLabel: string }>('/api/health'),

  getOwners: () =>
    request<{ owners: OwnerProfile[]; currentOwner: OwnerProfile }>('/api/owners'),

  updateCurrentOwner: (payload: Omit<OwnerProfile, 'id'>) =>
    request<{ owner: OwnerProfile }>('/api/owners/current', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listClients: () =>
    request<{ clients: Client[] }>('/api/clients'),

  createClient: (payload: ClientPayload) =>
    request<{ client: Client }>('/api/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateClient: (id: string, payload: ClientPayload) =>
    request<{ client: Client }>(`/api/clients/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteClient: (id: string) =>
    request<{ ok: boolean }>(`/api/clients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listInvoices: () =>
    request<{ invoices: InvoiceWithDetails[] }>('/api/invoices'),

  getNextInvoiceNumber: () =>
    request<{ nextNumber: string }>('/api/invoices/next-number'),

  getInvoice: (id: string) =>
    request<{ invoice: InvoiceWithDetails }>(`/api/invoices/${encodeURIComponent(id)}`),

  createInvoice: (payload: InvoicePayload) =>
    request<{ invoice: InvoiceWithDetails }>('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateInvoice: (id: string, payload: InvoicePayload) =>
    request<{ invoice: InvoiceWithDetails }>(`/api/invoices/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateInvoiceStatus: (id: string, status: InvoiceStatus) =>
    request<{ invoice: InvoiceWithDetails }>(`/api/invoices/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteInvoice: (id: string) =>
    request<{ ok: boolean }>(`/api/invoices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  aiAssist: (payload: { summary: string; clientName?: string; tone?: import('../shared/types.ts').AiTone }) =>
    request<AiAssistResponse>('/api/ai/assist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
