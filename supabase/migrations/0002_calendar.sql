-- Calendar: campaigns and the posts scheduled in them.
-- Run this once in the Supabase SQL editor, after 0001_init.sql.

create table if not exists campaigns (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  goal text not null default '',
  starts_on date not null,
  ends_on date not null,
  color text not null default '#3b5bdb',
  platforms text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists posts (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  campaign_id uuid references campaigns (id) on delete set null,
  project_id uuid references projects (id) on delete set null,
  caption text not null default '',
  platforms text[] not null default '{}',
  scheduled_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'posted')),
  created_at timestamptz not null default now()
);

create index if not exists posts_owner_time on posts (owner, scheduled_at);

alter table campaigns enable row level security;
alter table posts enable row level security;

create policy "own campaigns" on campaigns for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy "own posts" on posts for all using (owner = auth.uid()) with check (owner = auth.uid());
