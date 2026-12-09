import type { InvoiceTotals } from './types.ts';

/**
 * Parses a rupee input string or number into exact integer paise (1 INR = 100 paise)
 * using string splitting to avoid IEEE-754 floating-point drift.
 */
export function rupeesToPaise(input: string | number): number | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    return rupeesToPaise(input.toFixed(2));
  }

  const trimmed = input.trim().replace(/[₹,\s]/g, '');
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;

  const [wholePart, fracPart = ''] = trimmed.split('.');
  const whole = Number.parseInt(wholePart, 10);
  if (!Number.isSafeInteger(whole)) return null;

  const paddedFrac = (fracPart + '00').slice(0, 2);
  let paise = whole * 100 + Number.parseInt(paddedFrac, 10);

  // Round half-up if caller passed more than 2 decimal digits
  if (fracPart.length > 2 && Number.parseInt(fracPart[2], 10) >= 5) {
    paise += 1;
  }

  return Number.isSafeInteger(paise) ? paise : null;
}

/**
 * Formats integer paise into a clean numeric input string (e.g. 50000 -> "500", 50050 -> "500.50").
 */
export function paiseToRupeesInput(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.max(0, Math.round(paise)) : 0;
  const whole = Math.trunc(safe / 100);
  const frac = safe % 100;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(2, '0')}`;
}

/**
 * Formats integer paise into Indian Rupee currency string using exact integer division
 * and en-IN grouping (e.g. 100000 -> "₹1,000.00", 15000000 -> "₹1,50,000.00").
 */
export function formatINR(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.trunc(abs / 100);
  const frac = abs % 100;
  const groupedWhole = new Intl.NumberFormat('en-IN').format(whole);
  return `${sign}₹${groupedWhole}.${String(frac).padStart(2, '0')}`;
}

/**
 * Computes transparent invoice totals purely in integer paise.
 */
export function calculateInvoiceTotals(
  lineItems: Array<{ quantity: number; unit_price_paise: number }>,
  taxRatePercent: number,
  discountPaise: number,
): InvoiceTotals {
  const subtotal_paise = lineItems.reduce((sum, item) => {
    const qty = Number.isFinite(item.quantity) ? Math.max(0, Math.round(item.quantity)) : 0;
    const unit = Number.isFinite(item.unit_price_paise) ? Math.max(0, Math.round(item.unit_price_paise)) : 0;
    return sum + qty * unit;
  }, 0);

  const safeDiscount = Number.isFinite(discountPaise) ? Math.max(0, Math.round(discountPaise)) : 0;
  const discount_paise = Math.min(safeDiscount, subtotal_paise);
  const taxable_paise = subtotal_paise - discount_paise;

  const safeTaxRate = Number.isFinite(taxRatePercent) ? Math.max(0, taxRatePercent) : 0;
  const tax_paise = Math.round((taxable_paise * safeTaxRate) / 100);
  const grand_total_paise = taxable_paise + tax_paise;

  return {
    subtotal_paise,
    discount_paise,
    taxable_paise,
    tax_paise,
    grand_total_paise,
  };
}
