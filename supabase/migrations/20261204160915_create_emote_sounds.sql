alter table public.live_overlay_links
  drop constraint live_overlay_links_kind_check,
  add constraint live_overlay_links_kind_check check (kind in ('gift-jar', 'emote-audio'));

create table public.live_emotes (
  user_id uuid not null references auth.users(id) on delete cascade,
  creator_id text not null check (creator_id ~ '^[1-9][0-9]{0,29}$'),
  emote_id text not null check (emote_id ~ '^[1-9][0-9]{0,29}$'),
  username text not null check (username ~ '^[A-Za-z0-9_.]{1,32}$'),
  image text not null default '' check (image = '' or (left(image, 8) = 'https://' and length(image) < 2048)),
  detected_at timestamptz not null default now(),
  primary key (user_id, creator_id, emote_id)
);

create table public.live_emote_sounds (
  user_id uuid not null references auth.users(id) on delete cascade,
  creator_id text not null,
  emote_id text not null,
  audio_path text not null check (
    split_part(audio_path, '/', 1) = user_id::text
    and audio_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.mp3$'
  ),
  file_name text not null check (length(file_name) between 1 and 128),
  volume integer not null default 65 check (volume between 0 and 100),
  cooldown integer not null default 3 check (cooldown between 0 and 30),
  enabled boolean not null default true,
  primary key (user_id, creator_id, emote_id),
  unique (audio_path),
  check (
    (creator_id = 'demo' and emote_id = 'demo') or
    (creator_id ~ '^[1-9][0-9]{0,29}$' and emote_id ~ '^[1-9][0-9]{0,29}$')
  )
);

alter table public.live_emotes enable row level security;
alter table public.live_emote_sounds enable row level security;
revoke all on public.live_emotes, public.live_emote_sounds from public, anon, authenticated;
grant select, insert on public.live_emotes to authenticated;
grant select, insert, update, delete on public.live_emote_sounds to authenticated;

create policy live_emotes_owner_read on public.live_emotes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy live_emotes_owner_insert on public.live_emotes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy live_emote_sounds_owner on public.live_emote_sounds for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('live-emote-audio', 'live-emote-audio', false, 2097152, array['audio/mpeg']);

create policy live_emote_audio_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'live-emote-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy live_emote_audio_owner_read on storage.objects for select to authenticated
  using (bucket_id = 'live-emote-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy live_emote_audio_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'live-emote-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- The source resolves the account runtime through the jar's existing binding.
-- A fingerprint proves the binding without returning jar credentials.
create function live_private.emote_audio_source(p_id uuid, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'session', jar.backend_session_id,
    'binding', encode(sha256(convert_to(jar.backend_control_token, 'UTF8')), 'hex'),
    'rules', case when jar.backend_session_id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'creatorId', rule.creator_id, 'emoteId', rule.emote_id,
        'path', rule.audio_path, 'enabled', rule.enabled,
        'volume', rule.volume, 'cooldown', rule.cooldown
      ) order by rule.creator_id, rule.emote_id)
      from public.live_emote_sounds as rule where rule.user_id = source.user_id
    ), '[]'::jsonb) end
  )
  from public.live_overlay_links as source
  left join public.live_overlay_links as jar on jar.user_id = source.user_id and jar.kind = 'gift-jar'
  where source.id = p_id and source.kind = 'emote-audio' and source.link_token = p_key
    and p_key ~ '^[a-f0-9]{64}$'
$$;

create function public.emote_audio_source(p_id uuid, p_key text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select live_private.emote_audio_source(p_id, p_key)
$$;

-- Storage receives the capability in a request header. It may sign only files
-- attached to the authorized account, while that account has an active runtime.
create function live_private.can_read_emote_audio(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.live_emote_sounds as rule
    join public.live_overlay_links as source on source.user_id = rule.user_id and source.kind = 'emote-audio'
    join public.live_overlay_links as jar on jar.user_id = rule.user_id and jar.kind = 'gift-jar'
    where rule.audio_path = p_path and jar.backend_session_id is not null
      and source.link_token = (
        coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-overlay-key'
      )
      and source.id::text = (
        coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-overlay-id'
      )
  )
$$;

grant usage on schema live_private to anon;
revoke all on function live_private.emote_audio_source(uuid,text),
  public.emote_audio_source(uuid,text), live_private.can_read_emote_audio(text)
  from public, anon, authenticated;
grant execute on function live_private.emote_audio_source(uuid,text),
  public.emote_audio_source(uuid,text), live_private.can_read_emote_audio(text) to anon;

create policy live_emote_audio_source_read on storage.objects for select to anon
  using (bucket_id = 'live-emote-audio' and live_private.can_read_emote_audio(name));
