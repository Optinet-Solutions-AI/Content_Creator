-- How the brand speaks and where it competes: used in every caption, storyboard and image prompt.
-- Run this once in the Supabase SQL editor, after 0006_brand_catalog.sql.

alter table brands add column if not exists differentiator text not null default '';
alter table brands add column if not exists words_use text not null default '';
alter table brands add column if not exists words_avoid text not null default '';
alter table brands add column if not exists competitors text not null default '';
