-- ARL database setup. Paste ALL of this into Supabase -> SQL Editor -> New query, then tap Run.
-- Safe to run again later (for example after updating the site).

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  role text not null default 'reader',
  created_at timestamptz default now()
);
alter table public.profiles add column if not exists avatar_url text;

create table if not exists public.settings (
  id int primary key default 1,
  data jsonb not null default '{}'::jsonb
);
create table if not exists public.books (
  id text primary key,
  title text not null,
  subtitle text, genre text, status text default 'writing', synopsis text,
  cover_url text, c1 text, c2 text,
  position int default 0,
  updated_at timestamptz default now()
);
alter table public.books add column if not exists tags text;

create table if not exists public.chapters (
  id bigserial primary key,
  book_id text not null references public.books on delete cascade,
  position int not null,
  title text, body text
);
alter table public.chapters add column if not exists uid text;
alter table public.chapters add column if not exists published boolean default true;
alter table public.chapters add column if not exists date date;

create table if not exists public.progress (
  user_id uuid references auth.users on delete cascade,
  book_id text references public.books on delete cascade,
  chapter int, frac real, percent real,
  updated_at timestamptz default now(),
  primary key (user_id, book_id)
);
create table if not exists public.votes (
  user_id uuid references auth.users on delete cascade,
  book_id text references public.books on delete cascade,
  chapter_uid text,
  primary key (user_id, book_id, chapter_uid)
);
create table if not exists public.comments (
  id bigserial primary key,
  book_id text references public.books on delete cascade,
  chapter_uid text,
  user_id uuid references auth.users on delete cascade,
  name text, avatar_url text,
  body text check (char_length(body) between 1 and 2000),
  created_at timestamptz default now()
);

-- who counts as an author
create or replace function public.is_author() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'author')
$$;

-- every new sign-up gets a reader profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- security rules
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.books    enable row level security;
alter table public.chapters enable row level security;
alter table public.progress enable row level security;
alter table public.votes    enable row level security;
alter table public.comments enable row level security;

-- people can change their own name and picture, nothing else (not their role)
revoke update on public.profiles from anon, authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (id = auth.uid());
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "anyone reads settings" on public.settings;
create policy "anyone reads settings" on public.settings for select using (true);
drop policy if exists "authors write settings" on public.settings;
create policy "authors write settings" on public.settings for all using (public.is_author()) with check (public.is_author());

drop policy if exists "anyone reads books" on public.books;
create policy "anyone reads books" on public.books for select using (true);
drop policy if exists "authors write books" on public.books;
create policy "authors write books" on public.books for all using (public.is_author()) with check (public.is_author());

-- readers only see published parts, the author sees drafts too
drop policy if exists "anyone reads chapters" on public.chapters;
create policy "anyone reads chapters" on public.chapters for select using (coalesce(published, true) or public.is_author());
drop policy if exists "authors write chapters" on public.chapters;
create policy "authors write chapters" on public.chapters for all using (public.is_author()) with check (public.is_author());

drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "anyone sees votes" on public.votes;
create policy "anyone sees votes" on public.votes for select using (true);
drop policy if exists "vote as yourself" on public.votes;
create policy "vote as yourself" on public.votes for insert with check (user_id = auth.uid());
drop policy if exists "remove own vote" on public.votes;
create policy "remove own vote" on public.votes for delete using (user_id = auth.uid());

drop policy if exists "anyone reads comments" on public.comments;
create policy "anyone reads comments" on public.comments for select using (true);
drop policy if exists "comment as yourself" on public.comments;
create policy "comment as yourself" on public.comments for insert with check (user_id = auth.uid());
drop policy if exists "delete own comments" on public.comments;
create policy "delete own comments" on public.comments for delete using (user_id = auth.uid() or public.is_author());

-- image storage: book covers and profile pictures
insert into storage.buckets (id, name, public) values ('covers', 'covers', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;
drop policy if exists "covers are public" on storage.objects;
create policy "covers are public" on storage.objects for select using (bucket_id in ('covers', 'avatars'));
drop policy if exists "authors upload covers" on storage.objects;
create policy "authors upload covers" on storage.objects for insert with check (bucket_id = 'covers' and public.is_author());
drop policy if exists "authors replace covers" on storage.objects;
create policy "authors replace covers" on storage.objects for update using (bucket_id = 'covers' and public.is_author());
drop policy if exists "upload own avatar" on storage.objects;
create policy "upload own avatar" on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "replace own avatar" on storage.objects;
create policy "replace own avatar" on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- starting content
insert into public.settings (id, data) values (1,
  '{"name":"ARL","author":"Alexander Rodriguez Luna","coverByline":"ARL","genres":["Action Thriller","Fantasy","Sci-fi","Horror","Mystery","Romance"],"shelfSize":6}')
on conflict (id) do nothing;
insert into public.books (id, title, subtitle, genre, status, c1, c2, position)
values ('the-saviour', 'The Saviour', 'Book One', 'Action Thriller', 'writing', '#0f47af', '#061a45', 0)
on conflict (id) do nothing;

-- ============================================================
-- AFTER Alexander creates his account on the site, run ONLY this
-- line (with his email) to make him the author:
--
-- update public.profiles set role = 'author'
--   where id = (select id from auth.users where email = 'HIS-EMAIL@example.com');
-- ============================================================
