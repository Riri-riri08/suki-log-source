-- 最初のスキーマ。タブ・公式アカウント・投稿・X読み取り回数の記録。
-- ファン投稿の検出などは後のマイグレーションで追加

create extension if not exists "pgcrypto";

create type accent_token as enum ('coral', 'sage', 'blue', 'lavender');
create type platform_kind as enum ('youtube', 'x', 'instagram', 'tiktok');
create type account_status as enum ('active', 'unsupported');

create table tabs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  accent_color accent_token not null,
  created_at timestamptz not null default now()
);

create table official_accounts (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid not null references tabs (id) on delete cascade,
  platform platform_kind not null,
  external_ref text not null check (char_length(trim(external_ref)) > 0),
  display_name text,
  avatar_url text,
  status account_status not null default 'active',
  last_fetched_at timestamptz,
  created_at timestamptz not null default now()
);

create table posts (
  id uuid primary key default gen_random_uuid(),
  official_account_id uuid not null references official_accounts (id) on delete cascade,
  tab_id uuid not null references tabs (id) on delete cascade,
  platform platform_kind not null,
  external_id text not null,
  author_name text,
  content_text text,
  media_url text,
  permalink text,
  posted_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (platform, external_id)
);

-- Xの従量課金の読み取り回数を月ごとに記録し、上限で止められるようにする
create table api_usage (
  platform platform_kind not null,
  month text not null, -- 'YYYY-MM' 形式
  reads_used integer not null default 0,
  primary key (platform, month)
);

create index posts_tab_posted_at_idx on posts (tab_id, posted_at desc);
create index official_accounts_tab_idx on official_accounts (tab_id);

alter table tabs enable row level security;
alter table official_accounts enable row level security;
alter table posts enable row level security;

create policy "tabs are owned by their user" on tabs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "official_accounts follow their tab's owner" on official_accounts
  for all using (
    exists (select 1 from tabs where tabs.id = official_accounts.tab_id and tabs.user_id = auth.uid())
  )
  with check (
    exists (select 1 from tabs where tabs.id = official_accounts.tab_id and tabs.user_id = auth.uid())
  );

create policy "posts follow their tab's owner" on posts
  for all using (
    exists (select 1 from tabs where tabs.id = posts.tab_id and tabs.user_id = auth.uid())
  )
  with check (
    exists (select 1 from tabs where tabs.id = posts.tab_id and tabs.user_id = auth.uid())
  );

-- api_usage は全体の集計なのでユーザーに紐づかない。管理者権限からしか触らないのでRLSは付けない
