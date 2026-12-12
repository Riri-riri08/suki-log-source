-- 一時的にログイン無しの個人ツールにした時のマイグレーション（後の0005で元に戻している）
-- この時点では誰でも全データにアクセスできる状態（ユーザーごとの分離が無い）

drop policy if exists "tabs are owned by their user" on tabs;
drop policy if exists "official_accounts follow their tab's owner" on official_accounts;
drop policy if exists "posts follow their tab's owner" on posts;
drop policy if exists "tab_milestones follow their tab's owner" on tab_milestones;

alter table tabs disable row level security;
alter table official_accounts disable row level security;
alter table posts disable row level security;
alter table tab_milestones disable row level security;

alter table tabs drop column user_id;
