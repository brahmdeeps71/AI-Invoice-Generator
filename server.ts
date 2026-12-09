import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  createClient,
  createInvoice,
  deleteClient,
  deleteInvoice,
  getClientById,
  getDb,
  getInvoiceById,
  getNextInvoiceNumber,
  getOwnerProfile,
  isInvoiceNumberTaken,
  listClients,
  listInvoices,
  listOwners,
  updateClient,
  updateInvoice,
  updateInvoiceStatus,
  updateOwnerProfile,
} from './src/server/db.ts';
import {
  validateClientPayload,
  validateInvoicePayload,
  validateOwnerPayload,
  validateStatus,
} from './src/server/validation.ts';
import { generateInvoiceAssist } from './src/server/ai.ts';

const PORT = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
const DEFAULT_OWNER_ID = 'owner_aarav';

// Initialize SQLite database and auto-seed on startup if empty
getDb();

interface ScopedRequest extends Request {
  ownerId?: string;
}

function requireOwner(req: ScopedRequest, res: Response, next: NextFunction): void {
  const headerVal = req.header('x-owner-id')?.trim();
  const ownerId = headerVal || DEFAULT_OWNER_ID;
  const owner = getOwnerProfile(ownerId);
  if (!owner) {
    res.status(403).json({ error: 'Access denied: unknown workspace owner.' });
    return;
  }
  req.ownerId = owner.id;
  next();
}

function getAiStatus(): { configured: boolean; modeLabel: string } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  return {
    configured,
    modeLabel: configured
      ? 'Live Gemini API (gemini-4-hydrogen)'
      : 'Demo Fallback (No GEMINI_API_KEY configured)',
  };
}

async function createApp(): Promise<express.Express> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();

  api.get('/health', (_req, res) => {
    const ai = getAiStatus();
    res.json({
      ok: true,
      aiConfigured: ai.configured,
      aiModeLabel: ai.modeLabel,
    });
  });

  api.get('/owners', requireOwner, (req: ScopedRequest, res) => {
    const owners = listOwners();
    const currentOwner = getOwnerProfile(req.ownerId!);
    res.json({ owners, currentOwner });
  });

  api.put('/owners/current', requireOwner, (req: ScopedRequest, res) => {
    const result = validateOwnerPayload(req.body);
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error, fieldErrors: result.fieldErrors });
      return;
    }
    const updated = updateOwnerProfile(req.ownerId!, result.data);
    if (!updated) {
      res.status(404).json({ error: 'Workspace owner not found.' });
      return;
    }
    res.json({ owner: updated });
  });

  // Clients CRUD
  api.get('/clients', requireOwner, (req: ScopedRequest, res) => {
    const clients = listClients(req.ownerId!);
    res.json({ clients });
  });

  api.post('/clients', requireOwner, (req: ScopedRequest, res) => {
    const result = validateClientPayload(req.body);
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error, fieldErrors: result.fieldErrors });
      return;
    }
    const client = createClient(req.ownerId!, result.data);
    res.status(201).json({ client });
  });

  api.put('/clients/:id', requireOwner, (req: ScopedRequest, res) => {
    const clientId = String(req.params.id);
    const result = validateClientPayload(req.body);
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error, fieldErrors: result.fieldErrors });
      return;
    }
    const updated = updateClient(req.ownerId!, clientId, result.data);
    if (!updated) {
      res.status(404).json({ error: 'Client not found in your workspace.' });
      return;
    }
    res.json({ client: updated });
  });

  api.delete('/clients/:id', requireOwner, (req: ScopedRequest, res) => {
    const clientId = String(req.params.id);
    const outcome = deleteClient(req.ownerId!, clientId);
    if (outcome.conflictInvoices && outcome.conflictInvoices.length > 0) {
      res.status(409).json({
        error: `Cannot delete client because they are linked to invoice(s): ${outcome.conflictInvoices.join(', ')}. Delete or reassign those invoices first.`,
      });
      return;
    }
    if (!outcome.deleted) {
      res.status(404).json({ error: 'Client not found in your workspace.' });
      return;
    }
    res.json({ ok: true });
  });

  // Invoices CRUD
  api.get('/invoices', requireOwner, (req: ScopedRequest, res) => {
    const invoices = listInvoices(req.ownerId!);
    res.json({ invoices });
  });

  api.get('/invoices/next-number', requireOwner, (req: ScopedRequest, res) => {
    const nextNumber = getNextInvoiceNumber(req.ownerId!);
    res.json({ nextNumber });
  });

  api.get('/invoices/:id', requireOwner, (req: ScopedRequest, res) => {
    const invoice = getInvoiceById(req.ownerId!, String(req.params.id));
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found in your workspace.' });
      return;
    }
    res.json({ invoice });
  });

  api.post('/invoices', requireOwner, (req: ScopedRequest, res) => {
    const result = validateInvoicePayload(req.body);
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error, fieldErrors: result.fieldErrors });
      return;
    }

    const client = getClientById(req.ownerId!, result.data.client_id);
    if (!client) {
      res.status(400).json({
        error: 'Selected client does not exist in your workspace.',
        fieldErrors: { client_id: 'Selected client does not exist in your workspace.' },
      });
      return;
    }

    if (isInvoiceNumberTaken(req.ownerId!, result.data.number)) {
      res.status(409).json({
        error: `Invoice number "${result.data.number}" already exists.`,
        fieldErrors: { number: `Invoice number "${result.data.number}" already exists.` },
      });
      return;
    }

    const invoice = createInvoice(req.ownerId!, result.data);
    res.status(201).json({ invoice });
  });

  api.put('/invoices/:id', requireOwner, (req: ScopedRequest, res) => {
    const invoiceId = String(req.params.id);
    const existing = getInvoiceById(req.ownerId!, invoiceId);
    if (!existing) {
      res.status(404).json({ error: 'Invoice not found in your workspace.' });
      return;
    }

    const result = validateInvoicePayload(req.body);
    if (!result.ok || !result.data) {
      res.status(400).json({ error: result.error, fieldErrors: result.fieldErrors });
      return;
    }

    const client = getClientById(req.ownerId!, result.data.client_id);
    if (!client) {
      res.status(400).json({
        error: 'Selected client does not exist in your workspace.',
        fieldErrors: { client_id: 'Selected client does not exist in your workspace.' },
      });
      return;
    }

    if (isInvoiceNumberTaken(req.ownerId!, result.data.number, invoiceId)) {
      res.status(409).json({
        error: `Invoice number "${result.data.number}" already exists.`,
        fieldErrors: { number: `Invoice number "${result.data.number}" already exists.` },
      });
      return;
    }

    const invoice = updateInvoice(req.ownerId!, invoiceId, result.data);
    res.json({ invoice });
  });

  api.patch('/invoices/:id/status', requireOwner, (req: ScopedRequest, res) => {
    const invoiceId = String(req.params.id);
    const status = validateStatus((req.body as Record<string, unknown> | undefined)?.status);
    if (!status) {
      res.status(400).json({ error: 'Status must be Draft, Sent, or Paid.' });
      return;
    }

    const updated = updateInvoiceStatus(req.ownerId!, invoiceId, status);
    if (!updated) {
      res.status(404).json({ error: 'Invoice not found in your workspace.' });
      return;
    }
    res.json({ invoice: updated });
  });

  api.delete('/invoices/:id', requireOwner, (req: ScopedRequest, res) => {
    const deleted = deleteInvoice(req.ownerId!, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Invoice not found in your workspace.' });
      return;
    }
    res.json({ ok: true });
  });

  // AI Assist
  api.post('/ai/assist', requireOwner, async (req: ScopedRequest, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
    const clientName = typeof body.clientName === 'string' ? body.clientName.trim() : undefined;
    const rawTone = typeof body.tone === 'string' ? body.tone : 'polite';
    const tone = rawTone === 'concise' || rawTone === 'warm' ? rawTone : 'polite';

    if (summary.length < 5 || summary.length > 600) {
      res.status(400).json({
        error: 'Please enter a short job summary between 5 and 600 characters.',
        fieldErrors: { summary: 'Job summary must be between 5 and 600 characters.' },
      });
      return;
    }

    try {
      const suggestion = await generateInvoiceAssist({ summary, clientName, tone });
      res.json(suggestion);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI invoice suggestions.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: `AI Assist error: ${message}`,
      });
    }
  });

  app.use('/api', api);

  // Unknown API routes return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'));

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`AI Invoice Generator server listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
