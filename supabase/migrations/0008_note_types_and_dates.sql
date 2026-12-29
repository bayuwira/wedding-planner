-- Add note_type ('text' | 'checklist' | 'qna') and optional note_date to note_items
alter table public.note_items
  add column if not exists note_type text not null default 'text'
    check (note_type in ('text', 'checklist', 'qna')),
  add column if not exists note_date date null;

update public.note_items
set note_type = 'checklist'
where is_checklist = true and note_type = 'text';
