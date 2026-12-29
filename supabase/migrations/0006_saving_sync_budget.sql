-- Automatically sync Target Dana (/tabungan) with total estimated budget (/anggaran) by default
alter table public.settings
  add column if not exists saving_sync_budget boolean not null default true;
