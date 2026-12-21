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

-- =========================================================
-- PART 2: CONTACT MESSAGES AND REVIEWS
-- (Replaces Netlify Forms. Anyone can SEND; only the admin can READ.)
-- =========================================================

-- 8. Contact form messages
create table if not exists public.contact_messages (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 1 and 120),
  email       text not null check (char_length(email) between 3 and 200),
  interest    text not null default '' check (char_length(interest) <= 80),
  message     text not null check (char_length(message) between 1 and 5000),
  handled     boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.contact_messages enable row level security;

drop policy if exists "Anyone can send a message" on public.contact_messages;
create policy "Anyone can send a message" on public.contact_messages
  for insert to anon, authenticated
  with check (handled = false);

drop policy if exists "Admin reads messages" on public.contact_messages;
create policy "Admin reads messages" on public.contact_messages
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "Admin updates messages" on public.contact_messages;
create policy "Admin updates messages" on public.contact_messages
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admin deletes messages" on public.contact_messages;
create policy "Admin deletes messages" on public.contact_messages
  for delete to authenticated using ((select public.is_admin()));

revoke all on public.contact_messages from anon, authenticated;
grant insert (name, email, interest, message) on public.contact_messages to anon, authenticated;
grant select, delete on public.contact_messages to authenticated;
grant update (handled) on public.contact_messages to authenticated;

-- 9. Student reviews (shown on the site only after the admin approves them)
create table if not exists public.reviews (
  id          bigint generated always as identity primary key,
  rating      int  not null check (rating between 1 and 5),
  name        text not null check (char_length(name) between 1 and 60),
  country     text not null default '' check (char_length(country) <= 80),
  lesson      text not null default '' check (char_length(lesson) <= 80),
  review      text not null check (char_length(review) between 1 and 2000),
  consent     boolean not null check (consent = true),
  approved    boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.reviews enable row level security;

drop policy if exists "Anyone can send a review" on public.reviews;
create policy "Anyone can send a review" on public.reviews
  for insert to anon, authenticated
  with check (approved = false);

drop policy if exists "Everyone sees approved reviews" on public.reviews;
create policy "Everyone sees approved reviews" on public.reviews
  for select to anon
  using (approved = true);

drop policy if exists "Logged-in users see approved reviews, admin sees all" on public.reviews;
create policy "Logged-in users see approved reviews, admin sees all" on public.reviews
  for select to authenticated
  using (approved = true or (select public.is_admin()));

drop policy if exists "Admin updates reviews" on public.reviews;
create policy "Admin updates reviews" on public.reviews
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Admin deletes reviews" on public.reviews;
create policy "Admin deletes reviews" on public.reviews
  for delete to authenticated using ((select public.is_admin()));

revoke all on public.reviews from anon, authenticated;
grant insert (rating, name, country, lesson, review, consent) on public.reviews to anon, authenticated;
grant select (id, rating, name, country, lesson, review, approved, created_at) on public.reviews to anon, authenticated;
grant delete on public.reviews to authenticated;
grant update (approved) on public.reviews to authenticated;

-- =========================================================
-- PART 3: LESSON PACKAGES AND LESSONS
-- The admin records packages and lessons; each student can
-- only SEE their own. Students cannot change anything here.
-- =========================================================

-- 10. Packages a student has bought (e.g. "10 x 60-min Business English")
create table if not exists public.packages (
  id            bigint generated always as identity primary key,
  student_id    uuid not null references public.students(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  lessons_total int  not null check (lessons_total between 1 and 500),
  purchased_on  date not null default current_date,
  note          text not null default '' check (char_length(note) <= 500),
  created_at    timestamptz not null default now()
);
create index if not exists packages_student_idx on public.packages(student_id);

-- 11. Individual lessons
--  status: upcoming | completed | cancelled | no_show
--  "completed" and "no_show" use up a lesson from the package; "cancelled" does not.
create table if not exists public.lessons (
  id          bigint generated always as identity primary key,
  student_id  uuid not null references public.students(id) on delete cascade,
  package_id  bigint references public.packages(id) on delete set null,
  starts_at   timestamptz not null,
  minutes     int not null default 60 check (minutes between 10 and 240),
  status      text not null default 'upcoming' check (status in ('upcoming','completed','cancelled','no_show')),
  topic       text not null default '' check (char_length(topic) <= 200),
  note        text not null default '' check (char_length(note) <= 2000),
  created_at  timestamptz not null default now()
);
create index if not exists lessons_student_idx on public.lessons(student_id, starts_at);

alter table public.packages enable row level security;
alter table public.lessons  enable row level security;

drop policy if exists "Students see own packages" on public.packages;
create policy "Students see own packages" on public.packages
  for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Admin manages packages" on public.packages;
create policy "Admin manages packages" on public.packages
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Students see own lessons" on public.lessons;
create policy "Students see own lessons" on public.lessons
  for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Admin manages lessons" on public.lessons;
create policy "Admin manages lessons" on public.lessons
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.packages, public.lessons from anon, authenticated;
grant select, insert, update, delete on public.packages, public.lessons to authenticated;

-- =========================================================
-- PART 4: SECURITY TIDY-UP (from the December 2026 check)
-- Trigger functions run with extra rights, so nobody should be
-- able to call them directly through the website's API.
-- =========================================================
revoke all on function public.handle_new_student() from public, anon, authenticated;
revoke all on function public.handle_student_email_change() from public, anon, authenticated;
