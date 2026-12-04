-- Several brands per account, library folders, and API keys and models added in the app.
-- Run this once in the Supabase SQL editor, after 0007_brand_voice.sql.

-- Brands: more than one per account.
alter table brands drop constraint if exists brands_owner_key;
create index if not exists brands_owner on brands (owner);

-- Folders in the library, each belonging to one brand.
create table if not exists folders (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand_id uuid references brands (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
alter table folders enable row level security;
drop policy if exists "own folders" on folders;
create policy "own folders" on folders for all using (owner = auth.uid()) with check (owner = auth.uid());

-- Every video and image belongs to a brand, and optionally a folder.
alter table projects add column if not exists brand_id uuid references brands (id) on delete set null;
alter table projects add column if not exists folder_id uuid references folders (id) on delete set null;
-- Until now each account had one brand, so everything made so far is that brand's.
update projects p set brand_id = b.id from brands b where p.brand_id is null and b.owner = p.owner;

-- The log shows which brand each event was for.
alter table activity add column if not exists brand_id uuid references brands (id) on delete set null;

-- API keys added on the API keys page. The key is stored encrypted; only its last 4 characters are readable.
create table if not exists integrations (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null,
  name text not null default '',
  base_url text not null default '',
  key_enc text not null,
  key_hint text not null default '',
  created_at timestamptz not null default now()
);
alter table integrations enable row level security;
drop policy if exists "own integrations" on integrations;
create policy "own integrations" on integrations for all using (owner = auth.uid()) with check (owner = auth.uid());

-- Models added or edited on the Models page. A row whose model_id is a built-in model's id edits that model.
create table if not exists ai_models (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model_id text not null,
  kind text not null check (kind in ('video', 'image')),
  name text not null default '',
  maker text not null default '',
  via text not null default '',
  source_id uuid references integrations (id) on delete cascade,
  api_model text not null default '',
  rates jsonb not null default '{}'::jsonb,
  rate numeric not null default 0,
  min_seconds int not null default 3,
  max_seconds int not null default 10,
  note text not null default '',
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner, model_id)
);
alter table ai_models enable row level security;
drop policy if exists "own models" on ai_models;
create policy "own models" on ai_models for all using (owner = auth.uid()) with check (owner = auth.uid());
