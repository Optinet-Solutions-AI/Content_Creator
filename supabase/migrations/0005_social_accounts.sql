-- Connected social accounts: Facebook Pages and Instagram professional accounts, several per user.
-- Run this once in the Supabase SQL editor, after 0004_image_posts.sql.

create table if not exists social_accounts (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null check (platform in ('facebook', 'instagram', 'tiktok', 'linkedin')),
  -- The account's id on the platform: a Page id, or an Instagram user id.
  external_id text not null,
  name text not null default '',
  username text not null default '',
  picture text not null default '',
  -- For Instagram: the Facebook Page it is linked to, which is how Meta publishes to it.
  page_id text,
  -- Encrypted on the server with a key the database never sees, so a leaked row is useless.
  token_enc text not null,
  status text not null default 'connected' check (status in ('connected', 'expired')),
  connected_at timestamptz not null default now(),
  unique (owner, platform, external_id)
);

alter table social_accounts enable row level security;
create policy "own social accounts" on social_accounts for all using (owner = auth.uid()) with check (owner = auth.uid());
