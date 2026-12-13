-- Run this once in Supabase → SQL Editor → New query → Run.
-- It creates the table that remembers who bought which course.

create table if not exists public.purchases (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  course_id   text not null,
  order_id    text not null,
  payment_id  text,
  amount      integer not null,          -- in paise (₹999 = 99900)
  created_at  timestamptz not null default now(),
  unique (user_id, course_id)
);

alter table public.purchases enable row level security;

-- Students can read only their own purchases. Nobody can write from the browser;
-- only your server (service role key) adds rows after a verified payment.
drop policy if exists "read own purchases" on public.purchases;
create policy "read own purchases" on public.purchases
  for select using (auth.uid() = user_id);

-- To give someone a course manually (e.g. a free pass), find their user id in
-- Authentication → Users, then run:
-- insert into public.purchases (user_id, course_id, order_id, amount)
-- values ('USER-UUID-HERE', 'dsa', 'manual', 0);
