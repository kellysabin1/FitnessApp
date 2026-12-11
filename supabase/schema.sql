-- rep. — accounts, friends, challenges
-- Run this once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to re-run: it only creates things that don't exist yet.

create extension if not exists citext;

-- ───────────────────────── Profiles ─────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username citext unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 40),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profiles readable by signed-in users" on public.profiles;
create policy "profiles readable by signed-in users" on public.profiles
  for select to authenticated using (true);
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles
  for insert to authenticated with check (id = auth.uid());
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- v3: per-person AI coach access. Only the owner can switch it on (Supabase dashboard → Table editor →
-- profiles → coach_enabled, or the SQL at the bottom of this file). Users can't change it themselves:
-- they may only write their id, username and display name (column-level privileges below).
alter table public.profiles add column if not exists coach_enabled boolean not null default false;
revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, username, display_name) on public.profiles to authenticated;
grant update (id, username, display_name) on public.profiles to authenticated;

-- ───────────────────────── Friends ─────────────────────────
create table if not exists public.friendships (
  requester uuid not null references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
-- one friendship per pair, whichever direction it was sent
create unique index if not exists friendships_pair on public.friendships
  (least(requester, addressee), greatest(requester, addressee));
alter table public.friendships enable row level security;

drop policy if exists "see own friendships" on public.friendships;
create policy "see own friendships" on public.friendships
  for select to authenticated using (auth.uid() in (requester, addressee));
drop policy if exists "send friend request" on public.friendships;
create policy "send friend request" on public.friendships
  for insert to authenticated with check (requester = auth.uid() and status = 'pending');
drop policy if exists "accept friend request" on public.friendships;
create policy "accept friend request" on public.friendships
  for update to authenticated using (addressee = auth.uid()) with check (addressee = auth.uid());
drop policy if exists "remove friendship" on public.friendships;
create policy "remove friendship" on public.friendships
  for delete to authenticated using (auth.uid() in (requester, addressee));

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  );
$$;

-- ───────────────────────── Challenges ─────────────────────────
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_by uuid not null references public.profiles (id) on delete cascade,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  invite_code text unique not null default upper(substr(md5(random()::text), 1, 6)),
  score_workouts boolean not null default true,
  score_steps boolean not null default true,
  score_streaks boolean not null default true,
  score_plan boolean not null default true,
  step_goal integer not null default 8000 check (step_goal between 1000 and 50000),
  -- shared plan: [{ "title": "Glutes & hamstrings", "exercises": ["Hip Thrust", ...] }, ...]
  plan jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.challenges enable row level security;

-- v2: challenge type.
--   'any'  = every workout members log counts (a plan, if any, earns bonus points)
--   'plan' = only workouts from the group plan count
alter table public.challenges add column if not exists mode text not null default 'any';
do $$ begin
  alter table public.challenges add constraint challenges_mode_check check (mode in ('any', 'plan'));
exception when duplicate_object then null; end $$;

-- v5: up to 3 daily tasks per challenge, e.g. ["Drink 3 L water", "Stretch 10 min"]
alter table public.challenges add column if not exists tasks jsonb not null default '[]'::jsonb;
do $$ begin
  alter table public.challenges add constraint challenges_tasks_max3
    check (jsonb_typeof(tasks) = 'array' and jsonb_array_length(tasks) <= 3);
exception when duplicate_object then null; end $$;

-- v4: optional goal / house rules written by the creator
alter table public.challenges add column if not exists description text;
do $$ begin
  alter table public.challenges add constraint challenges_description_len check (char_length(description) <= 500);
exception when duplicate_object then null; end $$;

create table if not exists public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
alter table public.challenge_members enable row level security;

create or replace function public.is_member(ch uuid, u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from challenge_members where challenge_id = ch and user_id = u);
$$;

-- true when two people are in at least one challenge together
create or replace function public.share_challenge(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from challenge_members m1
    join challenge_members m2 on m1.challenge_id = m2.challenge_id
    where m1.user_id = a and m2.user_id = b
  );
$$;

-- true when `viewer` and `owner` share a challenge that was running on day `d`
-- (challenge-mates only see each other's workouts/steps from inside the challenge dates)
create or replace function public.shared_on_day(viewer uuid, owner uuid, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from challenge_members m1
    join challenge_members m2 on m1.challenge_id = m2.challenge_id
    join challenges c on c.id = m1.challenge_id
    where m1.user_id = viewer and m2.user_id = owner
      and d between c.starts_on and c.ends_on
      -- v10: nothing from before the owner joined (one day of slack for time zones); the creator
      -- joined when the challenge was made, so for them the challenge's own dates apply
      and (c.created_by = owner or d >= (m2.joined_at - interval '1 day')::date)
  );
$$;

drop policy if exists "members see challenge" on public.challenges;
create policy "members see challenge" on public.challenges
  for select to authenticated using (public.is_member(id));
-- v10: challenges can't be edited after creation (moving the dates would expose members' older workouts)
drop policy if exists "creator edits challenge" on public.challenges;
revoke update on public.challenges from anon, authenticated;
drop policy if exists "creator deletes challenge" on public.challenges;
create policy "creator deletes challenge" on public.challenges
  for delete to authenticated using (created_by = auth.uid());

drop policy if exists "members see members" on public.challenge_members;
create policy "members see members" on public.challenge_members
  for select to authenticated using (public.is_member(challenge_id));
drop policy if exists "leave challenge" on public.challenge_members;
create policy "leave challenge" on public.challenge_members
  for delete to authenticated using (user_id = auth.uid());
-- joining/adding goes through the functions below

drop function if exists public.create_challenge(text, date, date, boolean, boolean, boolean, boolean, integer, jsonb);
drop function if exists public.create_challenge(text, date, date, boolean, boolean, boolean, boolean, integer, jsonb, text);
drop function if exists public.create_challenge(text, date, date, boolean, boolean, boolean, boolean, integer, jsonb, text, text);
create or replace function public.create_challenge(
  p_name text, p_starts_on date, p_ends_on date,
  p_score_workouts boolean, p_score_steps boolean, p_score_streaks boolean, p_score_plan boolean,
  p_step_goal integer, p_plan jsonb, p_mode text default 'any', p_description text default null,
  p_tasks jsonb default '[]'::jsonb
) returns public.challenges
language plpgsql security definer set search_path = public as $$
declare c challenges; v_tasks jsonb;
begin
  -- daily tasks: up to 3 non-empty strings of at most 60 characters, trimmed
  select coalesce(jsonb_agg(trim(t)), '[]'::jsonb) into v_tasks
  from jsonb_array_elements_text(coalesce(p_tasks, '[]'::jsonb)) t
  where trim(t) <> '';
  if jsonb_array_length(v_tasks) > 6 then raise exception 'Up to 6 daily tasks per challenge'; end if;
  if exists (select 1 from jsonb_array_elements_text(v_tasks) t where char_length(t) > 60) then
    raise exception 'Keep each daily task under 60 characters';
  end if;
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_mode = 'plan' and jsonb_array_length(coalesce(p_plan, '[]'::jsonb)) = 0 then
    raise exception 'A plan-only challenge needs at least one plan workout';
  end if;
  insert into challenges (name, created_by, starts_on, ends_on, score_workouts, score_steps,
                          score_streaks, score_plan, step_goal, plan, mode, description, tasks)
  values (p_name, auth.uid(), p_starts_on, p_ends_on, p_score_workouts, p_score_steps,
          -- in plan-only challenges the plan *is* the workout score, so no separate bonus
          p_score_streaks, p_score_plan and p_mode <> 'plan', p_step_goal, coalesce(p_plan, '[]'::jsonb), p_mode,
          nullif(trim(p_description), ''), v_tasks)
  returning * into c;
  insert into challenge_members (challenge_id, user_id) values (c.id, auth.uid());
  insert into activity (challenge_id, user_id, kind, payload) values (c.id, auth.uid(), 'created', '{}'::jsonb);
  return c;
end $$;

create or replace function public.join_challenge(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare ch uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  -- v10: at most 10 wrong codes an hour, so codes can't be guessed. A wrong code returns null (an error
  -- would undo the record of the failed try).
  if (select count(*) from join_failures where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many wrong codes — try again in an hour';
  end if;
  select id into ch from challenges where invite_code = upper(trim(p_code));
  if ch is null then
    insert into join_failures (user_id) values (auth.uid());
    return null;
  end if;
  if not exists (select 1 from challenge_members where challenge_id = ch and user_id = auth.uid()) then
    insert into challenge_members (challenge_id, user_id) values (ch, auth.uid());
    insert into activity (challenge_id, user_id, kind, payload) values (ch, auth.uid(), 'joined', '{}'::jsonb);
  end if;
  -- joining by code also answers any invite to this challenge (v9)
  delete from challenge_invites where challenge_id = ch and user_id = auth.uid();
  return ch;
end $$;

-- v9: friends are never added to a challenge directly any more (that shared their workouts without
-- their say-so). Members invite them instead; see "Challenge invites" at the bottom of this file.
drop function if exists public.add_friend_to_challenge(uuid, uuid);

-- ───────────────────────── Synced data ─────────────────────────
create table if not exists public.workouts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  id text not null,                         -- the phone's workout id
  title text not null default 'Workout',
  started_at timestamptz not null,
  finished_at timestamptz not null,
  local_day date not null,                  -- the day it happened in the user's own timezone
  duration_min integer not null default 0,
  sets_done integer not null default 0,
  volume_kg numeric not null default 0,
  plan_item text,                           -- title of the group-plan workout it completed, if any
  exercises jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists workouts_user_day on public.workouts (user_id, local_day);
alter table public.workouts enable row level security;

drop policy if exists "see own or challenge-mates workouts" on public.workouts;
create policy "see own or challenge-mates workouts" on public.workouts
  for select to authenticated using (user_id = auth.uid() or public.shared_on_day(auth.uid(), user_id, local_day));
drop policy if exists "write own workouts" on public.workouts;
create policy "write own workouts" on public.workouts
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.daily_steps (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  steps integer not null check (steps between 0 and 200000),
  source text not null default 'manual',
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.daily_steps enable row level security;

drop policy if exists "see own or challenge-mates steps" on public.daily_steps;
create policy "see own or challenge-mates steps" on public.daily_steps
  for select to authenticated using (user_id = auth.uid() or public.shared_on_day(auth.uid(), user_id, day));
drop policy if exists "write own steps" on public.daily_steps;
create policy "write own steps" on public.daily_steps
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────────────────── Activity feed ─────────────────────────
create table if not exists public.activity (
  id bigint generated always as identity primary key,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('created', 'joined', 'workout', 'steps', 'nudge')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_challenge on public.activity (challenge_id, created_at desc);
alter table public.activity enable row level security;

drop policy if exists "members read feed" on public.activity;
create policy "members read feed" on public.activity
  for select to authenticated using (public.is_member(challenge_id));
drop policy if exists "members post to feed" on public.activity;
create policy "members post to feed" on public.activity
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(challenge_id) and kind in ('workout', 'steps', 'nudge'));
-- (v10 tightens this for nudges — see the bottom of the file)
drop policy if exists "delete own posts" on public.activity;
create policy "delete own posts" on public.activity
  for delete to authenticated using (user_id = auth.uid());

create table if not exists public.reactions (
  activity_id bigint not null references public.activity (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('👏', '🔥', '💪', '❤️')),
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id, emoji)
);
alter table public.reactions enable row level security;

create or replace function public.activity_challenge(a bigint) returns uuid
language sql stable security definer set search_path = public as $$
  select challenge_id from activity where id = a;
$$;

drop policy if exists "members read reactions" on public.reactions;
create policy "members read reactions" on public.reactions
  for select to authenticated using (public.is_member(public.activity_challenge(activity_id)));
drop policy if exists "members react" on public.reactions;
create policy "members react" on public.reactions
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(public.activity_challenge(activity_id)));
drop policy if exists "remove own reaction" on public.reactions;
create policy "remove own reaction" on public.reactions
  for delete to authenticated using (user_id = auth.uid());

-- ───────────────────────── Notifications ─────────────────────────
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "manage own push subscriptions" on public.push_subscriptions;
create policy "manage own push subscriptions" on public.push_subscriptions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Server-only settings (e.g. notification keys). No policies = only the server can read it.
create table if not exists public.app_secrets (
  key text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;

-- ───────────────────────── Leaderboard ─────────────────────────
-- Points:
--   workouts  10 per finished workout with at least one completed set (max 2 a day count)
--             in 'plan' challenges only workouts from the group plan count
--   steps     1 per 1,000 steps (max 20 a day) + 5 bonus on days you hit the step goal
--   streaks   +3 for every active day that follows another active day
--             (active = a workout, or the step goal hit)
--   plan      +5 bonus for each workout that completes an item of the group plan
-- v4: also returns points per category (pts_*) and step-goal days, for the points breakdown.
-- The return type changed, so the old version has to be dropped first.
drop function if exists public.challenge_leaderboard(uuid);
create or replace function public.challenge_leaderboard(p_challenge uuid)
returns table (
  user_id uuid, username text, display_name text,
  workouts integer, steps bigint, streak_days integer, plan_done integer,
  current_streak integer, points integer,
  pts_workouts integer, pts_steps integer, pts_streaks integer, pts_plan integer, goal_days integer,
  tasks_done integer, pts_tasks integer
)
language plpgsql stable security definer set search_path = public as $$
declare c challenges;
begin
  if not is_member(p_challenge, auth.uid()) then raise exception 'not in this challenge'; end if;
  select * into c from challenges where id = p_challenge;
  return query
  with members as (
    select m.user_id, p.username::text as username, p.display_name,
           case when m.user_id = c.created_by then c.starts_on
                else (m.joined_at - interval '1 day')::date end as since,
           -- "today" where this person lives, so evening in the US doesn't break a streak
           coalesce(local_now(rs.tz)::date, current_date) as today
    from challenge_members m join profiles p on p.id = m.user_id
    left join reminder_settings rs on rs.user_id = m.user_id
    where m.challenge_id = p_challenge
  ),
  w as (
    select wk.user_id, wk.local_day,
           count(*) filter (where c.mode = 'any' or (wk.plan_item is not null and exists (
             select 1 from jsonb_array_elements(c.plan) e where e->>'title' = wk.plan_item)))::int as n,
           count(*) filter (where wk.plan_item is not null and exists (
             select 1 from jsonb_array_elements(c.plan) e where e->>'title' = wk.plan_item))::int as plan_n
    from workouts wk
    join members mm on mm.user_id = wk.user_id
    where wk.local_day between greatest(c.starts_on, mm.since) and least(c.ends_on, current_date + 1)
      and wk.sets_done > 0  -- v9: a workout needs at least one completed set to score
    group by wk.user_id, wk.local_day
  ),
  s as (
    select ds.user_id, ds.day as local_day, ds.steps
    from daily_steps ds
    join members mm on mm.user_id = ds.user_id
    where ds.day between greatest(c.starts_on, mm.since) and least(c.ends_on, current_date + 1)
  ),
  days as (
    select coalesce(w.user_id, s.user_id) as user_id,
           coalesce(w.local_day, s.local_day) as d,
           coalesce(w.n, 0) as n,
           coalesce(w.plan_n, 0) as plan_n,
           coalesce(s.steps, 0) as steps
    from w full join s on w.user_id = s.user_id and w.local_day = s.local_day
  ),
  active as (
    select d.*, (d.n > 0 or (c.score_steps and d.steps >= c.step_goal)) as is_active
    from days d
  ),
  runs as (
    select a.*,
           (a.is_active and exists (
              select 1 from active b
              where b.user_id = a.user_id and b.d = a.d - 1 and b.is_active)) as continues
    from active a
  ),
  totals as (
    select r.user_id,
           sum(r.n)::int as workouts,
           sum(r.steps)::bigint as steps,
           count(*) filter (where r.continues)::int as streak_days,
           sum(r.plan_n)::int as plan_done,
           count(*) filter (where r.steps >= c.step_goal)::int as goal_days,
           sum(least(r.n, 2) * case when c.score_workouts then 10 else 0 end)::int as pts_workouts,
           sum(case when c.score_steps then least(r.steps / 1000, 20)
                    + case when r.steps >= c.step_goal then 5 else 0 end else 0 end)::int as pts_steps,
           sum(case when c.score_streaks and r.continues then 3 else 0 end)::int as pts_streaks,
           sum(case when c.score_plan then r.plan_n * 5 else 0 end)::int as pts_plan
    from runs r group by r.user_id
  ),
  tk as (
    -- daily tasks: 2 points per task ticked off, per day, inside the challenge dates
    select tc.user_id, count(*)::int as tasks_done
    from task_checks tc
    where tc.challenge_id = p_challenge
      and tc.day between c.starts_on and c.ends_on
      and tc.task_index < jsonb_array_length(c.tasks)
    group by tc.user_id
  ),
  cur as (
    -- current streak: consecutive active days ending today or yesterday
    select a.user_id, count(*)::int as current_streak
    from active a
    join members mm on mm.user_id = a.user_id
    -- a day counts if it was active and every day after it up to yesterday (their own local day) was
    -- active too (today not done yet doesn't break the streak)
    where a.is_active
      and a.d <= mm.today
      and not exists (
        select 1 from generate_series(a.d, mm.today - 1, interval '1 day') g
        where not exists (select 1 from active y where y.user_id = a.user_id and y.d = g::date and y.is_active)
      )
    group by a.user_id
  )
  select m.user_id, m.username, m.display_name,
         coalesce(t.workouts, 0), coalesce(t.steps, 0), coalesce(t.streak_days, 0),
         coalesce(t.plan_done, 0), coalesce(cur.current_streak, 0),
         coalesce(t.pts_workouts + t.pts_steps + t.pts_streaks + t.pts_plan, 0) + coalesce(tk.tasks_done * 2, 0),  -- total = sum of parts, always
         coalesce(t.pts_workouts, 0), coalesce(t.pts_steps, 0), coalesce(t.pts_streaks, 0), coalesce(t.pts_plan, 0),
         coalesce(t.goal_days, 0), coalesce(tk.tasks_done, 0), coalesce(tk.tasks_done * 2, 0)
  from members m
  left join totals t on t.user_id = m.user_id
  left join cur on cur.user_id = m.user_id
  left join tk on tk.user_id = m.user_id
  order by coalesce(t.pts_workouts + t.pts_steps + t.pts_streaks + t.pts_plan, 0) + coalesce(tk.tasks_done * 2, 0) desc, m.username;
end $$;

-- Only signed-in users may call these (Supabase grants functions to everyone by default).
revoke execute on function public.create_challenge(text, date, date, boolean, boolean, boolean, boolean, integer, jsonb, text, text, jsonb) from public, anon;
revoke execute on function public.join_challenge(text) from public, anon;
revoke execute on function public.challenge_leaderboard(uuid) from public, anon;
grant execute on function public.create_challenge(text, date, date, boolean, boolean, boolean, boolean, integer, jsonb, text, text, jsonb) to authenticated;
grant execute on function public.join_challenge(text) to authenticated;
grant execute on function public.challenge_leaderboard(uuid) to authenticated;

-- ───────────────────────── AI coach usage limits (v3) ─────────────────────────
-- Daily per-person counters. Server-only: RLS on with no policies, functions callable only by the server.
create table if not exists public.coach_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  chats integer not null default 0,
  plans integer not null default 0,
  primary key (user_id, day)
);
alter table public.coach_usage enable row level security;
-- v10: voice-log parsing gets its own counter instead of using up coach messages
alter table public.coach_usage add column if not exists parses integer not null default 0;

-- Atomically counts one use if under the limit. Returns the new count, or null when the limit is reached.
create or replace function public.bump_coach_usage(p_user uuid, p_kind text, p_limit integer) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_kind not in ('chat', 'plan', 'parse') then raise exception 'bad kind'; end if;
  insert into coach_usage (user_id, day, chats, plans, parses)
  values (p_user, (now() at time zone 'utc')::date,
          case when p_kind = 'chat' then 1 else 0 end,
          case when p_kind = 'plan' then 1 else 0 end,
          case when p_kind = 'parse' then 1 else 0 end)
  on conflict (user_id, day) do update
    set chats = coach_usage.chats + case when p_kind = 'chat' then 1 else 0 end,
        plans = coach_usage.plans + case when p_kind = 'plan' then 1 else 0 end,
        parses = coach_usage.parses + case when p_kind = 'parse' then 1 else 0 end
    where (p_kind = 'chat' and coach_usage.chats < p_limit)
       or (p_kind = 'plan' and coach_usage.plans < p_limit)
       or (p_kind = 'parse' and coach_usage.parses < p_limit)
  returning case p_kind when 'chat' then chats when 'plan' then plans else parses end into n;
  if n is not null and n > p_limit then return null; end if;  -- first use of the day with limit 0
  return n;
end $$;
revoke execute on function public.bump_coach_usage(uuid, text, integer) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.bump_coach_usage(uuid, text, integer) to service_role;
  end if;
end $$;

-- Give someone coach access (run in SQL editor, replace the username):
--   update public.profiles set coach_enabled = true where username = 'your_username';

-- ───────────────────────── Daily challenge tasks (v5) ─────────────────────────
create table if not exists public.task_checks (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  task_index smallint not null check (task_index between 0 and 2),
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id, day, task_index)
);
alter table public.task_checks enable row level security;

-- a check-off is valid if: you're a member, the task exists, the day is inside the challenge,
-- and it's today or yesterday (time-zone slack; no back-filling old days)
create or replace function public.task_check_ok(p_challenge uuid, p_index integer, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from challenges c
    where c.id = p_challenge
      and is_member(p_challenge, auth.uid())
      and p_index < jsonb_array_length(c.tasks)
      and p_day between c.starts_on and c.ends_on
      and p_day between current_date - 1 and current_date + 1
  );
$$;

drop policy if exists "members see task checks" on public.task_checks;
create policy "members see task checks" on public.task_checks
  for select to authenticated using (public.is_member(challenge_id));
drop policy if exists "tick own tasks" on public.task_checks;
create policy "tick own tasks" on public.task_checks
  for insert to authenticated
  with check (user_id = auth.uid() and public.task_check_ok(challenge_id, task_index, day));
drop policy if exists "untick own tasks" on public.task_checks;
create policy "untick own tasks" on public.task_checks
  for delete to authenticated
  using (user_id = auth.uid() and day between current_date - 1 and current_date + 1);

-- ───────────────────────── Private account data (v5) ─────────────────────────
-- Everything that makes rep. "yours" on a new phone. Owner-only: nobody else — not even
-- challenge-mates — can read these rows. Body stats live here and stay private.
create table if not exists public.user_data (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  profile jsonb not null default '{}'::jsonb check (octet_length(profile::text) <= 20000),
  settings jsonb not null default '{}'::jsonb check (octet_length(settings::text) <= 5000),
  custom_exercises jsonb not null default '[]'::jsonb check (octet_length(custom_exercises::text) <= 100000),
  updated_at timestamptz not null default now()
);
alter table public.user_data enable row level security;
drop policy if exists "owner only" on public.user_data;
create policy "owner only" on public.user_data
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.body_entries (
  user_id uuid not null references public.profiles (id) on delete cascade,
  id text not null,
  day date not null,
  weight_kg numeric check (weight_kg between 20 and 400),
  body_fat_pct numeric check (body_fat_pct between 1 and 80),
  waist_cm numeric check (waist_cm between 30 and 300),
  hips_cm numeric check (hips_cm between 30 and 300),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.body_entries enable row level security;
drop policy if exists "owner only" on public.body_entries;
create policy "owner only" on public.body_entries
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- v6: workout splits and progress targets (owner-only, like the rest of user_data)
alter table public.user_data add column if not exists splits jsonb not null default '[]'::jsonb;
alter table public.user_data add column if not exists targets jsonb not null default '[]'::jsonb;
do $$ begin
  alter table public.user_data add constraint user_data_splits_size check (octet_length(splits::text) <= 300000);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.user_data add constraint user_data_targets_size check (octet_length(targets::text) <= 300000);
exception when duplicate_object then null; end $$;

-- v7: remember which split workout a logged workout came from (so "Up next" survives a reinstall)
alter table public.workouts add column if not exists split_id text check (char_length(split_id) <= 64);
alter table public.workouts add column if not exists split_workout_id text check (char_length(split_workout_id) <= 64);

-- v7: daily workout reminders. Owner-only settings; the server (service role) decides who is due.
create table if not exists public.reminder_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  push boolean not null default true,
  email boolean not null default false,
  remind_at time not null default '20:00',
  tz text not null default 'America/New_York' check (char_length(tz) <= 64),
  rest_day date,                 -- "Rest day today": no reminder on this day
  last_sent_day date,            -- the local day we last reminded them (one reminder a day, max)
  updated_at timestamptz not null default now()
);
alter table public.reminder_settings enable row level security;
drop policy if exists "owner only" on public.reminder_settings;
create policy "owner only" on public.reminder_settings
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Who should get a reminder right now: past their time (within a 3-hour window, so a late run
-- never pings at 2am), not reminded yet today, not a rest day, and no workout logged today.
-- Unknown time zones are skipped (local_now returns null) instead of breaking the whole run.
-- Local time in a person's time zone; null (instead of an error) for a time zone Postgres doesn't know.
create or replace function public.local_now(p_tz text)
returns timestamp language plpgsql stable set search_path = pg_catalog as $$
begin
  return now() at time zone p_tz;
exception when others then
  return null;
end $$;

create or replace function public.due_reminders()
returns table (user_id uuid, push boolean, email boolean, local_day date)
language sql stable security definer set search_path = public, pg_catalog as $$
  with r as (
    select s.*, public.local_now(s.tz) as lt
    from reminder_settings s
    where s.push or s.email
  )
  select r.user_id, r.push, r.email, r.lt::date
  from r
  where r.lt is not null
    and r.lt::time >= r.remind_at
    and r.lt::time - r.remind_at < interval '3 hours'
    and r.last_sent_day is distinct from r.lt::date
    and r.rest_day is distinct from r.lt::date
    and not exists (select 1 from workouts w where w.user_id = r.user_id and w.local_day = r.lt::date)
$$;
revoke all on function public.due_reminders() from public, anon, authenticated;
grant execute on function public.due_reminders() to service_role;

create or replace function public.mark_reminded(p_user uuid, p_day date)
returns void language sql security definer set search_path = public, pg_catalog as $$
  update reminder_settings set last_sent_day = p_day where user_id = p_user;
$$;
revoke all on function public.mark_reminded(uuid, date) from public, anon, authenticated;
grant execute on function public.mark_reminded(uuid, date) to service_role;

-- ───────────────────────── v8: privacy, consent, monitoring ─────────────────────────

-- Consent log (REP-6): one row each time someone agrees to something. Append-only: people can add and read
-- their own rows, nobody can edit or delete them (they go away only with the account).
create table if not exists public.consents (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('terms_privacy', 'health_data', 'ai_coach', 'challenge_sharing')),
  version integer not null check (version > 0),
  granted boolean not null default true,              -- false = consent withdrawn (latest row per kind wins)
  context text check (char_length(context) <= 100),   -- e.g. which challenge
  at timestamptz not null default now()
);
create index if not exists consents_user on public.consents (user_id, kind);
alter table public.consents enable row level security;
drop policy if exists "see own consents" on public.consents;
create policy "see own consents" on public.consents for select to authenticated using (user_id = auth.uid());
drop policy if exists "record own consent" on public.consents;
create policy "record own consent" on public.consents for insert to authenticated
  with check (user_id = auth.uid() and at between now() - interval '1 minute' and now() + interval '1 minute');
revoke update, delete on public.consents from authenticated, anon;

-- Profiles are readable by everyone signed in (needed to find friends by @username) — but only the public
-- parts. Who has AI coach access is nobody else's business.
revoke select on public.profiles from anon, authenticated;
grant select (id, username, display_name, created_at) on public.profiles to authenticated;

-- Error & uptime log (REP-11). Server-only (RLS on, no policies). The server scrubs personal data before
-- writing: no emails, no tokens, no numbers from messages, no user ids.
create table if not exists public.error_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  source text not null check (source in ('app', 'server', 'uptime')),
  kind text not null check (char_length(kind) <= 60),
  message text not null check (char_length(message) <= 500),
  detail text check (char_length(detail) <= 4000),
  route text check (char_length(route) <= 200),
  release text check (char_length(release) <= 40)
);
create index if not exists error_events_at on public.error_events (at desc);
alter table public.error_events enable row level security;

-- Uptime: the database pings rep-coach every 5 minutes (see jobs.sql) and records failures here.
create table if not exists public.uptime_pings (
  request_id bigint primary key,
  at timestamptz not null default now(),
  checked boolean not null default false
);
alter table public.uptime_pings enable row level security;

-- Account deletion (REP-5): the server calls this, then deletes the login (auth user), which cascades to
-- every table above. This removes the one thing that doesn't cascade: nudges that name them as recipient.
create or replace function public.delete_account_data(p_user uuid)
returns void language sql security definer set search_path = public, pg_catalog as $$
  delete from activity where payload ->> 'to' = p_user::text;
$$;
revoke all on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;

-- ───────────────────────── v9: challenge invites ─────────────────────────
-- Joining a challenge shares your challenge-day workouts and steps with its members, so only you can
-- decide to join: a member invites a friend, and the friend joins only by accepting (or by code).
create table if not exists public.challenge_invites (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,      -- the friend who is invited
  invited_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
alter table public.challenge_invites enable row level security;
-- the invited friend and the challenge's members can see an invite; creating and accepting go through
-- the functions below; the friend can decline and the person who sent it can cancel it
drop policy if exists "invitee and members see invites" on public.challenge_invites;
create policy "invitee and members see invites" on public.challenge_invites
  for select to authenticated using (user_id = auth.uid() or public.is_member(challenge_id));
drop policy if exists "decline or cancel invite" on public.challenge_invites;
create policy "decline or cancel invite" on public.challenge_invites
  for delete to authenticated using (user_id = auth.uid() or invited_by = auth.uid());
revoke insert, update on public.challenge_invites from anon, authenticated;

create or replace function public.invite_friend_to_challenge(p_challenge uuid, p_friend uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_challenge, auth.uid()) then raise exception 'not in this challenge'; end if;
  if not are_friends(auth.uid(), p_friend) then raise exception 'you can only invite friends'; end if;
  if is_member(p_challenge, p_friend) then raise exception 'They’re already in this challenge'; end if;
  if exists (select 1 from challenges where id = p_challenge and ends_on < current_date) then
    raise exception 'This challenge has finished';
  end if;
  insert into challenge_invites (challenge_id, user_id, invited_by) values (p_challenge, p_friend, auth.uid())
    on conflict do nothing;
end $$;

-- my open invites, with what I need to decide (I can't read the challenge itself until I join)
create or replace function public.my_challenge_invites()
returns table (challenge_id uuid, name text, starts_on date, ends_on date, mode text, description text,
               invited_by uuid, invited_by_username text, invited_by_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.challenge_id, c.name, c.starts_on, c.ends_on, c.mode, c.description,
         i.invited_by, p.username::text, p.display_name, i.created_at
  from challenge_invites i
  join challenges c on c.id = i.challenge_id
  join profiles p on p.id = i.invited_by
  where i.user_id = auth.uid() and c.ends_on >= current_date - 1
  order by i.created_at desc;
$$;

create or replace function public.accept_challenge_invite(p_challenge uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_by uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from challenge_invites where challenge_id = p_challenge and user_id = auth.uid() returning invited_by into v_by;
  if v_by is null then raise exception 'This invite is no longer open'; end if;
  if not is_member(p_challenge, auth.uid()) then
    insert into challenge_members (challenge_id, user_id) values (p_challenge, auth.uid());
    insert into activity (challenge_id, user_id, kind, payload)
      values (p_challenge, auth.uid(), 'joined', jsonb_build_object('invited_by', v_by));
  end if;
  return p_challenge;
end $$;

revoke execute on function public.invite_friend_to_challenge(uuid, uuid) from public, anon;
revoke execute on function public.my_challenge_invites() from public, anon;
revoke execute on function public.accept_challenge_invite(uuid) from public, anon;
grant execute on function public.invite_friend_to_challenge(uuid, uuid) to authenticated;
grant execute on function public.my_challenge_invites() to authenticated;
grant execute on function public.accept_challenge_invite(uuid) to authenticated;

-- ───────────────────────── v10: review fixes ─────────────────────────
-- Wrong invite codes (join_challenge limits them). Server/function-only: RLS on, no policies.
create table if not exists public.join_failures (
  user_id uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists join_failures_user_at on public.join_failures (user_id, at desc);
alter table public.join_failures enable row level security;

-- A nudge must go to someone in the challenge (or the whole group), at most once an hour per person.
create or replace function public.nudge_ok(p_challenge uuid, p_payload jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select (not (p_payload ? 'to') or is_member(p_challenge, (p_payload ->> 'to')::uuid))
     and not exists (
       select 1 from activity a
       where a.user_id = auth.uid() and a.kind = 'nudge' and a.challenge_id = p_challenge
         and coalesce(a.payload ->> 'to', '') = coalesce(p_payload ->> 'to', '')
         and a.created_at > now() - interval '1 hour'
     );
$$;
revoke execute on function public.nudge_ok(uuid, jsonb) from public, anon;
grant execute on function public.nudge_ok(uuid, jsonb) to authenticated;

-- Give back one coach use when the AI call failed (so errors don't eat the daily allowance).
create or replace function public.refund_coach_usage(p_user uuid, p_kind text) returns void
language sql security definer set search_path = public as $$
  update coach_usage
     set chats = greatest(0, chats - case when p_kind = 'chat' then 1 else 0 end),
         plans = greatest(0, plans - case when p_kind = 'plan' then 1 else 0 end),
         parses = greatest(0, parses - case when p_kind = 'parse' then 1 else 0 end)
   where user_id = p_user and day = (now() at time zone 'utc')::date;
$$;
revoke execute on function public.refund_coach_usage(uuid, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.refund_coach_usage(uuid, text) to service_role;
  end if;
end $$;
drop policy if exists "members post to feed" on public.activity;
create policy "members post to feed" on public.activity
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(challenge_id) and kind in ('workout', 'steps', 'nudge')
              and (kind <> 'nudge' or public.nudge_ok(challenge_id, payload)));

-- ───────────────────────── v11: built-in challenges ─────────────────────────
-- Popular day-by-day programs have 4–5 daily rules, so a challenge can now have up to 6 daily tasks.
alter table public.challenges drop constraint if exists challenges_tasks_max3;
do $$ begin
  alter table public.challenges add constraint challenges_tasks_max6
    check (jsonb_typeof(tasks) = 'array' and jsonb_array_length(tasks) <= 6);
exception when duplicate_object then null; end $$;
alter table public.task_checks drop constraint if exists task_checks_task_index_check;
do $$ begin
  alter table public.task_checks add constraint task_checks_task_index_max6 check (task_index between 0 and 5);
exception when duplicate_object then null; end $$;

-- ───────────────────────── v12: share a split with a code ─────────────────────────
-- A split can be shared as a 6-character code. Only its name, workout titles/focus and each exercise's
-- name + number of sets are stored — never weights, reps, rep targets or notes (rebuilt in SQL below, so the
-- app can't send more). Nobody can list shared splits; you can only look one up by its code.
create table if not exists public.shared_splits (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  owner uuid not null references public.profiles (id) on delete cascade,
  split_id text not null check (char_length(split_id) <= 64),
  split jsonb not null check (octet_length(split::text) <= 50000),
  copies integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner, split_id)
);
alter table public.shared_splits enable row level security;
drop policy if exists "owner sees own shared splits" on public.shared_splits;
create policy "owner sees own shared splits" on public.shared_splits for select to authenticated using (owner = auth.uid());
drop policy if exists "owner stops sharing" on public.shared_splits;
create policy "owner stops sharing" on public.shared_splits for delete to authenticated using (owner = auth.uid());
revoke insert, update on public.shared_splits from anon, authenticated;

-- Keep only the shareable parts of a split.
create or replace function public.clean_shared_split(p jsonb)
returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object(
    'name', left(coalesce(p ->> 'name', 'Shared split'), 80),
    'workouts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', left(coalesce(w ->> 'title', 'Workout'), 80),
        'focus', nullif(left(coalesce(w ->> 'focus', ''), 120), ''),
        'exercises', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', left(e ->> 'name', 80),
            'sets', case when jsonb_typeof(e -> 'sets') = 'number' then least(greatest((e ->> 'sets')::numeric::int, 1), 20) end
          ) order by eo)
          from jsonb_array_elements(case when jsonb_typeof(w -> 'exercises') = 'array' then w -> 'exercises' else '[]'::jsonb end)
               with ordinality as x(e, eo)
          where coalesce(e ->> 'name', '') <> ''
        ), '[]'::jsonb)
      ) order by wo)
      from jsonb_array_elements(case when jsonb_typeof(p -> 'workouts') = 'array' then p -> 'workouts' else '[]'::jsonb end)
           with ordinality as y(w, wo)
    ), '[]'::jsonb)
  )
$$;

-- Share (or update the shared copy of) one of my splits; returns its code (same code on every update).
create or replace function public.share_split(p_split_id text, p_split jsonb)
returns text language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  me uuid := auth.uid();
  c text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  tries int := 0;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_split_id is null or char_length(p_split_id) > 64 then raise exception 'Bad split'; end if;
  if (select count(*) from shared_splits where owner = me) >= 50 and not exists (select 1 from shared_splits where owner = me and split_id = p_split_id) then
    raise exception 'You can share up to 50 splits';
  end if;
  select code into c from shared_splits where owner = me and split_id = p_split_id;
  if c is not null then
    update shared_splits set split = clean_shared_split(p_split), updated_at = now() where code = c;
    return c;
  end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr(alphabet, 1 + floor(random() * 32)::int, 1); end loop;
    begin
      insert into shared_splits (code, owner, split_id, split) values (c, me, p_split_id, clean_shared_split(p_split));
      return c;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 20 then raise; end if;
    end;
  end loop;
end $$;
revoke all on function public.share_split(text, jsonb) from public, anon;
grant execute on function public.share_split(text, jsonb) to authenticated;

-- Look up a shared split by code (for copying). Counts copies; never reveals who shared it beyond @username.
create or replace function public.get_shared_split(p_code text)
returns table (split jsonb, shared_by text)
language plpgsql security definer set search_path = public, pg_catalog as $$
declare k text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update shared_splits set copies = copies + 1 where code = k and owner <> auth.uid();
  return query select s.split, p.username::text from shared_splits s join profiles p on p.id = s.owner where s.code = k;
end $$;
revoke all on function public.get_shared_split(text) from public, anon;
grant execute on function public.get_shared_split(text) to authenticated;

-- ───────────────────────── v13: friends feed (opt-in per workout) ─────────────────────────
-- A workout shows to friends only when its owner switches on "Share with friends" for it (off by
-- default). Only a summary is posted: title, length, sets and exercise names. Body stats are never
-- part of a post. Accepted friends can read posts and like them; nobody else can.
create table if not exists public.friend_posts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_id text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, workout_id),
  -- only these summary fields, so nothing else (e.g. weight) can ride along
  check (payload - array['title', 'duration_min', 'sets', 'exercises', 'logged'] = '{}'::jsonb)
);
create index if not exists friend_posts_recent on public.friend_posts (created_at desc);
alter table public.friend_posts enable row level security;

drop policy if exists "friends read posts" on public.friend_posts;
create policy "friends read posts" on public.friend_posts
  for select to authenticated using (user_id = auth.uid() or public.are_friends(auth.uid(), user_id));
drop policy if exists "post own workouts" on public.friend_posts;
create policy "post own workouts" on public.friend_posts
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "delete own friend posts" on public.friend_posts;
create policy "delete own friend posts" on public.friend_posts
  for delete to authenticated using (user_id = auth.uid());

create or replace function public.can_see_friend_post(p bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friend_posts fp where fp.id = p and (fp.user_id = auth.uid() or are_friends(auth.uid(), fp.user_id))
  );
$$;

create table if not exists public.friend_likes (
  post_id bigint not null references public.friend_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.friend_likes enable row level security;
drop policy if exists "see likes on visible posts" on public.friend_likes;
create policy "see likes on visible posts" on public.friend_likes
  for select to authenticated using (public.can_see_friend_post(post_id));
drop policy if exists "like visible posts" on public.friend_likes;
create policy "like visible posts" on public.friend_likes
  for insert to authenticated with check (user_id = auth.uid() and public.can_see_friend_post(post_id));
drop policy if exists "unlike" on public.friend_likes;
create policy "unlike" on public.friend_likes
  for delete to authenticated using (user_id = auth.uid());
