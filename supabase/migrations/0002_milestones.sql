-- 毎年繰り返す記念日（年は持たず月日のみ）

create table tab_milestones (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid not null references tabs (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  created_at timestamptz not null default now()
);

create index tab_milestones_tab_idx on tab_milestones (tab_id);

alter table tab_milestones enable row level security;

create policy "tab_milestones follow their tab's owner" on tab_milestones
  for all using (
    exists (select 1 from tabs where tabs.id = tab_milestones.tab_id and tabs.user_id = auth.uid())
  )
  with check (
    exists (select 1 from tabs where tabs.id = tab_milestones.tab_id and tabs.user_id = auth.uid())
  );
