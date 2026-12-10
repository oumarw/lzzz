-- StudyMate AI — initial schema. Apply with `supabase db push` or the SQL editor.
-- Every table is protected by row-level security: a student only sees their own rows.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  university text,          -- e.g. Université de Nouakchott
  field_of_study text,
  preferred_language text not null default 'fr' check (preferred_language in ('fr', 'ar', 'en')),
  created_at timestamptz not null default now()
);

create table if not exists public.summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  source_text text not null,
  summary text not null,
  key_points jsonb not null default '[]',
  key_terms jsonb not null default '[]',
  language text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  questions jsonb not null,          -- [{ question, options[4], correctIndex, explanation }]
  difficulty text,
  language text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  answers jsonb not null,            -- chosen option index per question
  score_correct int not null,
  score_total int not null,
  created_at timestamptz not null default now()
);

create table if not exists public.tutor_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject text,
  messages jsonb not null default '[]',   -- [{ role, content }]
  language text not null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Lightweight feed used by the dashboard (src/services/repository.ts → SupabaseRepository).
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('summary', 'tutor', 'quiz')),
  title text not null,
  score_correct int,
  score_total int,
  created_at timestamptz not null default now()
);

create index if not exists activities_user_created on public.activities (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['summaries', 'quizzes', 'quiz_attempts', 'tutor_conversations', 'activities'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

-- Create a profile row automatically when a student signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
