-- Allow saving_sources to be either monthly recurring ('monthly') or one-time ('once', e.g. THR / Bonus)
alter table public.saving_sources
  add column if not exists frequency text not null default 'monthly'
    check (frequency in ('monthly', 'once'));
