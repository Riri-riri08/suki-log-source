-- ファン投稿をカレンダーには使いつつ、フィードには出さないための列
alter table posts add column if not exists feed_visible boolean not null default true;
