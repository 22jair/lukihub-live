begin;

insert into auth.users (id)
values ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ac01'), ('7a8ab205-2b9c-4e8e-82be-4bdb8c78ac02');

set local request.jwt.claims = '{"sub":"7a8ab205-2b9c-4e8e-82be-4bdb8c78ac01"}';
set local role authenticated;

do $$
declare
  owner_id uuid := auth.uid();
  saved public.live_chat_voice_settings%rowtype;
begin
  if not row_security_active('public.live_chat_voice_settings'::regclass) then
    raise exception 'RLS debe estar activo para authenticated';
  end if;

  insert into public.live_chat_voice_settings (user_id, audience, minimum_fan_level)
  values (owner_id, 'fan_club', 1)
  returning * into saved;
  if saved.revision <> 1 then
    raise exception 'La regla nueva debe comenzar en revision 1';
  end if;

  insert into public.live_chat_voice_settings (user_id, audience, minimum_fan_level)
  values (owner_id, 'moderators_and_subscribers_and_fan_club', 20)
  on conflict (user_id) do update set
    user_id = excluded.user_id,
    audience = excluded.audience,
    minimum_fan_level = excluded.minimum_fan_level
  returning * into saved;
  if saved.revision <> 2 or saved.minimum_fan_level <> 20 then
    raise exception 'No se guardo la regla combinada con su nueva revision';
  end if;

  begin
    update public.live_chat_voice_settings set audience = 'public' where user_id = owner_id;
    raise exception 'Se permitio un nivel de Quiéreme en la audiencia publica';
  exception when check_violation then null;
  end;

  begin
    update public.live_chat_voice_settings set revision = 100 where user_id = owner_id;
    raise exception 'Se permitio cambiar la revision directamente';
  exception when insufficient_privilege then null;
  end;

  update public.live_chat_voice_settings set audience = 'public', minimum_fan_level = null
  where user_id = owner_id returning * into saved;
  if saved.revision <> 3 or saved.audience <> 'public' then
    raise exception 'No se pudo guardar la audiencia pública';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"7a8ab205-2b9c-4e8e-82be-4bdb8c78ac02"}';

do $$
begin
  if exists (select 1 from public.live_chat_voice_settings) then
    raise exception 'Otra cuenta puede leer la regla';
  end if;
  update public.live_chat_voice_settings set audience = 'moderators'
  where user_id = '7a8ab205-2b9c-4e8e-82be-4bdb8c78ac01';
  if found then
    raise exception 'Otra cuenta puede cambiar la regla';
  end if;
end;
$$;

set local role anon;

do $$
begin
  begin
    perform 1 from public.live_chat_voice_settings;
    raise exception 'Se permitio lectura anonima';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select 'chat por voz: audiencia, revisiones y aislamiento RLS verificados' as result;
rollback;
