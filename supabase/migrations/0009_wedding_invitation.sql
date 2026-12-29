-- Digital Wedding Invitation schema (shared Supabase project, server-side service_role access)

-- 1. Extend guests with personalized invite_code, max_pax cap, and public RSVP timestamp
alter table public.guests
  add column if not exists invite_code text null,
  add column if not exists max_pax integer not null default 2,
  add column if not exists rsvp_updated_at timestamptz null;

alter table public.guests
  drop constraint if exists guests_max_pax_check,
  add constraint guests_max_pax_check check (max_pax >= 1);

create unique index if not exists guests_invite_code_uidx
  on public.guests (lower(invite_code))
  where invite_code is not null;

-- 2. Single-row dynamic configuration for wedding-invitation
create table if not exists public.invitation_config (
  id integer primary key check (id = 1),
  invitation_base_url text not null default '',
  is_published boolean not null default true,
  enable_rsvp boolean not null default true,
  enable_wishes boolean not null default true,
  rsvp_deadline date null,
  rsvp_whatsapp text not null default '',

  -- Bilingual texts (Indonesian primary + optional English fallback to ID)
  hero_subtitle_id text not null default 'Pawiwahan & Resepsi Pernikahan',
  hero_subtitle_en text not null default 'The Wedding Celebration',
  opening_title_id text not null default 'Om Swastyastu',
  opening_title_en text not null default 'Om Swastyastu',
  opening_body_id text not null default 'Atas Asung Kertha Wara Nugraha Ida Sang Hyang Widhi Wasa / Tuhan Yang Maha Esa, kami bermaksud mengundang Bapak/Ibu/Saudara/i pada upacara pernikahan kami.',
  opening_body_en text not null default 'By the grace of God Almighty, we joyfully invite you to share in the celebration of our wedding ceremony.',
  sloka_id text not null default '',
  sloka_en text not null default '',
  closing_message_id text not null default 'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu. Om Shanti, Shanti, Shanti, Om.',
  closing_message_en text not null default 'It is an honor and a joy for us to welcome your presence and heartfelt blessings on our special day.',

  -- Couple & Balinese family details
  partner_a_full_name text not null default '',
  partner_a_parents text not null default '',
  partner_a_origin text not null default '',
  partner_a_instagram text not null default '',
  partner_b_full_name text not null default '',
  partner_b_parents text not null default '',
  partner_b_origin text not null default '',
  partner_b_instagram text not null default '',

  -- Primary time & venue fallback (used if events array is empty)
  main_time_label text not null default '10.00 WITA - Selesai',
  main_venue_name text not null default '',
  main_venue_address text not null default '',
  main_maps_url text not null default '',
  main_maps_embed_url text not null default '',

  -- Structured sections
  events jsonb not null default '[]'::jsonb,
  gallery_images jsonb not null default '[]'::jsonb,
  gift_accounts jsonb not null default '[]'::jsonb,
  stories jsonb not null default '[]'::jsonb,

  -- Physical gift & media URLs
  gift_address text not null default '',
  cover_image_url text not null default '',
  partner_a_image_url text not null default '',
  partner_b_image_url text not null default '',
  video_url text not null default '',
  live_stream_url text not null default '',
  bgm_url text not null default '',

  updated_at timestamptz not null default now()
);

insert into public.invitation_config (id) values (1) on conflict (id) do nothing;

-- 3. Public guestbook / wishes wall
create table if not exists public.wishes (
  id bigint generated always as identity primary key,
  guest_id bigint null references public.guests (id) on delete set null,
  sender_name text not null,
  message text not null,
  attendance_snapshot text null check (attendance_snapshot in ('hadir', 'tidak')),
  is_visible boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists wishes_visible_created_idx
  on public.wishes (is_visible, created_at desc, id desc);

-- Lock down new tables: only server-side service_role may access.
alter table public.invitation_config enable row level security;
alter table public.wishes enable row level security;

revoke all on table public.invitation_config from anon, authenticated;
revoke all on table public.wishes from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 4. Public read-only Storage bucket for pre-compressed WebP photos & MP3 audio
-- Uploads/updates/deletes are performed strictly via server-side service_role.
insert into storage.buckets (id, name, public)
values ('invitation-assets', 'invitation-assets', true)
on conflict (id) do update set public = true;
