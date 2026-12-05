alter table public.live_emote_sounds
  add column audience text not null default 'moderators_and_subscribers',
  add column minimum_fan_level integer,
  add constraint live_emote_sounds_audience_check check (
    audience in ('public', 'moderators', 'subscribers', 'moderators_and_subscribers', 'fan_club')
  ),
  add constraint live_emote_sounds_minimum_fan_level_check check (
    (audience = 'fan_club' and minimum_fan_level is not null and minimum_fan_level between 1 and 999)
    or (audience <> 'fan_club' and minimum_fan_level is null)
  );

-- Preserve the seven-argument RPC for the installed version of the web app.
create function public.save_live_emote_sound(
  p_creator_id text, p_emote_id text, p_audio_path text, p_file_name text,
  p_volume integer, p_cooldown integer, p_enabled boolean,
  p_audience text, p_minimum_fan_level integer
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(owner_id::text || ':' || p_creator_id || ':' || p_emote_id, 0)
  );
  if exists (
    select 1 from public.live_emotes
    where user_id = owner_id and creator_id = p_creator_id and emote_id = p_emote_id and removed
  ) then
    raise exception 'El sticker fue quitado de Mis stickers.' using errcode = '23514';
  end if;

  insert into public.live_emote_sounds(
    user_id, creator_id, emote_id, audio_path, file_name, volume, cooldown, enabled,
    audience, minimum_fan_level
  ) values(
    owner_id, p_creator_id, p_emote_id, p_audio_path, p_file_name, p_volume, p_cooldown, p_enabled,
    p_audience, p_minimum_fan_level
  )
  on conflict (user_id, creator_id, emote_id) do update set
    audio_path = excluded.audio_path, file_name = excluded.file_name, volume = excluded.volume,
    cooldown = excluded.cooldown, enabled = excluded.enabled,
    audience = excluded.audience, minimum_fan_level = excluded.minimum_fan_level;
end
$$;

revoke all on function public.save_live_emote_sound(text,text,text,text,integer,integer,boolean,text,integer)
  from public, anon;
grant execute on function public.save_live_emote_sound(text,text,text,text,integer,integer,boolean,text,integer)
  to authenticated;

create or replace function live_private.emote_audio_source(p_id uuid, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'session', jar.backend_session_id,
    'binding', encode(sha256(convert_to(jar.backend_control_token, 'UTF8')), 'hex'),
    'rules', case when jar.backend_session_id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'creatorId', rule.creator_id, 'emoteId', rule.emote_id,
        'path', rule.audio_path, 'enabled', rule.enabled,
        'volume', rule.volume, 'cooldown', rule.cooldown,
        'audience', rule.audience, 'minimumFanLevel', rule.minimum_fan_level
      ) order by rule.creator_id, rule.emote_id)
      from public.live_emote_sounds as rule where rule.user_id = source.user_id
    ), '[]'::jsonb) end
  )
  from public.live_overlay_links as source
  left join public.live_overlay_links as jar on jar.user_id = source.user_id and jar.kind = 'gift-jar'
  where source.id = p_id and source.kind = 'emote-audio' and source.link_token = p_key
    and p_key ~ '^[a-f0-9]{64}$'
$$;
