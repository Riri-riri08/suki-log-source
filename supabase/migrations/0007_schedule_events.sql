-- 画像から読み取った予定を入れるテーブル（本文なしで日程表の画像だけ、という告知への対応）

alter table posts add column if not exists schedule_checked boolean not null default false;
-- 解析済みの印。何も見つからなかった場合も立てるので、同じ画像に二度課金しない

create table if not exists tab_events (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid not null references tabs (id) on delete cascade,
  post_id uuid references posts (id) on delete set null,
  name text not null check (char_length(trim(name)) > 0),
  event_date date not null, -- a real one-time date, unlike tab_milestones (month+day, recurring)
  source text not null default 'ai_extracted' check (source in ('manual', 'ai_extracted')),
  created_at timestamptz not null default now()
);

alter table tab_events enable row level security;

drop policy if exists "tab_events follow their tab's owner" on tab_events;
create policy "tab_events follow their tab's owner" on tab_events
  for all using (exists (
    select 1 from tabs where tabs.id = tab_events.tab_id and tabs.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from tabs where tabs.id = tab_events.tab_id and tabs.user_id = auth.uid()
  ));

create table if not exists vision_usage (
  month text primary key, -- 'YYYY-MM' 形式
  analyses_used integer not null default 0
);
-- api_usage とは別テーブル。あちらはプラットフォーム別の読み取り回数、こちらはAIの解析回数。
-- 管理者権限からしか触らないのでRLSは付けない
