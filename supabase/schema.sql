create extension if not exists pgcrypto;

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.comments(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  author_name text not null check (char_length(btrim(author_name)) between 1 and 32),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  avatar smallint not null default 1 check (avatar between 1 and 5),
  initial_likes integer not null default 0 check (initial_likes >= 0),
  display_date text,
  created_at timestamptz not null default now()
);

create index if not exists comments_created_at_idx on public.comments (created_at);
create index if not exists comments_parent_id_idx on public.comments (parent_id);

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

alter table public.comments enable row level security;
alter table public.comment_likes enable row level security;

revoke all on table public.comments from anon, authenticated;
revoke all on table public.comment_likes from anon, authenticated;

grant select on table public.comments to authenticated;
grant insert (parent_id, user_id, author_name, body, avatar) on table public.comments to authenticated;
grant select, delete on table public.comment_likes to authenticated;
grant insert (comment_id, user_id) on table public.comment_likes to authenticated;

drop policy if exists "Authenticated visitors can read comments" on public.comments;
create policy "Authenticated visitors can read comments"
on public.comments for select to authenticated
using (true);

drop policy if exists "Anonymous visitors can add their own comments" on public.comments;
create policy "Anonymous visitors can add their own comments"
on public.comments for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (select auth.jwt() ->> 'is_anonymous') = 'true'
);

drop policy if exists "Authenticated visitors can read likes" on public.comment_likes;
create policy "Authenticated visitors can read likes"
on public.comment_likes for select to authenticated
using (true);

drop policy if exists "Visitors can like as themselves" on public.comment_likes;
create policy "Visitors can like as themselves"
on public.comment_likes for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (select auth.jwt() ->> 'is_anonymous') = 'true'
);

drop policy if exists "Visitors can remove their own likes" on public.comment_likes;
create policy "Visitors can remove their own likes"
on public.comment_likes for delete to authenticated
using (
  user_id = (select auth.uid())
  and (select auth.jwt() ->> 'is_anonymous') = 'true'
);

create or replace function public.enforce_comment_limits()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.parent_id is not null and exists (
    select 1 from public.comments c
    where c.id = new.parent_id and c.parent_id is not null
  ) then
    raise exception 'Ответы можно оставлять только на комментарии верхнего уровня.';
  end if;

  if exists (
    select 1 from public.comments c
    where c.user_id = new.user_id
      and c.created_at > now() - interval '8 seconds'
  ) then
    raise exception 'Пауза перед следующим комментарием.';
  end if;

  return new;
end;
$$;

drop trigger if exists comments_rate_limit on public.comments;
create trigger comments_rate_limit
before insert on public.comments
for each row execute function public.enforce_comment_limits();

insert into public.comments
  (id, parent_id, user_id, author_name, body, avatar, initial_likes, display_date, created_at)
values
  ('11111111-1111-4111-8111-111111111111', null, null, 'Матвей Прайм В Прайме 🥰', 'был бы бабой - отдался такому мужчине клянусь😁😁', 1, 1, '14 мар в 23:53', '2026-03-14 23:53:00+00'),
  ('22222222-2222-4222-8222-222222222222', null, null, 'Максим Рассказа В Прайме', 'был бы бабой - отдался такому мужчине клянусь😁😁', 2, 1, '14 мар в 23:54', '2026-03-14 23:54:00+00'),
  ('33333333-3333-4333-8333-333333333333', null, null, 'Андрей Загретдинов 🕴️', 'был бы бабой - отдался такому мужчине клянусь😁😁', 3, 1, '15 мар в 0:44', '2026-03-15 00:44:00+00'),
  ('44444444-4444-4444-8444-444444444444', null, null, 'Даниил Либерт 🌌', 'был бы бабой - отдался такому мужчине клянусь😁😁', 4, 1, '15 мар в 23:49', '2026-03-15 23:49:00+00'),
  ('55555555-5555-4555-8555-555555555555', null, null, 'Иван Арнаев 💕', 'был бы бабой - отдался такому мужчине клянусь😁😁', 5, 1, '16 мар в 16:32', '2026-03-16 16:32:00+00')
on conflict (id) do nothing;
