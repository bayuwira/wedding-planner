-- Toggle to randomly pick the Cover & Hero photo from cover + gallery images
alter table public.invitation_config
  add column if not exists randomize_cover boolean not null default false;
