-- タブをまとめ／単体に分け、色を自由指定にして、子タブを持てるようにする。
-- あわせて投稿に「公式かファンか」の区別を追加
--
-- 途中で失敗しても、もう一度実行して問題ないように書いている

do $$ begin
  create type tab_kind as enum ('collection', 'single');
exception when duplicate_object then null; end $$;

do $$ begin
  create type tab_type as enum ('人物', 'グループ', '作品', 'ゲーム', 'チーム', 'クリエイター');
exception when duplicate_object then null; end $$;

do $$ begin
  create type tab_fan_scope as enum ('collection', 'self');
exception when duplicate_object then null; end $$;

do $$ begin
  create type post_origin as enum ('official', 'fan');
exception when duplicate_object then null; end $$;

do $$ begin
  create type fan_confidence as enum ('未確認', '確認中', '複数一致');
exception when duplicate_object then null; end $$;

alter table tabs
  add column if not exists kind tab_kind not null default 'single',
  add column if not exists type tab_type not null default '人物',
  add column if not exists child_noun text,
  add column if not exists parent_id uuid references tabs (id) on delete set null,
  add column if not exists fan_posts_enabled boolean not null default true,
  -- "このタブ/親コレクション全体のどれかで話題になれば拾う" (collection) vs.
  -- "このタブ名への言及だけ拾う" (self) — only meaningful for fan-post search breadth.
  add column if not exists fan_scope tab_fan_scope not null default 'collection',
  add column if not exists color text not null default 'oklch(0.68 0.19 8)';

-- 固定4色だった accent_color をやめ、自由に色を指定できる color に置き換える
alter table tabs drop column if exists accent_color;

do $$ begin
  drop type accent_token;
exception when undefined_object then null; end $$;

create index if not exists tabs_parent_idx on tabs (parent_id);

-- ファン投稿の収集を切り替える設定。この時点ではログインが無いので全体で1行
create table if not exists app_settings (
  id boolean primary key default true check (id),
  fan_posts_enabled boolean not null default true
);
insert into app_settings (id, fan_posts_enabled)
values (true, true)
on conflict (id) do nothing;

alter table posts add column if not exists origin post_origin not null default 'official';
-- ファン投稿には紐づく公式アカウントが無いので null を許す
alter table posts alter column official_account_id drop not null;

create table if not exists fan_evidence (
  post_id uuid primary key references posts (id) on delete cascade,
  confidence fan_confidence not null,
  match_summary text not null,
  reasons jsonb not null,
  exclusion text not null,
  sources jsonb not null
);
