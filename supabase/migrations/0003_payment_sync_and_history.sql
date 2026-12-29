-- Link vendor_payments <-> budget_items and store payment history log.

alter table public.vendor_payments
  add column if not exists budget_item_id bigint references public.budget_items (id) on delete set null;

create unique index if not exists vendor_payments_budget_item_uidx
  on public.vendor_payments (budget_item_id)
  where budget_item_id is not null;

create table if not exists public.payment_history (
  id bigint generated always as identity primary key,
  vendor_payment_id bigint not null references public.vendor_payments (id) on delete cascade,
  budget_item_id bigint references public.budget_items (id) on delete set null,
  amount bigint not null default 0 check (amount >= 0),
  status_after text not null check (status_after in ('belum', 'dp', 'lunas')),
  source text not null default 'pembayaran' check (source in ('pembayaran', 'anggaran')),
  notes text not null default '',
  paid_at timestamptz not null default now()
);

create index if not exists payment_history_vendor_idx
  on public.payment_history (vendor_payment_id, paid_at desc);

alter table public.payment_history enable row level security;
revoke all on table public.payment_history from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
