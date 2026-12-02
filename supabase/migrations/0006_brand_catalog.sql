-- What the business sells, found on its website: each item with a name, a line about it, and its photos.
-- Run this once in the Supabase SQL editor, after 0005_social_accounts.sql.

alter table brands add column if not exists catalog jsonb not null default '[]';
