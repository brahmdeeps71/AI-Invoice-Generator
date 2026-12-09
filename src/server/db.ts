import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { calculateInvoiceTotals } from '../shared/money.ts';
import type {
  Client,
  ClientPayload,
  Invoice,
  InvoicePayload,
  InvoiceStatus,
  InvoiceWithDetails,
  LineItem,
  OwnerProfile,
} from '../shared/types.ts';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'invoices.db');

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  const configured = process.env.DB_PATH?.trim();
  if (!configured) return DEFAULT_DB_PATH;
  return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS owners (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      studio_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      upi_id TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      address TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_clients_owner ON clients(owner_id);

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      number TEXT NOT NULL,
      client_id TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Draft', 'Sent', 'Paid')),
      tax_rate REAL NOT NULL DEFAULT 0,
      discount_paise INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT,
      UNIQUE (owner_id, number)
    );

    CREATE INDEX IF NOT EXISTS idx_invoices_owner ON invoices(owner_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id);

    CREATE TABLE IF NOT EXISTS line_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      description TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_paise INTEGER NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_line_items_invoice ON line_items(invoice_id);
  `);

  dbInstance = db;
  seedDatabaseIfEmpty(db);
  return db;
}

export function seedDatabaseIfEmpty(db: DatabaseSync): boolean {
  const row = db.prepare('SELECT COUNT(*) AS count FROM owners').get() as { count: number };
  if (row.count > 0) return false;
  seedDatabase(db, false);
  return true;
}

export function seedDatabase(db: DatabaseSync, resetExisting = false): void {
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    if (resetExisting) {
      db.exec('DELETE FROM line_items; DELETE FROM invoices; DELETE FROM clients; DELETE FROM owners;');
    }

    const insertOwner = db.prepare(`
      INSERT INTO owners (id, name, studio_name, email, phone, address, upi_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertOwner.run(
      'owner_aarav',
      'Aarav Mehta',
      'Aarav Mehta · Indie Design & Dev',
      'aarav.mehta@campuscraft.in',
      '+91 98204 51290',
      'Hostel 4, Room 218, Powai Campus, Mumbai 400076',
      'aarav.mehta@okaxis',
    );

    insertOwner.run(
      'owner_diya',
      'Diya Sen',
      'Diya Sen · Editorial & Motion',
      'diya.sen@designmail.in',
      '+91 98312 44019',
      '22B Ballygunge Circular Rd, Kolkata 700019',
      'diyasen@okhdfcbank',
    );

    const insertClient = db.prepare(`
      INSERT INTO clients (id, owner_id, name, email, address, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertClient.run(
      'cli_chailoop',
      'owner_aarav',
      'ChaiLoop Roasters (c/o Kiran Rao)',
      'accounts@chailoop.in',
      '42 Indiranagar 100ft Rd, Bengaluru 560038',
      now,
    );
    insertClient.run(
      'cli_finlit',
      'owner_aarav',
      'FinLit Campus Initiative',
      'meera@finlitcampus.org',
      '18 Park Street, Suite 4B, Kolkata 700016',
      now,
    );
    insertClient.run(
      'cli_veloce',
      'owner_aarav',
      'Veloce Fitness Club',
      'rohan@velocefit.in',
      'Plot 9, Baner Pashan Link Rd, Pune 411045',
      now,
    );
    insertClient.run(
      'cli_craftpaper',
      'owner_aarav',
      'CraftPaper Studio',
      'hello@craftpaper.co.in',
      '7B Hauz Khas Village, New Delhi 110016',
      now,
    );
    insertClient.run(
      'cli_katha',
      'owner_diya',
      'Katha Literary Collective',
      'editorial@kathacollective.in',
      '14 Theatre Rd, Kolkata 700071',
      now,
    );

    const insertInvoice = db.prepare(`
      INSERT INTO invoices (id, owner_id, number, client_id, date, status, tax_rate, discount_paise, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertItem = db.prepare(`
      INSERT INTO line_items (id, invoice_id, description, quantity, unit_price_paise, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    // Invoice 1: Paid
    insertInvoice.run(
      'inv_001',
      'owner_aarav',
      'INV-2026-001',
      'cli_chailoop',
      '2026-11-12',
      'Paid',
      0,
      100000, // ₹1,000.00 discount
      'Thank you for working together on the ChaiLoop launch site. Payment received via UPI.',
      now,
      now,
    );
    insertItem.run('li_001_1', 'inv_001', 'Product Landing Page UI Design (Figma)', 1, 850000, 0);
    insertItem.run('li_001_2', 'inv_001', 'Responsive React + Tailwind Implementation', 1, 1200000, 1);

    // Invoice 2: Sent
    insertInvoice.run(
      'inv_002',
      'owner_aarav',
      'INV-2026-002',
      'cli_finlit',
      '2026-11-28',
      'Sent',
      18,
      0,
      'Please remit payment within 7 days via UPI (aarav.mehta@okaxis) or bank transfer. Thank you!',
      now,
      now,
    );
    insertItem.run('li_002_1', 'inv_002', 'Campus Workshop Presentation Deck (24 slides)', 1, 450000, 0);
    insertItem.run('li_002_2', 'inv_002', 'A3 Event Poster & Social Media Kit', 3, 150000, 1);

    // Invoice 3: Draft
    insertInvoice.run(
      'inv_003',
      'owner_aarav',
      'INV-2026-003',
      'cli_veloce',
      '2026-12-05',
      'Draft',
      0,
      50000, // ₹500.00 student early-bird discount
      'Draft estimate for December sprint deliverables. Happy to adjust scope before finalizing.',
      now,
      now,
    );
    insertItem.run('li_003_1', 'inv_003', 'Class Booking Flow Interactive Prototype', 1, 750000, 0);
    insertItem.run('li_003_2', 'inv_003', 'Custom Icon Set & Component Cleanup (Hours)', 4, 90000, 1);

    // Invoice 4: Paid
    insertInvoice.run(
      'inv_004',
      'owner_aarav',
      'INV-2026-004',
      'cli_craftpaper',
      '2026-12-07',
      'Paid',
      5,
      0,
      'Grateful for the repeat collaboration! Settled via NEFT.',
      now,
      now,
    );
    insertItem.run('li_004_1', 'inv_004', 'Storefront Collection Filter & Cart Polish', 1, 600000, 0);
    insertItem.run('li_004_2', 'inv_004', 'Product Thumbnail Batch Retouching (Per Set)', 2, 125000, 1);

    // Secondary workspace sample invoice for owner_diya (demonstrates strict owner_id scoping)
    insertInvoice.run(
      'inv_diya_001',
      'owner_diya',
      'INV-2026-101',
      'cli_katha',
      '2026-12-02',
      'Sent',
      0,
      0,
      'Thank you for commissioning the Winter Issue layout.',
      now,
      now,
    );
    insertItem.run('li_diya_1', 'inv_diya_001', 'Editorial Print Issue Typesetting (36 pages)', 1, 1400000, 0);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listOwners(): OwnerProfile[] {
  const db = getDb();
  return db.prepare('SELECT id, name, studio_name, email, phone, address, upi_id FROM owners ORDER BY id ASC').all() as unknown as OwnerProfile[];
}

export function getOwnerProfile(ownerId: string): OwnerProfile | null {
  const db = getDb();
  const row = db
    .prepare('SELECT id, name, studio_name, email, phone, address, upi_id FROM owners WHERE id = ?')
    .get(ownerId) as unknown as OwnerProfile | undefined;
  return row ?? null;
}

export function updateOwnerProfile(ownerId: string, payload: Omit<OwnerProfile, 'id'>): OwnerProfile | null {
  const db = getDb();
  const existing = getOwnerProfile(ownerId);
  if (!existing) return null;

  db.prepare(`
    UPDATE owners
    SET name = ?, studio_name = ?, email = ?, phone = ?, address = ?, upi_id = ?
    WHERE id = ?
  `).run(
    payload.name.trim(),
    payload.studio_name.trim(),
    payload.email.trim(),
    payload.phone.trim(),
    payload.address.trim(),
    payload.upi_id.trim(),
    ownerId,
  );

  return getOwnerProfile(ownerId);
}

export function listClients(ownerId: string): Client[] {
  const db = getDb();
  return db
    .prepare('SELECT id, owner_id, name, email, address, created_at FROM clients WHERE owner_id = ? ORDER BY name COLLATE NOCASE ASC')
    .all(ownerId) as unknown as Client[];
}

export function getClientById(ownerId: string, clientId: string): Client | null {
  const db = getDb();
  const row = db
    .prepare('SELECT id, owner_id, name, email, address, created_at FROM clients WHERE id = ? AND owner_id = ?')
    .get(clientId, ownerId) as unknown as Client | undefined;
  return row ?? null;
}

export function createClient(ownerId: string, payload: ClientPayload): Client {
  const db = getDb();
  const id = `cli_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO clients (id, owner_id, name, email, address, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, ownerId, payload.name.trim(), payload.email.trim(), payload.address.trim(), now);

  return getClientById(ownerId, id)!;
}

export function updateClient(ownerId: string, clientId: string, payload: ClientPayload): Client | null {
  const db = getDb();
  const existing = getClientById(ownerId, clientId);
  if (!existing) return null;

  db.prepare(`
    UPDATE clients
    SET name = ?, email = ?, address = ?
    WHERE id = ? AND owner_id = ?
  `).run(payload.name.trim(), payload.email.trim(), payload.address.trim(), clientId, ownerId);

  return getClientById(ownerId, clientId);
}

export function deleteClient(ownerId: string, clientId: string): { deleted: boolean; conflictInvoices?: string[] } {
  const db = getDb();
  const existing = getClientById(ownerId, clientId);
  if (!existing) return { deleted: false };

  const linked = db
    .prepare('SELECT number FROM invoices WHERE client_id = ? AND owner_id = ? ORDER BY date DESC')
    .all(clientId, ownerId) as Array<{ number: string }>;

  if (linked.length > 0) {
    return {
      deleted: false,
      conflictInvoices: linked.map((r) => r.number),
    };
  }

  const res = db.prepare('DELETE FROM clients WHERE id = ? AND owner_id = ?').run(clientId, ownerId);
  return { deleted: res.changes > 0 };
}

function hydrateInvoice(db: DatabaseSync, ownerId: string, invoice: Invoice): InvoiceWithDetails | null {
  const client = getClientById(ownerId, invoice.client_id);
  if (!client) return null;

  const lineItems = db
    .prepare(
      'SELECT id, invoice_id, description, quantity, unit_price_paise FROM line_items WHERE invoice_id = ? ORDER BY sort_order ASC, id ASC',
    )
    .all(invoice.id) as unknown as LineItem[];

  const totals = calculateInvoiceTotals(lineItems, invoice.tax_rate, invoice.discount_paise);

  return {
    ...invoice,
    client,
    line_items: lineItems,
    totals,
  };
}

export function listInvoices(ownerId: string): InvoiceWithDetails[] {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT id, owner_id, number, client_id, date, status, tax_rate, discount_paise, notes, created_at, updated_at FROM invoices WHERE owner_id = ? ORDER BY date DESC, created_at DESC',
    )
    .all(ownerId) as unknown as Invoice[];

  const result: InvoiceWithDetails[] = [];
  for (const row of rows) {
    const hydrated = hydrateInvoice(db, ownerId, row);
    if (hydrated) result.push(hydrated);
  }
  return result;
}

export function getInvoiceById(ownerId: string, invoiceId: string): InvoiceWithDetails | null {
  const db = getDb();
  const row = db
    .prepare(
      'SELECT id, owner_id, number, client_id, date, status, tax_rate, discount_paise, notes, created_at, updated_at FROM invoices WHERE id = ? AND owner_id = ?',
    )
    .get(invoiceId, ownerId) as unknown as Invoice | undefined;
  if (!row) return null;
  return hydrateInvoice(db, ownerId, row);
}

export function getNextInvoiceNumber(ownerId: string): string {
  const db = getDb();
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const rows = db
    .prepare('SELECT number FROM invoices WHERE owner_id = ? AND number LIKE ?')
    .all(ownerId, `${prefix}%`) as Array<{ number: string }>;

  let maxSeq = 0;
  for (const r of rows) {
    const suffix = r.number.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function isInvoiceNumberTaken(ownerId: string, number: string, excludeInvoiceId?: string): boolean {
  const db = getDb();
  if (excludeInvoiceId) {
    const row = db
      .prepare('SELECT id FROM invoices WHERE owner_id = ? AND LOWER(number) = LOWER(?) AND id != ?')
      .get(ownerId, number.trim(), excludeInvoiceId);
    return Boolean(row);
  }
  const row = db
    .prepare('SELECT id FROM invoices WHERE owner_id = ? AND LOWER(number) = LOWER(?)')
    .get(ownerId, number.trim());
  return Boolean(row);
}

export function createInvoice(ownerId: string, payload: InvoicePayload): InvoiceWithDetails {
  const db = getDb();
  const id = `inv_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO invoices (id, owner_id, number, client_id, date, status, tax_rate, discount_paise, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      ownerId,
      payload.number.trim(),
      payload.client_id,
      payload.date,
      payload.status,
      payload.tax_rate,
      payload.discount_paise,
      payload.notes.trim(),
      now,
      now,
    );

    const insertItem = db.prepare(`
      INSERT INTO line_items (id, invoice_id, description, quantity, unit_price_paise, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    payload.line_items.forEach((item, index) => {
      const itemId = `li_${crypto.randomUUID().slice(0, 8)}`;
      insertItem.run(itemId, id, item.description.trim(), item.quantity, item.unit_price_paise, index);
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getInvoiceById(ownerId, id)!;
}

export function updateInvoice(ownerId: string, invoiceId: string, payload: InvoicePayload): InvoiceWithDetails | null {
  const db = getDb();
  const existing = getInvoiceById(ownerId, invoiceId);
  if (!existing) return null;

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE invoices
      SET number = ?, client_id = ?, date = ?, status = ?, tax_rate = ?, discount_paise = ?, notes = ?, updated_at = ?
      WHERE id = ? AND owner_id = ?
    `).run(
      payload.number.trim(),
      payload.client_id,
      payload.date,
      payload.status,
      payload.tax_rate,
      payload.discount_paise,
      payload.notes.trim(),
      now,
      invoiceId,
      ownerId,
    );

    db.prepare('DELETE FROM line_items WHERE invoice_id = ?').run(invoiceId);

    const insertItem = db.prepare(`
      INSERT INTO line_items (id, invoice_id, description, quantity, unit_price_paise, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    payload.line_items.forEach((item, index) => {
      const itemId = `li_${crypto.randomUUID().slice(0, 8)}`;
      insertItem.run(itemId, invoiceId, item.description.trim(), item.quantity, item.unit_price_paise, index);
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getInvoiceById(ownerId, invoiceId);
}

export function updateInvoiceStatus(ownerId: string, invoiceId: string, status: InvoiceStatus): InvoiceWithDetails | null {
  const db = getDb();
  const existing = getInvoiceById(ownerId, invoiceId);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare('UPDATE invoices SET status = ?, updated_at = ? WHERE id = ? AND owner_id = ?').run(
    status,
    now,
    invoiceId,
    ownerId,
  );

  return getInvoiceById(ownerId, invoiceId);
}

export function deleteInvoice(ownerId: string, invoiceId: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM invoices WHERE id = ? AND owner_id = ?').run(invoiceId, ownerId);
  return res.changes > 0;
}
