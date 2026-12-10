-- StudyMate AI — reopen saved work + AI usage limits.

-- Each dashboard activity points at the full item (summaries / quizzes / tutor_conversations).
alter table public.activities add column if not exists ref_id uuid;

-- Daily AI usage counter, written only by the study-ai Edge Function (service role).
-- key = user id for signed-in students, 'ip:<address>' for guests.
create table if not exists public.ai_usage (
  key text not null,
  day date not null default current_date,
  count int not null default 0,
  primary key (key, day)
);
alter table public.ai_usage enable row level security;  -- no policies: invisible to students

-- Atomically count one request and say whether it is within the limit.
create or replace function public.use_ai_quota(p_key text, p_limit int) returns boolean
language sql security definer set search_path = public as $$
  insert into public.ai_usage as u (key, day, count) values (p_key, current_date, 1)
  on conflict (key, day) do update set count = u.count + 1
  returning count <= p_limit;
$$;
revoke all on function public.use_ai_quota(text, int) from public, anon, authenticated;
