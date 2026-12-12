-- 推しの設定で、集める場所を1つずつオン・オフできるようにする。
-- オフにしても登録は残すので、もう一度オンにするときに入れ直さなくていい
alter table official_accounts add column if not exists enabled boolean not null default true;
