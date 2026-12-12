-- 投稿から作った予定は、元の投稿が消えたら意味を持たない。
-- これまでは投稿を消しても予定だけが残っていた
-- 投稿を消すと、そこから作られた予定も一緒に消えるようにする
alter table tab_events drop constraint if exists tab_events_post_id_fkey;
alter table tab_events add constraint tab_events_post_id_fkey
  foreign key (post_id) references posts (id) on delete cascade;
