-- This week, Brand and Insights.
-- Run this once in the Supabase SQL editor, after 0002_calendar.sql.

-- One brand profile per user, read from their website and corrected by hand.
create table if not exists brands (
  id uuid primary key,
  owner uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  website text not null default '',
  instagram text not null default '',
  facebook text not null default '',
  tiktok text not null default '',
  linkedin text not null default '',
  what_they_sell text not null default '',
  products text not null default '',
  audience text not null default '',
  tone text not null default '',
  market text not null default '',
  industry text not null default '',
  colors text[] not null default '{}',
  logo_path text,
  updated_at timestamptz not null default now()
);

-- What happened, newest first: shown on Insights and on each post.
create table if not exists activity (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  text text not null,
  project_id uuid references projects (id) on delete set null,
  post_id uuid references posts (id) on delete set null
);

create index if not exists activity_owner_at on activity (owner, at desc);

-- Posts can be skipped from the weekly approval list, and carry an AI quality check.
alter table posts drop constraint if exists posts_status_check;
alter table posts add constraint posts_status_check check (status in ('draft', 'scheduled', 'posted', 'skipped'));
alter table posts add column if not exists quality_score numeric;
alter table posts add column if not exists quality_notes text not null default '';

alter table brands enable row level security;
alter table activity enable row level security;

create policy "own brand" on brands for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy "own activity" on activity for all using (owner = auth.uid()) with check (owner = auth.uid());
