export type InvoiceStatus = 'Draft' | 'Sent' | 'Paid';
export type AiTone = 'polite' | 'concise' | 'warm';

export interface OwnerProfile {
  id: string;
  name: string;
  studio_name: string;
  email: string;
  phone: string;
  address: string;
  upi_id: string;
}

export interface Client {
  id: string;
  owner_id: string;
  name: string;
  email: string;
  address: string;
  created_at: string;
}

export interface LineItem {
  id: string;
  invoice_id: string;
  description: string;
  quantity: number;
  unit_price_paise: number;
}

export interface LineItemInput {
  id?: string;
  description: string;
  quantity: number;
  unit_price_paise: number;
}

export interface Invoice {
  id: string;
  owner_id: string;
  number: string;
  client_id: string;
  date: string;
  status: InvoiceStatus;
  tax_rate: number;
  discount_paise: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface InvoiceTotals {
  subtotal_paise: number;
  discount_paise: number;
  taxable_paise: number;
  tax_paise: number;
  grand_total_paise: number;
}

export interface InvoiceWithDetails extends Invoice {
  client: Client;
  line_items: LineItem[];
  totals: InvoiceTotals;
}

export interface InvoicePayload {
  number: string;
  client_id: string;
  date: string;
  status: InvoiceStatus;
  tax_rate: number;
  discount_paise: number;
  notes: string;
  line_items: LineItemInput[];
}

export interface ClientPayload {
  name: string;
  email: string;
  address: string;
}

export interface AiAssistSuggestedItem {
  description: string;
  quantity: number;
  unit_price_paise: number;
}

export interface AiAssistResponse {
  mode: 'live-gemini' | 'mock-fallback';
  modeLabel: string;
  model?: string;
  tone: AiTone;
  lineItems: AiAssistSuggestedItem[];
  paymentNote: string;
  paymentNotesByTone: Record<AiTone, string>;
}

export interface ApiErrorResponse {
  error: string;
  fieldErrors?: Record<string, string>;
}
