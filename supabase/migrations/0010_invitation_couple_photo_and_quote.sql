-- Add Bhagavad Gita / Sloka verse source and optional shared couple portrait for Perkenalan Mempelai
alter table public.invitation_config
  add column if not exists sloka_source text not null default '',
  add column if not exists couple_image_url text not null default '';
