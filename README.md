# AI Invoice Generator

A full-stack invoicing application designed for student freelancers and small service providers. Built with React, TypeScript, Tailwind CSS, Express, SQLite (`node:sqlite`), and the `@google/genai` SDK.

> **Disclaimer:** This tool generates editable invoices and printable PDFs for billing and record-keeping only. Calculations and tax rates are user-configured and do **not** constitute tax, accounting, or legal compliance advice.

---

## Setup & Seed Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Environment configuration (optional):**
   - Copy `.env.example` or configure environment secrets:
     - `GEMINI_API_KEY`: Optional server-side Gemini API key for live AI invoice assistance.
     - `DB_PATH`: Optional SQLite file path (defaults to `./data/invoices.db`).
3. **Database initialization & seed data:**
   - The Express server automatically creates `./data/invoices.db` and seeds sample owners, clients, and invoices on first startup if the database is empty.
   - To reset and re-seed the demo dataset manually at any time:
     ```bash
     npm run seed
     ```
4. **Run in development:**
   ```bash
   npm run dev
   ```
   Opens the full-stack server (Express API + Vite frontend) on `http://localhost:3000`.
5. **Build & run in production:**
   ```bash
   npm run build
   npm start
   ```

---

## Data Model & Integer Paise Arithmetic

All monetary values are stored and calculated in **integer paise** (`1 INR = 100 paise`) via `src/shared/money.ts` to prevent floating-point rounding drift:

- **`owners`**: `id`, `name`, `studio_name`, `email`, `phone`, `address`, `upi_id`
- **`clients`**: `id`, `owner_id`, `name`, `email`, `address`, `created_at`
- **`invoices`**: `id`, `owner_id`, `number`, `client_id`, `date`, `status` (`Draft` | `Sent` | `Paid`), `tax_rate`, `discount_paise`, `notes`, `created_at`, `updated_at`
- **`line_items`**: `id`, `invoice_id`, `description`, `quantity`, `unit_price_paise`, `sort_order`

---

## Ownership (`owner_id`) & Permissions

- Every `clients` and `invoices` record carries an explicit `owner_id` foreign key referencing `owners(id)`.
- Every API request resolves the active workspace owner from the `x-owner-id` header (defaulting to the seeded student profile `owner_aarav`) and validates that the owner exists before executing any query.
- All SQLite queries (`SELECT`, `UPDATE`, `DELETE`) use parameterized prepared statements scoped strictly by `WHERE owner_id = ?`, and invoice creation/updates verify that the referenced `client_id` belongs to the same `owner_id`.
- Deleting a client that is still referenced by existing invoices is blocked with HTTP `409 Conflict` to preserve invoice integrity.
- You can switch between the two seeded workspaces (`owner_aarav` and `owner_diya`) in the workspace sub-bar to verify tenant isolation directly in the UI.

---

## AI Assist Transparency (`Live Gemini API` vs `Demo Fallback`)

The **AI Invoice Assist** panel calls `POST /api/ai/assist` on the server (`src/server/ai.ts`):

- **Live Gemini Mode:** When `process.env.GEMINI_API_KEY` is configured on the server, it invokes `gemini-4-hydrogen` via `@google/genai` with a structured JSON `responseSchema` to generate itemized deliverables (in INR) and a polite payment note. Upstream API errors are returned directly to the UI rather than silently masked.
- **Demo Fallback Mode:** When no `GEMINI_API_KEY` is configured (or when the placeholder value is present), the server returns a clearly labelled deterministic fallback (`mode: "mock-fallback"`, `"Demo Fallback (No GEMINI_API_KEY configured)"`) so the workflow remains immediately testable. The active engine label is always displayed in the UI.
