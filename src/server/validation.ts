import { calculateInvoiceTotals } from '../shared/money.ts';
import type { ClientPayload, InvoicePayload, InvoiceStatus, LineItemInput, OwnerProfile } from '../shared/types.ts';

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const INVOICE_NUM_REGEX = /^[A-Za-z0-9][A-Za-z0-9\-_/]{1,39}$/;
const VALID_STATUSES: ReadonlyArray<InvoiceStatus> = ['Draft', 'Sent', 'Paid'];

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validateClientPayload(raw: unknown): ValidationResult<ClientPayload> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }

  const body = raw as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';

  if (name.length < 2 || name.length > 120) {
    fieldErrors.name = 'Client name must be between 2 and 120 characters.';
  }
  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    fieldErrors.email = 'Please provide a valid email address.';
  }
  if (address.length < 4 || address.length > 300) {
    fieldErrors.address = 'Address must be between 4 and 300 characters.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: { name, email, address },
  };
}

export function validateOwnerPayload(raw: unknown): ValidationResult<Omit<OwnerProfile, 'id'>> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }
  const body = raw as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const studio_name = typeof body.studio_name === 'string' ? body.studio_name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const upi_id = typeof body.upi_id === 'string' ? body.upi_id.trim() : '';

  if (name.length < 2 || name.length > 100) {
    fieldErrors.name = 'Name must be between 2 and 100 characters.';
  }
  if (studio_name.length < 2 || studio_name.length > 140) {
    fieldErrors.studio_name = 'Studio or display name must be between 2 and 140 characters.';
  }
  if (!EMAIL_REGEX.test(email)) {
    fieldErrors.email = 'Please provide a valid email address.';
  }
  if (address.length < 4 || address.length > 300) {
    fieldErrors.address = 'Address must be between 4 and 300 characters.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: { name, studio_name, email, phone, address, upi_id },
  };
}

export function validateStatus(raw: unknown): InvoiceStatus | null {
  if (typeof raw !== 'string') return null;
  return VALID_STATUSES.includes(raw as InvoiceStatus) ? (raw as InvoiceStatus) : null;
}

export function validateInvoicePayload(raw: unknown): ValidationResult<InvoicePayload> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }

  const body = raw as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  const number = typeof body.number === 'string' ? body.number.trim() : '';
  const client_id = typeof body.client_id === 'string' ? body.client_id.trim() : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const status = validateStatus(body.status);
  const tax_rate = typeof body.tax_rate === 'number' ? body.tax_rate : Number(body.tax_rate);
  const discount_paise =
    typeof body.discount_paise === 'number' ? body.discount_paise : Number(body.discount_paise ?? 0);
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  if (!INVOICE_NUM_REGEX.test(number)) {
    fieldErrors.number = 'Invoice number must be 2–40 characters (letters, numbers, -, _, /).';
  }
  if (!client_id) {
    fieldErrors.client_id = 'Please select a client.';
  }
  if (!isValidCalendarDate(date)) {
    fieldErrors.date = 'Invoice date must be a valid YYYY-MM-DD date.';
  }
  if (!status) {
    fieldErrors.status = 'Status must be Draft, Sent, or Paid.';
  }
  if (!Number.isFinite(tax_rate) || tax_rate < 0 || tax_rate > 100) {
    fieldErrors.tax_rate = 'Tax rate must be between 0% and 100%.';
  }
  if (!Number.isInteger(discount_paise) || discount_paise < 0) {
    fieldErrors.discount_paise = 'Discount must be a non-negative integer amount in paise.';
  }
  if (notes.length > 1000) {
    fieldErrors.notes = 'Payment notes cannot exceed 1000 characters.';
  }

  const rawItems = Array.isArray(body.line_items) ? body.line_items : [];
  if (rawItems.length === 0) {
    fieldErrors.line_items = 'Add at least one line item.';
  }

  const line_items: LineItemInput[] = [];
  rawItems.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') {
      fieldErrors[`line_items.${idx}`] = `Line item ${idx + 1} is invalid.`;
      return;
    }
    const item = rawItem as Record<string, unknown>;
    const description = typeof item.description === 'string' ? item.description.trim() : '';
    const quantity = typeof item.quantity === 'number' ? item.quantity : Number(item.quantity);
    const unit_price_paise =
      typeof item.unit_price_paise === 'number' ? item.unit_price_paise : Number(item.unit_price_paise);

    if (description.length < 2 || description.length > 240) {
      fieldErrors[`line_items.${idx}.description`] = `Item ${idx + 1}: description must be 2–240 characters.`;
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
      fieldErrors[`line_items.${idx}.quantity`] = `Item ${idx + 1}: quantity must be a positive whole number.`;
    }
    if (!Number.isInteger(unit_price_paise) || unit_price_paise <= 0 || unit_price_paise > 1000000000) {
      fieldErrors[`line_items.${idx}.unit_price_paise`] = `Item ${idx + 1}: unit price must be greater than ₹0.00.`;
    }

    line_items.push({ description, quantity, unit_price_paise });
  });

  if (Object.keys(fieldErrors).length === 0) {
    const totals = calculateInvoiceTotals(line_items, tax_rate, discount_paise);
    if (discount_paise > totals.subtotal_paise) {
      fieldErrors.discount_paise = 'Discount cannot exceed the invoice subtotal.';
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      number,
      client_id,
      date,
      status: status!,
      tax_rate: Math.round(tax_rate * 100) / 100,
      discount_paise,
      notes,
      line_items,
    },
  };
}
