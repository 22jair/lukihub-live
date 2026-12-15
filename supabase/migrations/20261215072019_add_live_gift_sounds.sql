create table public.live_gift_sounds (
  user_id uuid not null references auth.users(id) on delete cascade,
  gift_id text not null check (gift_id ~ '^[1-9][0-9]{0,29}$'),
  audio_path text not null,
  volume integer not null default 65 check (volume between 0 and 100),
  cooldown integer not null default 3 check (cooldown between 0 and 30),
  enabled boolean not null default true,
  primary key (user_id, gift_id),
  foreign key (user_id, audio_path) references public.live_audio_assets (user_id, audio_path)
);

create index live_gift_sounds_audio_idx on public.live_gift_sounds (user_id, audio_path);
alter table public.live_gift_sounds enable row level security;
revoke all on public.live_gift_sounds from public, anon, authenticated;
grant select, insert, update, delete on public.live_gift_sounds to authenticated;
create policy live_gift_sounds_owner on public.live_gift_sounds for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Keep sticker rules unchanged so installed sources can ignore the new giftRules field.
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
        'volume', rule.volume, 'cooldown', rule.cooldown
      ) order by rule.gift_id)
      from public.live_gift_sounds as rule where rule.user_id = source.user_id
    ), '[]'::jsonb) end
  )
  from public.live_overlay_links as source
  left join public.live_overlay_links as jar on jar.user_id = source.user_id and jar.kind = 'gift-jar'
  where source.id = p_id and source.kind = 'emote-audio' and source.link_token = p_key
    and p_key ~ '^[a-f0-9]{64}$'
$$;

-- A source may sign a clip only if this account assigned it to a sticker or gift.
create or replace function live_private.can_read_emote_audio(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.live_overlay_links as source
    join public.live_overlay_links as jar on jar.user_id = source.user_id and jar.kind = 'gift-jar'
    where source.kind = 'emote-audio' and jar.backend_session_id is not null
      and source.link_token = (
        coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-overlay-key'
      )
      and source.id::text = (
        coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-overlay-id'
      )
      and (
        exists (select 1 from public.live_emote_sounds as rule
          where rule.user_id = source.user_id and rule.audio_path = p_path)
        or exists (select 1 from public.live_gift_sounds as rule
          where rule.user_id = source.user_id and rule.audio_path = p_path)
      )
  )
$$;
