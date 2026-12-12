-- ログインを復活させ、データをユーザーごとに分離する（0003で消したものを戻す）
-- ログイン導入前に作られたタブは持ち主が決められないので削除する（関連データも一緒に消える）
-- 途中で失敗しても再実行して問題ない

alter table tabs add column if not exists user_id uuid references auth.users (id) on delete cascade;
delete from tabs where user_id is null;
alter table tabs alter column user_id set not null;

alter table tabs enable row level security;
alter table official_accounts enable row level security;
alter table posts enable row level security;
alter table tab_milestones enable row level security;
alter table fan_evidence enable row level security;
alter table app_settings enable row level security;
-- ポリシーを付けないことで、管理者権限以外からは一切触れなくなる（以前は誰でも触れる状態だった）
alter table api_usage enable row level security;

drop policy if exists "tabs are owned by their user" on tabs;
create policy "tabs are owned by their user" on tabs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "official_accounts follow their tab's owner" on official_accounts;
create policy "official_accounts follow their tab's owner" on official_accounts
  for all using (
    exists (select 1 from tabs where tabs.id = official_accounts.tab_id and tabs.user_id = auth.uid())
  )
  with check (
    exists (select 1 from tabs where tabs.id = official_accounts.tab_id and tabs.user_id = auth.uid())
  );

drop policy if exists "posts follow their tab's owner" on posts;
create policy "posts follow their tab's owner" on posts
  for all using (
    exists (select 1 from tabs where tabs.id = posts.tab_id and tabs.user_id = auth.uid())
  )
  with check (
    exists (select 1 from tabs where tabs.id = posts.tab_id and tabs.user_id = auth.uid())
  );

drop policy if exists "tab_milestones follow their tab's owner" on tab_milestones;
create policy "tab_milestones follow their tab's owner" on tab_milestones
  for all using (
    exists (select 1 from tabs where tabs.id = tab_milestones.tab_id and tabs.user_id = auth.uid())
  )
  with check (
    exists (select 1 from tabs where tabs.id = tab_milestones.tab_id and tabs.user_id = auth.uid())
  );

drop policy if exists "fan_evidence follows its post's tab owner" on fan_evidence;
create policy "fan_evidence follows its post's tab owner" on fan_evidence
  for all using (
    exists (
      select 1 from posts join tabs on tabs.id = posts.tab_id
      where posts.id = fan_evidence.post_id and tabs.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from posts join tabs on tabs.id = posts.tab_id
      where posts.id = fan_evidence.post_id and tabs.user_id = auth.uid()
    )
  );

-- app_settings の主キーを、全体で1行だった状態からユーザーごとに変える
do $$ begin
  alter table app_settings drop constraint app_settings_pkey;
exception when undefined_object then null; end $$;

alter table app_settings add column if not exists user_id uuid references auth.users (id) on delete cascade;
delete from app_settings; -- 全体設定だった古い1行を削除。以降は設定変更時にユーザーごとに作られる
alter table app_settings alter column user_id set not null;

do $$ begin
  alter table app_settings add primary key (user_id);
exception when invalid_table_definition then null; end $$;

alter table app_settings drop column if exists id;

drop policy if exists "app_settings is owned by its user" on app_settings;
create policy "app_settings is owned by its user" on app_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
