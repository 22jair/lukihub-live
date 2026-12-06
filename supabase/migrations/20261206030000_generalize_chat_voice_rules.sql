-- A voice key is catalog data, never a column name. Existing character columns
-- remain available during rollout and as the fallback for previously saved rules.
alter table public.live_chat_voice_settings
  add column voice_rules jsonb not null default '{}'::jsonb
  check (jsonb_typeof(voice_rules) = 'object');

create function public.valid_live_voice_rules(rules jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare item record;
begin
  if jsonb_typeof(rules) <> 'object' then return false; end if;
  for item in select key, value from jsonb_each(rules) loop
    if item.key !~ '^[a-z][a-z0-9_]{0,63}$'
       or jsonb_typeof(item.value) <> 'object'
       or not (item.value ? 'audience' and item.value ? 'minimumFanLevel')
       or (item.value->>'audience') is null
       or not (item.value->>'audience' = any(array[
         'public','moderators','subscribers','fan_club',
         'moderators_and_subscribers','moderators_and_fan_club',
         'subscribers_and_fan_club','moderators_and_subscribers_and_fan_club'])) then
      return false;
    end if;
    if item.value->>'audience' like '%fan_club%' then
      if jsonb_typeof(item.value->'minimumFanLevel') <> 'number'
         or (item.value->>'minimumFanLevel') !~ '^[0-9]{1,3}$'
         or (item.value->>'minimumFanLevel')::integer not between 1 and 999 then return false; end if;
    elsif item.value->'minimumFanLevel' <> 'null'::jsonb then return false;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.live_chat_voice_settings add constraint live_voice_rules_valid
  check (public.valid_live_voice_rules(voice_rules));
grant insert (voice_rules), update (voice_rules) on public.live_chat_voice_settings to authenticated;

create function public.set_live_chat_voice_rule(p_voice text, p_audience text, p_minimum_fan_level integer)
returns setof public.live_chat_voice_settings
language plpgsql security invoker set search_path = '' as $$
declare patch jsonb;
begin
  if auth.uid() is null or p_voice is null or p_voice !~ '^[a-z][a-z0-9_]{0,63}$' then
    raise exception 'Invalid voice rule';
  end if;
  patch := jsonb_build_object(p_voice, jsonb_build_object('audience', p_audience, 'minimumFanLevel', p_minimum_fan_level));
  if not public.valid_live_voice_rules(patch) then raise exception 'Invalid audience'; end if;
  return query
  insert into public.live_chat_voice_settings as settings (user_id, audience, minimum_fan_level, voice_rules)
  values (auth.uid(), case when p_voice = 'browser' then p_audience else 'moderators_and_subscribers' end,
    case when p_voice = 'browser' then p_minimum_fan_level else null end,
    case when p_voice = 'browser' then '{}'::jsonb else patch end)
  on conflict (user_id) do update set
    audience = case when p_voice = 'browser' then p_audience else settings.audience end,
    minimum_fan_level = case when p_voice = 'browser' then p_minimum_fan_level else settings.minimum_fan_level end,
    voice_rules = settings.voice_rules || case when p_voice = 'browser' then '{}'::jsonb else patch end
  returning settings.*;
end;
$$;
revoke all on function public.valid_live_voice_rules(jsonb) from public, anon;
grant execute on function public.valid_live_voice_rules(jsonb) to authenticated;
revoke all on function public.set_live_chat_voice_rule(text, text, integer) from public, anon;
grant execute on function public.set_live_chat_voice_rule(text, text, integer) to authenticated;
