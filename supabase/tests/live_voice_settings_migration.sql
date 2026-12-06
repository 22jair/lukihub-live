-- Run with psql against a disposable database migrated through 20261206145635.
-- The migration and fixture data are rolled back together.
begin;
insert into auth.users (id) values
  ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ae01'),
  ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ae02');
insert into public.live_chat_voice_settings
  (user_id, audience, pj_audience, pj_minimum_fan_level, hs_audience, hs_minimum_fan_level, voice_rules)
values
  ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ae01', 'moderators', 'public', null, 'fan_club', 20, '{}'),
  ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ae02', 'public', 'moderators', null, 'subscribers', null,
   '{"paisana_jacinta":{"audience":"fan_club","minimumFanLevel":50},"new_voice":{"audience":"subscribers","minimumFanLevel":null}}');

\ir ../migrations/20261206145706_retire_character_voice_settings.sql

do $$
declare rules jsonb;
begin
  select voice_rules into rules from public.live_chat_voice_settings
    where user_id = '7a8ab205-2b9c-4e8e-82be-4bdb8c78ae01';
  if rules->'paisana_jacinta'->>'audience' <> 'public'
     or (rules->'homero_simpson'->>'minimumFanLevel')::integer <> 20 then
    raise exception 'La migración alteró los permisos anteriores';
  end if;
  select voice_rules into rules from public.live_chat_voice_settings
    where user_id = '7a8ab205-2b9c-4e8e-82be-4bdb8c78ae02';
  if (rules->'paisana_jacinta'->>'minimumFanLevel')::integer <> 50
     or rules->'new_voice'->>'audience' <> 'subscribers' then
    raise exception 'La migración sobrescribió reglas JSON guardadas';
  end if;
  if exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'live_chat_voice_settings'
      and column_name in ('pj_audience', 'pj_minimum_fan_level', 'hs_audience', 'hs_minimum_fan_level')) then
    raise exception 'Quedan columnas específicas de personajes';
  end if;
end;
$$;
rollback;
