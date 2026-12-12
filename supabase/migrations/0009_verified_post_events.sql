-- 第三者アカウントの投稿から抽出した予定を区別できるようにする

alter table tab_events drop constraint if exists tab_events_source_check;
alter table tab_events add constraint tab_events_source_check
  check (source in ('manual', 'ai_extracted', 'official_post', 'verified_post'));
