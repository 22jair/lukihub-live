create table public.live_audio_assets (
  user_id uuid not null references auth.users(id) on delete cascade,
  audio_path text not null,
  file_name text not null check (length(file_name) between 1 and 128),
  primary key (user_id, audio_path),
  check (split_part(audio_path, '/', 1) = user_id::text
    and audio_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.mp3$')
);

alter table public.live_audio_assets enable row level security;
revoke all on public.live_audio_assets from public, anon, authenticated;
grant select, insert on public.live_audio_assets to authenticated;
create policy live_audio_assets_owner on public.live_audio_assets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

insert into public.live_audio_assets (user_id, audio_path, file_name)
select user_id, audio_path, file_name from public.live_emote_sounds;

alter table public.live_emote_sounds
  drop constraint live_emote_sounds_audio_path_key,
  add foreign key (user_id, audio_path) references public.live_audio_assets (user_id, audio_path);
create index live_emote_sounds_audio_idx on public.live_emote_sounds (audio_path, user_id);
