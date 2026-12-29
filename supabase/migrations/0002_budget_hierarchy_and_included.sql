-- Custom budget sections (phases), mapped categories (sub-bagian), and included-in item bundling.

create table if not exists public.budget_phases (
  slug text primary key,
  label text not null,
  color text not null default '#243b32',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.budget_phases (slug, label, color, sort_order) values
  ('prewedding', 'Prewedding', '#9a5b3c', 1),
  ('adat', 'Prosesi Adat', '#9c7624', 2),
  ('resepsi', 'Resepsi & Pesta', '#243b32', 3)
on conflict (slug) do nothing;

-- Allow custom phases beyond the original 3 while keeping referential integrity.
alter table public.budget_items drop constraint if exists budget_items_phase_check;
alter table public.budget_items
  drop constraint if exists budget_items_phase_fkey,
  add constraint budget_items_phase_fkey
    foreign key (phase) references public.budget_phases (slug)
    on update cascade on delete restrict;

-- Mapped categories (Kategori / Sub-bagian) per section (phase).
create table if not exists public.budget_categories (
  id bigint generated always as identity primary key,
  phase text not null references public.budget_phases (slug) on update cascade on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (phase, name)
);
create index if not exists budget_categories_phase_idx on public.budget_categories (phase, sort_order, id);

insert into public.budget_categories (phase, name, sort_order)
select phase, section, min(sort_order)
from public.budget_items
group by phase, section
on conflict (phase, name) do nothing;

-- Optional parent item when an item is included in another package/venue item.
alter table public.budget_items
  add column if not exists included_in_id bigint references public.budget_items (id) on delete set null;

alter table public.budget_items
  drop constraint if exists budget_items_not_self_included_check,
  add constraint budget_items_not_self_included_check
    check (included_in_id is null or included_in_id <> id);

create index if not exists budget_items_included_idx on public.budget_items (included_in_id);

-- Lock down new tables to server-side service_role only (matching 0001_init.sql).
alter table public.budget_phases enable row level security;
alter table public.budget_categories enable row level security;

revoke all on table public.budget_phases from anon, authenticated;
revoke all on table public.budget_categories from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
