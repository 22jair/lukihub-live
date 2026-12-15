-- Preserve existing behavior; new assignments use the same default as stickers.
alter table public.live_gift_sounds
  add column audience text not null default 'public',
  add column minimum_fan_level integer;
alter table public.live_gift_sounds
  alter column audience set default 'moderators_and_subscribers',
  add constraint live_gift_sounds_audience_check check (
    audience in (
      'public', 'moderators', 'subscribers', 'fan_club',
      'moderators_and_subscribers', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    )
  ),
  add constraint live_gift_sounds_minimum_fan_level_check check (
    case when audience in (
      'fan_club', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    ) then minimum_fan_level is not null and minimum_fan_level between 1 and 999
    else minimum_fan_level is null end
  );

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
    ), '[]'::jsonb) end,
    'giftRules', case when jar.backend_session_id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'giftId', rule.gift_id, 'path', rule.audio_path, 'enabled', rule.enabled,
        'volume', rule.volume, 'cooldown', rule.cooldown,
        'audience', rule.audience, 'minimumFanLevel', rule.minimum_fan_level
      ) order by rule.gift_id)
      from public.live_gift_sounds as rule where rule.user_id = source.user_id
    ), '[]'::jsonb) end
  )
  from public.live_overlay_links as source
  left join public.live_overlay_links as jar on jar.user_id = source.user_id and jar.kind = 'gift-jar'
  where source.id = p_id and source.kind = 'emote-audio' and source.link_token = p_key
    and p_key ~ '^[a-f0-9]{64}$'
$$;

