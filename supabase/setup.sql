-- =========================================================
-- AVEN ENGLISH – STUDENT ACCOUNTS (stage 1)
-- Run this ONCE in Supabase: SQL Editor -> New query -> paste -> Run.
-- It is safe to run again; it won't delete anything.
-- =========================================================

-- 1. The students table: one row per student account.
create table if not exists public.students (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  email       text not null default '',
  whatsapp    text not null default '',
  country     text not null default '',
  level       text not null default 'Not sure',
  goal        text not null default 'Everyday conversation',
  for_child   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- 2. Lock the table: nobody can read or change anything
--    unless a rule below allows it (Row Level Security).
alter table public.students enable row level security;

-- 3. Who is the admin? Only Nozizwe's confirmed email.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = 'nozizwe@avenenglish.com'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 4. Rules: a student sees and edits ONLY their own row.
--    The admin can see every row.
drop policy if exists "Students read own row" on public.students;
create policy "Students read own row" on public.students
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Students update own row" on public.students;
create policy "Students update own row" on public.students
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 5. Website access: logged-in users only, and students can only
--    change these specific fields (not their email or sign-up date).
revoke all on public.students from anon, authenticated;
grant select on public.students to authenticated;
grant update (full_name, whatsapp, country, level, goal, for_child)
  on public.students to authenticated;

-- 6. When someone registers, create their student row automatically
--    from the details they typed on the Register page.
create or replace function public.handle_new_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.students (id, email, full_name, whatsapp, country, level, goal, for_child)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(m->>'full_name', ''), 120),
    left(coalesce(m->>'whatsapp', ''), 40),
    left(coalesce(m->>'country', ''), 80),
    left(coalesce(nullif(m->>'level', ''), 'Not sure'), 60),
    left(coalesce(nullif(m->>'goal', ''), 'Everyday conversation'), 60),
    coalesce((m->>'for_child')::boolean, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_student();

-- 7. Keep the email in the students table in step if a student changes it.
create or replace function public.handle_student_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.students set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_student_email_change();
