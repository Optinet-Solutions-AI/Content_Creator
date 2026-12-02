-- Image posts: a project can be a video or a single image, in one of three shapes.
-- Run this once in the Supabase SQL editor, after 0003_week_brand_insights.sql.

alter table projects add column if not exists kind text not null default 'video' check (kind in ('video', 'image'));
alter table projects add column if not exists aspect text check (aspect in ('9:16', '4:5', '1:1'));
