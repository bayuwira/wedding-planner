-- Wedding Planner Bali: Lean single-couple schema (server-side PIN gate + service_role access)
-- All money values are exact IDR (bigint, no decimal drift).

create table public.settings (
  id integer primary key check (id = 1),
  couple_name text not null default 'Bayu & Kresna',
  wedding_date date not null default '2027-04-01',
  location text not null default 'Bali',
  adat_option text not null default 'paket' check (adat_option in ('paket', 'detail')),
  saving_target bigint not null default 150000000 check (saving_target >= 0),
  saving_initial bigint not null default 0 check (saving_initial >= 0),
  saving_start_month text not null default '2026-05',
  saving_duration_months integer not null default 12 check (saving_duration_months between 1 and 60),
  partner_a_name text not null default 'Bayu',
  partner_b_name text not null default 'Kresna',
  updated_at timestamptz not null default now()
);

create table public.budget_items (
  id bigint generated always as identity primary key,
  phase text not null check (phase in ('prewedding', 'adat', 'resepsi')),
  option_group text not null default 'all' check (option_group in ('all', 'paket', 'detail')),
  section text not null default 'Umum',
  name text not null,
  unit_price bigint not null default 0 check (unit_price >= 0),
  qty integer not null default 1 check (qty >= 0),
  estimated_amount bigint generated always as (unit_price * qty) stored,
  actual_amount bigint not null default 0 check (actual_amount >= 0),
  status text not null default 'belum' check (status in ('belum', 'dp', 'lunas')),
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index budget_items_phase_idx on public.budget_items (phase, option_group, sort_order);

create table public.vendor_payments (
  id bigint generated always as identity primary key,
  vendor_name text not null,
  category text not null default '',
  total_amount bigint not null default 0 check (total_amount >= 0),
  paid_amount bigint not null default 0 check (paid_amount >= 0),
  remaining_amount bigint generated always as (greatest(0, total_amount - paid_amount)) stored,
  status text not null default 'belum' check (status in ('belum', 'dp', 'lunas')),
  deadline date,
  account_note text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vendor_payments_status_idx on public.vendor_payments (status, deadline);

create table public.guests (
  id bigint generated always as identity primary key,
  name text not null,
  phone text not null default '',
  group_name text not null default 'Keluarga',
  address text not null default '',
  invited boolean not null default false,
  rsvp_status text not null default 'belum' check (rsvp_status in ('belum', 'hadir', 'tidak')),
  pax integer not null default 1 check (pax >= 1),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index guests_rsvp_idx on public.guests (rsvp_status, group_name);

create table public.checklist_items (
  id bigint generated always as identity primary key,
  timeframe text not null default '',
  title text not null,
  done boolean not null default false,
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checklist_items_sort_idx on public.checklist_items (done, sort_order);

create table public.saving_sources (
  id bigint generated always as identity primary key,
  name text not null,
  partner_a_amount bigint not null default 0 check (partner_a_amount >= 0),
  partner_b_amount bigint not null default 0 check (partner_b_amount >= 0),
  notes text not null default '',
  sort_order integer not null default 0
);

create table public.saving_entries (
  id bigint generated always as identity primary key,
  month_index integer not null unique check (month_index between 1 and 60),
  month_label text not null,
  year integer not null,
  actual_amount bigint not null default 0 check (actual_amount >= 0),
  notes text not null default '',
  updated_at timestamptz not null default now()
);

create table public.rundown_items (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('ngidih', 'hari_h', 'pic')),
  time_slot text not null default '',
  activity text not null,
  pic text not null default '',
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rundown_items_event_idx on public.rundown_items (event_type, sort_order);

create table public.vendors (
  id bigint generated always as identity primary key,
  category text not null default 'Lainnya',
  name text not null,
  phone text not null default '',
  instagram text not null default '',
  notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index vendors_category_idx on public.vendors (category, sort_order);

-- Lock down all tables: only server-side service_role (after PIN cookie check) may access.
alter table public.settings enable row level security;
alter table public.budget_items enable row level security;
alter table public.vendor_payments enable row level security;
alter table public.guests enable row level security;
alter table public.checklist_items enable row level security;
alter table public.saving_sources enable row level security;
alter table public.saving_entries enable row level security;
alter table public.rundown_items enable row level security;
alter table public.vendors enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

insert into public.settings (id) values (1) on conflict (id) do nothing;
