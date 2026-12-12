-- 予定に期間と時刻を追加。あわせて公式サイトを情報源として登録できるようにする
-- 再実行しても問題ない

alter table tab_events add column if not exists event_date_end date;
alter table tab_events add column if not exists event_time text;
alter table tab_events add column if not exists official_account_id uuid references official_accounts (id) on delete set null;

do $$ begin
  alter type platform_kind add value if not exists 'website';
exception when duplicate_object then null; end $$;
