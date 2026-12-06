begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  owner_session_id uuid := gen_random_uuid();
  runtime_id uuid := gen_random_uuid();
  jar_id uuid;
  source_id uuid;
  source_key text;
  other_source_id uuid;
  other_source_key text;
  path text := owner_id::text || '/' || gen_random_uuid()::text || '.mp3';
  source jsonb;
  capability jsonb;
begin
  insert into auth.users(id) values (owner_id), (other_id);
  insert into auth.sessions(id,user_id,created_at) values (owner_session_id,owner_id,now());
  insert into public.live_overlay_links(user_id,kind)
    values (other_id,'emote-audio') returning id,link_token into other_source_id,other_source_key;
  perform set_config('request.jwt.claims', json_build_object('sub',owner_id,'session_id',owner_session_id)::text,true);
  set local role authenticated;
  perform public.activate_live_session();
  insert into public.live_overlay_links(user_id,kind) values(owner_id,'gift-jar') returning id into jar_id;
  insert into public.live_overlay_links(user_id,kind) values(owner_id,'emote-audio') returning id,link_token into source_id,source_key;
  if not public.bind_live_runtime(jar_id,runtime_id,repeat('a',64),repeat('b',64),1) then
    raise exception 'No se publicó el runtime';
  end if;
  insert into public.live_emotes(user_id,creator_id,emote_id,username) values(owner_id,'10','20','prueba');
  insert into public.live_audio_assets(user_id,audio_path,file_name) values(owner_id,path,'test.mp3');
  insert into public.live_emote_sounds(user_id,creator_id,emote_id,audio_path,file_name)
    values(owner_id,'10','20',path,'test.mp3'), (owner_id,'10','21',path,'test.mp3');
  delete from public.live_emote_sounds where user_id=owner_id and emote_id='21';
  if not exists(select 1 from public.live_audio_assets where audio_path=path) then raise exception 'Se perdió el audio compartido'; end if;

  perform set_config('request.jwt.claims',json_build_object('sub',other_id)::text,true);
  if exists(select 1 from public.live_audio_assets) or exists(select 1 from public.live_emote_sounds) or exists(select 1 from public.live_emotes) then
    raise exception 'Una cuenta vio reglas o emotes de otra';
  end if;
  perform public.remove_live_emote('10','20');
  set local role anon;
  source := public.emote_audio_source(source_id,source_key);
  if (source->>'session')::uuid is distinct from runtime_id
    or source->'rules'->0->>'path' is distinct from path
    or source->'rules'->0->>'audience' is distinct from 'moderators_and_subscribers'
    or source->>'binding' is distinct from encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex')
    or source ? 'token' then
    raise exception 'La fuente no obtuvo su configuración privada';
  end if;
  if public.emote_audio_source(source_id,other_source_key) is not null then
    raise exception 'Se autorizó una clave ajena';
  end if;
  capability := public.emote_audio_capability(source_id,source_key);
  if (capability->>'session')::uuid is distinct from runtime_id
    or capability->>'binding' is distinct from encode(sha256(convert_to(repeat('a',64),'UTF8')),'hex')
    or capability ? 'rules' then
    raise exception 'La capacidad mínima incluyó datos incorrectos o el manifiesto';
  end if;
  if public.emote_audio_capability(source_id,other_source_key) is not null then
    raise exception 'La capacidad mínima aceptó una clave ajena';
  end if;
  perform set_config('request.headers',json_build_object('x-overlay-id',source_id,'x-overlay-key',source_key)::text,true);
  if not live_private.can_read_emote_audio(path) or live_private.can_read_emote_audio(path || 'x') then
    raise exception 'Permiso incorrecto sobre los archivos';
  end if;
  perform set_config('request.headers',json_build_object('x-overlay-id',other_source_id,'x-overlay-key',source_key)::text,true);
  if live_private.can_read_emote_audio(path) then raise exception 'Se aceptó otra fuente'; end if;

  set local role authenticated;
  perform set_config('request.jwt.claims',json_build_object('sub',owner_id,'session_id',owner_session_id)::text,true);
  if exists(select 1 from public.live_emotes where emote_id='20' and removed) then
    raise exception 'Otra cuenta quitó un sticker del dueño';
  end if;
  perform public.save_live_emote_sound('10','21',path,'test.mp3',65,3,true);
  perform public.save_live_emote_sound('10','21',path,'test.mp3',65,3,true,'moderators_and_fan_club',20);
  perform public.save_live_emote_sound('10','21',path,'test.mp3',40,3,true);
  begin
    perform public.save_live_emote_sound('10','21',path,'test.mp3',65,3,true,'moderators_and_fan_club',null);
    raise exception 'Se aceptó una regla de Quiéreme sin nivel';
  exception when check_violation then null;
  end;
  perform public.remove_live_emote('10','20');
  perform public.remove_live_emote('10','20');
  insert into public.live_emotes(user_id,creator_id,emote_id,username) values(owner_id,'10','20','prueba')
    on conflict do nothing;
  if not exists(select 1 from public.live_emotes where emote_id='20' and removed and image='')
    or exists(select 1 from public.live_emote_sounds where emote_id='20')
    or not exists(select 1 from public.live_emote_sounds where emote_id='21')
    or not exists(select 1 from public.live_audio_assets where audio_path=path) then
    raise exception 'Quitar el sticker no conservó el catálogo o el audio correctamente';
  end if;
  begin
    perform public.save_live_emote_sound('10','20',path,'test.mp3',65,3,true);
    raise exception 'Se asignó audio a un sticker que ya se había quitado';
  exception when check_violation then null;
  end;
  set local role anon;
  source := public.emote_audio_source(source_id,source_key);
  if jsonb_array_length(source->'rules') is distinct from 1
    or source->'rules'->0->>'emoteId' is distinct from '21' then
    raise exception 'La fuente recibió la regla de un sticker quitado';
  end if;
  if source->'rules'->0->>'audience' is distinct from 'moderators_and_fan_club'
    or (source->'rules'->0->>'minimumFanLevel')::int is distinct from 20
    or (source->'rules'->0->>'volume')::int is distinct from 40 then
    raise exception 'La fuente no recibió el nivel guardado tras actualizar por la API anterior';
  end if;
  set local role authenticated;
  perform public.save_live_emote_sound('11','21',path,'test.mp3',65,3,true,'subscribers_and_fan_club',1);
  perform public.save_live_emote_sound('11','21',path,'test.mp3',65,3,true,'moderators_and_subscribers_and_fan_club',1);
  perform public.save_live_emote_sound('11','21',path,'test.mp3',65,3,true,'public',null);
  if not exists (
    select 1 from public.live_emote_sounds
    where creator_id='11' and emote_id='21' and audience='public' and minimum_fan_level is null
  ) then raise exception 'Público no limpió el nivel de Quiéreme'; end if;
  perform public.save_live_emote_sound('11','22',path,'test.mp3',65,3,true);
  begin
    perform public.remove_live_emotes('[{"creatorId":"10","emoteId":"21"},{"creatorId":"demo","emoteId":"demo"}]');
    raise exception 'Se aceptó una selección con el sticker de prueba';
  exception when check_violation then null;
  end;
  if not exists(select 1 from public.live_emote_sounds where creator_id='10' and emote_id='21') then
    raise exception 'La selección inválida quitó parcialmente los stickers';
  end if;
  perform public.remove_live_emotes('[{"creatorId":"10","emoteId":"21"},{"creatorId":"11","emoteId":"21"},{"creatorId":"10","emoteId":"21"}]');
  if (select count(*) from public.live_emotes where emote_id='21' and removed) <> 2
    or exists(select 1 from public.live_emote_sounds where emote_id='21')
    or not exists(select 1 from public.live_emote_sounds where emote_id='22')
    or not exists(select 1 from public.live_audio_assets where audio_path=path) then
    raise exception 'La eliminación masiva no respetó la selección o los audios compartidos';
  end if;
  perform public.end_live_session();
  set local role anon;
  perform set_config('request.headers',json_build_object('x-overlay-id',source_id,'x-overlay-key',source_key)::text,true);
  source := public.emote_audio_source(source_id,source_key);
  capability := public.emote_audio_capability(source_id,source_key);
  if source is null or source->>'session' is not null
    or source->'rules' is distinct from '[]'::jsonb
    or capability is null or capability->>'session' is not null
    or live_private.can_read_emote_audio(path) then
    raise exception 'El cierre de sesión dejó la fuente activa';
  end if;
  reset role;
end;
$$;
rollback;
