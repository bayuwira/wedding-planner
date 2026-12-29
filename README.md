# Wedding Planner Bali

Private single-couple wedding planner for Balinese weddings (*Pawiwahan Bali*) built with Next.js 16 (App Router), React 19, Tailwind CSS v4, and Supabase PostgreSQL. Protected by a server-side 6-digit PIN gate with an HMAC-signed `HttpOnly` session cookie.

## Features & Routes

- `/` — Dashboard (countdown to wedding day, budget KPIs, phase allocation, saving progress, vendor deadline alerts, catering pax, checklist progress)
- `/login` — 6-digit PIN sign-in screen
- `/anggaran` — Detailed budget by phase (`Prewedding`, `Prosesi Adat`, `Resepsi & Pesta`) with `Opsi 1 · Paket` / `Opsi 2 · Detail` toggle
- `/pembayaran` — Vendor contract payments, down payments (DP), remaining balances, and due date tracking
- `/tamu` — Guest list, invitation status, inline RSVP status, WhatsApp links, and automatic catering pax calculation
- `/checklist` — Wedding timeline & task checklist grouped by milestone
- `/tabungan` — Monthly wedding saving planner, partner contribution split, and Anggaran target sync
- `/rundown` — Printable & WhatsApp-shareable event rundown (`Ngidih / Melamar`, `Hari H`, `PIC Tugas`, plus custom tabs)
- `/catatan` — Freestyle sectioned notes, emergency contacts, and extra checklists
- `/vendor` — Searchable Bali vendor directory with Instagram/website and WhatsApp quick links
- `/pengaturan` — Couple profile, wedding date, location, default Adat mode, and session lock

---

## Prerequisites

- **Node.js 22.6+** (required for `node --experimental-strip-types` used by `npm test`; Node 24/26 works natively)
- **npm**
- A **Supabase** project (either Supabase Cloud or local Supabase CLI with Docker)

---

## 1. Install Dependencies

```bash
npm install
```

---

## 2. Configure Environment Variables

Copy `.env.example` to `.env.local` (or `.env`):

```bash
cp .env.example .env.local
```

Fill in the variables in `.env.local`:

```env
# 6-digit numeric PIN for accessing the app
APP_PIN=123456

# Random 32+ char secret for signing the HttpOnly session cookie
SESSION_SECRET=replace-with-a-random-32-plus-character-secret

# Server-only Supabase credentials (NEVER prefix with NEXT_PUBLIC_)
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-or-secret-key
```

> **Security note:** `SUPABASE_SERVICE_ROLE_KEY` is strictly server-only (`lib/db.ts`). Row-Level Security (RLS) is enabled on all tables and access is revoked from `anon` and `authenticated` roles; every read/write happens server-side after validating the PIN session cookie.

---

## 3. Database Setup

The schema and initial Bali wedding template data live in:
- Initial schema & RLS: [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql)
- Budget sections, mapped categories & bundled items migration: [`supabase/migrations/0002_budget_hierarchy_and_included.sql`](supabase/migrations/0002_budget_hierarchy_and_included.sql)
- Payment sync (`vendor_payments` ↔ `budget_items`) & payment history migration: [`supabase/migrations/0003_payment_sync_and_history.sql`](supabase/migrations/0003_payment_sync_and_history.sql)
- Freestyle `/catatan`, custom `/rundown` tabs, PIC phones & WA invite template migration: [`supabase/migrations/0004_notes_and_tab_upgrades.sql`](supabase/migrations/0004_notes_and_tab_upgrades.sql)
- Saving source frequency (`Bulanan` vs `Sekali / 1x` for THR/Bonus) migration: [`supabase/migrations/0005_saving_source_frequency.sql`](supabase/migrations/0005_saving_source_frequency.sql)
- Auto-sync Target Dana (`/tabungan`) with `/anggaran` migration: [`supabase/migrations/0006_saving_sync_budget.sql`](supabase/migrations/0006_saving_sync_budget.sql)
- Optional target month for one-time saving sources migration: [`supabase/migrations/0007_saving_source_month.sql`](supabase/migrations/0007_saving_source_month.sql)
- `/catatan` note types (`text`, `checklist`, `qna`) & optional date migration: [`supabase/migrations/0008_note_types_and_dates.sql`](supabase/migrations/0008_note_types_and_dates.sql)
- Template seed data: [`supabase/seed.sql`](supabase/seed.sql)

### Option A: Supabase Cloud (Quick Start)

1. Open your Supabase project dashboard → **SQL Editor**.
2. Run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql), [`supabase/migrations/0002_budget_hierarchy_and_included.sql`](supabase/migrations/0002_budget_hierarchy_and_included.sql), [`supabase/migrations/0003_payment_sync_and_history.sql`](supabase/migrations/0003_payment_sync_and_history.sql), [`supabase/migrations/0004_notes_and_tab_upgrades.sql`](supabase/migrations/0004_notes_and_tab_upgrades.sql), [`supabase/migrations/0005_saving_source_frequency.sql`](supabase/migrations/0005_saving_source_frequency.sql), [`supabase/migrations/0006_saving_sync_budget.sql`](supabase/migrations/0006_saving_sync_budget.sql), [`supabase/migrations/0007_saving_source_month.sql`](supabase/migrations/0007_saving_source_month.sql), and [`supabase/migrations/0008_note_types_and_dates.sql`](supabase/migrations/0008_note_types_and_dates.sql) in order to create all tables, indexes, and RLS policies.
3. *(Optional)* Run [`supabase/seed.sql`](supabase/seed.sql) to populate the default Bali wedding budget items, checklist, rundown, saving sources, and vendor directory.
4. Go to **Project Settings → API**, copy your **Project URL** and **`service_role` secret key** into `.env.local`.

### Option B: Local Supabase CLI (Docker)

If you want a completely local Postgres instance:

1. Install the [Supabase CLI](https://supabase.com/docs/guides/cli) and ensure Docker is running.
2. Initialize Supabase config (if `supabase/config.toml` does not exist yet):
   ```bash
   supabase init
   ```
   *(Skip overwriting `supabase/migrations` and `supabase/seed.sql` if prompted.)*
3. Start the local stack:
   ```bash
   supabase start
   ```
4. Apply the migration and seed data:
   ```bash
   supabase db reset
   ```
5. Copy the `API URL` and `service_role key` printed by `supabase start` (or `supabase status`) into `.env.local`:
   ```env
   SUPABASE_URL=http://127.0.0.1:54321
   SUPABASE_SERVICE_ROLE_KEY=<local-service-role-key>
   ```

---

## 4. Run Locally

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser:
1. You will be redirected to `/login`.
2. Enter the 6-digit `APP_PIN` configured in `.env.local` (default example: `123456`).

### Testing on Mobile via ngrok / Tunnel

If you expose your local dev server to an iPhone/Android device via ngrok:

```bash
ngrok http 3000
```

[`next.config.ts`](next.config.ts) already allows `*.ngrok-free.app`, `*.ngrok-free.dev`, `*.ngrok.io`, and `*.trycloudflare.com` in development (`allowedDevOrigins` + `experimental.serverActions.allowedOrigins`), so client JS hydration and Server Actions work on mobile over HTTPS tunnels. (Restart `npm run dev` if you pull config changes.)

> **Performance tip:** [`vercel.json`](vercel.json) is configured for `"regions": ["sin1"]` (Singapore) for low-latency access from Indonesia. For fastest local mobile testing, you can also run `npm run build && npm start` instead of `npm run dev`.

To test a production build locally:

```bash
npm run build
npm start
```

---

## 5. Run Tests & Checks

Run unit tests (calculation helpers in `lib/calc.ts`):

```bash
npm test
```

Run TypeScript type checking:

```bash
npm run typecheck
```

Run full production build verification:

```bash
npm run build
```

---

## Project Structure

```text
app/
  (app)/               # PIN-protected application routes & layouts
  login/               # Public PIN login route
  globals.css          # Theme tokens, dialog styles, responsive ledger table
components/            # Interactive client views, AppShell, Modal, ConfirmDialog
lib/
  actions.ts           # Server actions + Zod validation
  auth.ts              # PIN verification & HMAC cookie session helpers
  calc.ts              # Pure budget, guest, saving & countdown calculations
  calc.test.ts         # Node test runner unit tests
  db.ts                # Server-only Supabase client & query helpers
  format.ts            # IDR currency, Indonesian date, WA/IG link formatters
  types.ts             # Shared TypeScript domain interfaces
supabase/
  migrations/          # SQL schema & RLS lockdown
  seed.sql             # Default Bali wedding template data
proxy.ts               # Request-level session redirect guard
```
