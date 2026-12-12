alter table official_accounts add column if not exists relation text not null default 'self'
  check (relation in ('self', 'affiliation'));
