-- Application templates: a call's own format, filled from the artist's data.
-- Re-runnable. See docs/superpowers/specs/2026-12-08-application-templates-design.md

-- Personal and ID data a call's form asks for (DNI, birth date, address, phones). Only its owner reads it; never public,
-- never sent to a model.
create table if not exists arte_private (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz default now()
);
alter table arte_private enable row level security;
drop policy if exists "arte_private own row" on arte_private;
create policy "arte_private own row" on arte_private for all using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on arte_private from anon, authenticated;   -- Supabase default privileges also grant truncate
grant select, insert, update, delete on arte_private to authenticated;
grant all on arte_private to service_role;

-- CV: postgraduate studies, courses/workshops/clinics and projects; an end year next to the start year
alter table arte_cv_items add column if not exists until text;
alter table arte_cv_items drop constraint if exists arte_cv_items_kind_check;
alter table arte_cv_items add constraint arte_cv_items_kind_check
  check (kind in ('education','postgrad','course','solo','group','prize','grant','residency','collection','press','project'));

-- The call's format as read from its instructions, and what the artist chose and wrote for it
alter table arte_applications add column if not exists template jsonb;
alter table arte_applications add column if not exists answers jsonb not null default '{}';
