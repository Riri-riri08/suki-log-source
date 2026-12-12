-- 'verified_post' を 'fan_post' に改名する。判定基準が「認証済みか」ではなくなったため
-- 基準は「投稿の本文に予定情報が含まれるか」に変わっている

alter table tab_events drop constraint if exists tab_events_source_check;
update tab_events set source = 'fan_post' where source = 'verified_post';
alter table tab_events add constraint tab_events_source_check
  check (source in ('manual', 'ai_extracted', 'official_post', 'fan_post'));
