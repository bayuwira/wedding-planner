-- Split parent fields into child order, father, and mother for cleaner couple cards
alter table public.invitation_config
  add column if not exists partner_a_child_order text not null default '',
  add column if not exists partner_a_father text not null default '',
  add column if not exists partner_a_mother text not null default '',
  add column if not exists partner_b_child_order text not null default '',
  add column if not exists partner_b_father text not null default '',
  add column if not exists partner_b_mother text not null default '';
