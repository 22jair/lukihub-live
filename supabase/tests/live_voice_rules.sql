begin;
insert into auth.users (id) values
  ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ad01'),
  ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ad02');
set local request.jwt.claims = '{"sub":"7a8ab205-2b9c-4e8e-82be-4bdb8c78ad01"}';
set local role authenticated;
do $$
declare saved public.live_chat_voice_settings%rowtype;
begin
  perform public.set_live_chat_voice_rule('new_voice', 'moderators', null);
  select * into saved from public.set_live_chat_voice_rule('other_voice', 'fan_club', 20);
  if saved.revision <> 2 or saved.voice_rules->'new_voice'->>'audience' <> 'moderators'
     or saved.voice_rules->'other_voice'->>'minimumFanLevel' <> '20' then
    raise exception 'La actualización de una voz borró otra regla';
  end if;
  select * into saved from public.set_live_chat_voice_rule('browser', 'public', null);
  if saved.audience <> 'public' or saved.revision <> 3 or not saved.voice_rules ? 'new_voice' then
    raise exception 'La audiencia del navegador alteró las voces';
  end if;
  begin
    update public.live_chat_voice_settings set voice_rules = '{"bad":{"audience":null,"minimumFanLevel":null}}';
    raise exception 'Se permitió una regla inválida';
  exception when check_violation then null;
  end;
end;
$$;
set local request.jwt.claims = '{"sub":"7a8ab205-2b9c-4e8e-82be-4bdb8c78ad02"}';
do $$
begin
  if exists (select 1 from public.live_chat_voice_settings) then raise exception 'Fallo de aislamiento'; end if;
  perform public.set_live_chat_voice_rule('new_voice', 'subscribers', null);
  if (select voice_rules->'new_voice'->>'audience' from public.live_chat_voice_settings) <> 'subscribers' then raise exception 'Fallo de propietario'; end if;
end;
$$;
set local role anon;
do $$
begin
  begin
    perform public.set_live_chat_voice_rule('new_voice', 'public', null);
    raise exception 'Se permitió escritura anónima';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
