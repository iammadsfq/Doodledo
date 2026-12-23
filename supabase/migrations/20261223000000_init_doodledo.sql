-- Doodledo Initial Schema (PostgreSQL / Supabase)
-- Follows Supabase Postgres Best Practices:
-- - bigint identity PKs, text/timestamptz types, explicit FK & RLS indexes
-- - RLS enabled on all public tables with (select auth.uid()) = parent_id
-- - Zero anon table access (Child PWA acts via verified Next.js server routes)

create table if not exists public.parent_settings (
  parent_id uuid primary key references auth.users(id) on delete cascade,
  strip_gps_metadata boolean not null default true,
  delete_raw_photos boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.children (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null,
  age_years smallint not null default 6 check (age_years between 4 and 10),
  pairing_code text not null unique check (pairing_code ~ '^[0-9]{6}$'),
  pairing_code_expires_at timestamptz not null,
  session_revoked_before timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists children_parent_id_idx on public.children (parent_id);

create table if not exists public.stories (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  child_id bigint not null references public.children(id) on delete cascade,
  title text not null,
  character_name text not null,
  character_type text not null,
  motion_archetype text not null
    check (motion_archetype in ('flyer', 'bouncy', 'walker', 'roller', 'floater')),
  dominant_colors jsonb not null default '[]'::jsonb,
  character_image_path text not null,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed')),
  total_chapters smallint not null default 3 check (total_chapters > 0),
  completed_chapters smallint not null default 0 check (completed_chapters >= 0),
  reading_accuracy_avg numeric(5,2),
  hunt_accuracy_avg numeric(5,2),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists stories_parent_id_created_at_idx on public.stories (parent_id, created_at desc);
create index if not exists stories_child_id_idx on public.stories (child_id);

create table if not exists public.story_chapters (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  story_id bigint not null references public.stories(id) on delete cascade,
  chapter_number smallint not null check (chapter_number > 0),
  story_text text not null,
  clue_highlight text not null,
  target_object_name text not null,
  hints jsonb not null default '[]'::jsonb,
  status text not null default 'locked'
    check (status in ('locked', 'active', 'read_passed', 'completed')),
  read_accuracy numeric(5,2),
  read_word_results jsonb not null default '[]'::jsonb,
  read_attempts smallint not null default 0,
  hunt_attempts smallint not null default 0,
  hunt_passed boolean not null default false,
  finding_image_path text,
  completed_at timestamptz,
  unique (story_id, chapter_number)
);

create index if not exists story_chapters_parent_id_idx on public.story_chapters (parent_id);
create index if not exists story_chapters_story_id_idx on public.story_chapters (story_id);

create table if not exists public.practice_words (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  child_id bigint not null references public.children(id) on delete cascade,
  story_id bigint references public.stories(id) on delete set null,
  chapter_id bigint references public.story_chapters(id) on delete set null,
  word text not null,
  normalized_word text not null,
  miss_count smallint not null default 1 check (miss_count > 0),
  mastered boolean not null default false,
  mastered_at timestamptz,
  last_practiced_at timestamptz not null default now(),
  unique (child_id, normalized_word)
);

create index if not exists practice_words_parent_id_idx on public.practice_words (parent_id);
create index if not exists practice_words_child_id_mastered_idx on public.practice_words (child_id, mastered);
create index if not exists practice_words_story_id_idx on public.practice_words (story_id);
create index if not exists practice_words_chapter_id_idx on public.practice_words (chapter_id);

-- Row Level Security
alter table public.parent_settings enable row level security;
alter table public.children enable row level security;
alter table public.stories enable row level security;
alter table public.story_chapters enable row level security;
alter table public.practice_words enable row level security;

-- parent_settings policies
create policy "parent_settings_select_own" on public.parent_settings
  for select to authenticated using ((select auth.uid()) = parent_id);
create policy "parent_settings_insert_own" on public.parent_settings
  for insert to authenticated with check ((select auth.uid()) = parent_id);
create policy "parent_settings_update_own" on public.parent_settings
  for update to authenticated
  using ((select auth.uid()) = parent_id)
  with check ((select auth.uid()) = parent_id);
create policy "parent_settings_delete_own" on public.parent_settings
  for delete to authenticated using ((select auth.uid()) = parent_id);

-- children policies
create policy "children_select_own" on public.children
  for select to authenticated using ((select auth.uid()) = parent_id);
create policy "children_insert_own" on public.children
  for insert to authenticated with check ((select auth.uid()) = parent_id);
create policy "children_update_own" on public.children
  for update to authenticated
  using ((select auth.uid()) = parent_id)
  with check ((select auth.uid()) = parent_id);
create policy "children_delete_own" on public.children
  for delete to authenticated using ((select auth.uid()) = parent_id);

-- stories policies
create policy "stories_select_own" on public.stories
  for select to authenticated using ((select auth.uid()) = parent_id);
create policy "stories_insert_own" on public.stories
  for insert to authenticated with check ((select auth.uid()) = parent_id);
create policy "stories_update_own" on public.stories
  for update to authenticated
  using ((select auth.uid()) = parent_id)
  with check ((select auth.uid()) = parent_id);
create policy "stories_delete_own" on public.stories
  for delete to authenticated using ((select auth.uid()) = parent_id);

-- story_chapters policies
create policy "story_chapters_select_own" on public.story_chapters
  for select to authenticated using ((select auth.uid()) = parent_id);
create policy "story_chapters_insert_own" on public.story_chapters
  for insert to authenticated with check ((select auth.uid()) = parent_id);
create policy "story_chapters_update_own" on public.story_chapters
  for update to authenticated
  using ((select auth.uid()) = parent_id)
  with check ((select auth.uid()) = parent_id);
create policy "story_chapters_delete_own" on public.story_chapters
  for delete to authenticated using ((select auth.uid()) = parent_id);

-- practice_words policies
create policy "practice_words_select_own" on public.practice_words
  for select to authenticated using ((select auth.uid()) = parent_id);
create policy "practice_words_insert_own" on public.practice_words
  for insert to authenticated with check ((select auth.uid()) = parent_id);
create policy "practice_words_update_own" on public.practice_words
  for update to authenticated
  using ((select auth.uid()) = parent_id)
  with check ((select auth.uid()) = parent_id);
create policy "practice_words_delete_own" on public.practice_words
  for delete to authenticated using ((select auth.uid()) = parent_id);

-- Private Storage bucket for EXIF-stripped character stickers & validated findings
insert into storage.buckets (id, name, public)
values ('doodledo-media', 'doodledo-media', false)
on conflict (id) do nothing;

create policy "doodledo_media_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'doodledo-media'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "doodledo_media_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'doodledo-media'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "doodledo_media_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'doodledo-media'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'doodledo-media'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

create policy "doodledo_media_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'doodledo-media'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

-- Enable Realtime sync for Parent Web Portal
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.stories;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.story_chapters;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.practice_words;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
