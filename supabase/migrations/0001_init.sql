-- Content creator: videos, their shots, and every paid step.
-- Run this once in the Supabase SQL editor (or with `supabase db push`).

create table if not exists projects (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '',
  mode text not null default 'copy' check (mode in ('copy', 'idea')),
  idea text not null default '',
  source_path text,
  product_name text not null default '',
  product_notes text not null default '',
  product_paths text[] not null default '{}',
  logo_path text,
  changes text not null default '',
  summary text not null default '',
  summary_is_demo boolean not null default false,
  stage text not null default 'breakdown' check (stage in ('breakdown', 'frames', 'draft', 'final')),
  frame_model text not null,
  draft_model text not null,
  final_model text not null,
  final_resolution text not null,
  final_path text,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists scenes (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  idx int not null,
  duration numeric not null default 4,
  original text not null default '',
  shot text not null default '',
  motion text not null default '',
  on_screen_text text not null default '',
  ref_path text,
  frame_path text,
  frame_status text not null default 'none',
  draft_path text,
  draft_status text not null default 'none',
  final_path text,
  final_status text not null default 'none',
  error text
);

-- One row per piece of work. Jobs for the "mac-mini" model sit at status
-- 'queued' until the Mac's worker claims them.
create table if not exists jobs (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  scene_id uuid references scenes (id) on delete cascade,
  kind text not null check (kind in ('analysis', 'frame', 'draft', 'final', 'join')),
  model text not null,
  resolution text,
  status text not null default 'running' check (status in ('queued', 'running', 'succeeded', 'failed')),
  task_id text,
  cost numeric not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scenes_project on scenes (project_id, idx);
create index if not exists jobs_project on jobs (project_id, created_at);
create index if not exists jobs_queue on jobs (model, status) where status = 'queued';

alter table projects enable row level security;
alter table scenes enable row level security;
alter table jobs enable row level security;

create policy "own projects" on projects for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy "own scenes" on scenes for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy "own jobs" on jobs for all using (owner = auth.uid()) with check (owner = auth.uid());

-- Private bucket. Every path starts with the owner's user id.
insert into storage.buckets (id, name, public) values ('media', 'media', false) on conflict (id) do nothing;

create policy "own media" on storage.objects for all
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
