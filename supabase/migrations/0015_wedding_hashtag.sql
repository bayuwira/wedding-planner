-- Optional wedding hashtag shown in Gallery and Closing Footer
alter table public.invitation_config
  add column if not exists wedding_hashtag text not null default '';
