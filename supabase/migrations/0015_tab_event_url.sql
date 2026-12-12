-- 予定にリンクを持たせる。配信予約なら視聴ページに飛べるようにするため
alter table tab_events add column if not exists url text;
