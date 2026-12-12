-- API以外の機能追加：タブの並び替え、保存した投稿、通知の種類ごとの設定、既読管理
-- 途中で失敗しても再実行して問題ない

alter table tabs add column if not exists sort_order integer not null default 0;

do $$ begin
  create type milestone_source as enum ('manual', 'wikidata');
exception when duplicate_object then null; end $$;

alter table tab_milestones
  add column if not exists source milestone_source not null default 'manual';

alter table app_settings
  add column if not exists notify_official boolean not null default true,
  add column if not exists notify_fan boolean not null default true,
  add column if not exists notify_anniversary boolean not null default true,
  add column if not exists notifications_seen_at timestamptz;

create table if not exists saved_posts (
  user_id uuid not null references auth.users (id) on delete cascade,
  post_id uuid not null references posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

alter table saved_posts enable row level security;

drop policy if exists "saved_posts are owned by their user" on saved_posts;
create policy "saved_posts are owned by their user" on saved_posts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
