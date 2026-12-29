-- Add original Sanskrit / verse text field for Bhagavad Gita / Sloka quote
alter table public.invitation_config
  add column if not exists sloka_sanskrit text not null default '';
