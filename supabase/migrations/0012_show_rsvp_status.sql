-- Option to hide/show public attendance badges (Hadir / Tidak Hadir) on the invitation wishes wall
alter table public.invitation_config
  add column if not exists show_rsvp_status boolean not null default false;
