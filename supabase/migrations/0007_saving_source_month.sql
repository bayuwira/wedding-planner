-- Allow optional target month (1..60) for one-time saving sources; NULL counts immediately toward Terkumpul
alter table public.saving_sources
  add column if not exists target_month_index integer null
    check (target_month_index is null or target_month_index between 1 and 60);
