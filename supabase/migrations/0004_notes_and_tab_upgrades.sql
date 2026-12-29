-- Freestyle sectioned notes (/catatan), custom rundown tabs + PIC phones, and guest WA invite template.

-- 1. Freestyle notes & checklists grouped by section
create table if not exists public.note_sections (
  slug text primary key,
  label text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.note_sections (slug, label, sort_order) values
  ('emergency', 'Daftar Darurat (Emergency)', 1),
  ('perlengkapan', 'Perlengkapan & Checklist', 2),
  ('catatan', 'Catatan Umum', 3)
on conflict (slug) do nothing;

create table if not exists public.note_items (
  id bigint generated always as identity primary key,
  section_slug text not null references public.note_sections (slug) on update cascade on delete cascade,
  title text not null,
  content text not null default '',
  is_checklist boolean not null default false,
  done boolean not null default false,
  pinned boolean not null default false,
  phone text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists note_items_section_idx
  on public.note_items (section_slug, pinned desc, sort_order asc, id asc);

-- 2. Custom rundown event tabs + PIC phone contact
create table if not exists public.rundown_tabs (
  slug text primary key,
  label text not null,
  is_pic boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.rundown_tabs (slug, label, is_pic, sort_order) values
  ('ngidih', 'Ngidih / Melamar', false, 1),
  ('hari_h', 'Hari H', false, 2),
  ('pic', 'PIC Tugas', true, 3)
on conflict (slug) do nothing;

alter table public.rundown_items drop constraint if exists rundown_items_event_type_check;
alter table public.rundown_items
  drop constraint if exists rundown_items_event_type_fkey,
  add constraint rundown_items_event_type_fkey
    foreign key (event_type) references public.rundown_tabs (slug)
    on update cascade on delete cascade;

alter table public.rundown_items
  add column if not exists phone text not null default '';

-- 3. Guest WA invitation template on settings
alter table public.settings
  add column if not exists wa_invite_template text not null
    default 'Om Swastyastu {nama}, kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara pernikahan kami ({pasangan}) pada {tanggal} di {lokasi}. Mohon konfirmasi kehadirannya. Terima kasih.';

-- Lock down new tables to server-side service_role only
alter table public.note_sections enable row level security;
alter table public.note_items enable row level security;
alter table public.rundown_tabs enable row level security;

revoke all on table public.note_sections from anon, authenticated;
revoke all on table public.note_items from anon, authenticated;
revoke all on table public.rundown_tabs from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
