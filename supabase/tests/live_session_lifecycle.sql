-- Toda la prueba se revierte, incluidas las cuentas y sesiones de Auth.
begin;
do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  old_a uuid := gen_random_uuid();
  new_a uuid := gen_random_uuid();
  next_a uuid := gen_random_uuid();
  session_b uuid := gen_random_uuid();
  link_a uuid;
  key_a text;
  runtime_a uuid := gen_random_uuid();
  runtime_new uuid := gen_random_uuid();
  state jsonb;
begin
  insert into auth.users(id) values(user_a),(user_b);
  insert into auth.sessions(id,user_id,created_at) values
    (old_a,user_a,now()-interval '3 minutes'),
    (new_a,user_a,now()-interval '2 minutes'),
    (next_a,user_a,now()-interval '1 minute'),
    (session_b,user_b,now());
  perform set_config('request.jwt.claims',json_build_object('sub',user_a,'session_id',old_a,'role','authenticated')::text,true);
  set local role authenticated;
  if public.live_session_status()->>'status'<>'uninitialized' then raise exception 'Estado inicial incorrecto'; end if;
  state := public.activate_live_session();
  if (state->>'version')::integer<>1 then raise exception 'Version inicial incorrecta'; end if;
  insert into public.live_settings(user_id,tiktok_username) values(user_a,'streamer.a');
  insert into public.live_overlay_links(user_id,kind) values(user_a,'gift-jar') returning id,link_token into link_a,key_a;
  if not public.bind_live_runtime(link_a,runtime_a,repeat('a',64),repeat('b',64),1) then raise exception 'No se pudo asociar la sesion'; end if;

  perform set_config('request.jwt.claims',json_build_object('sub',user_a,'session_id',new_a,'role','authenticated')::text,true);
  state := public.activate_live_session();
  if (state->>'version')::integer<>2 or (state->>'previousSessionId')::uuid<>runtime_a then raise exception 'No se reemplazo la sesion anterior'; end if;
  if exists(select id from public.live_overlay_links where id=link_a and backend_session_id is not null) then raise exception 'Se conservaron credenciales antiguas'; end if;
  if not public.bind_live_runtime(link_a,runtime_new,repeat('c',64),repeat('d',64),2) then raise exception 'No se pudo preparar la sesion nueva'; end if;

  perform set_config('request.jwt.claims',json_build_object('sub',user_a,'session_id',old_a,'role','authenticated')::text,true);
  state := public.live_session_status();
  if state->>'status'<>'replaced' or (state->>'previousSessionId')::uuid<>old_a or (state->>'version')::integer<>2 then raise exception 'No se identifico la sesion reemplazada'; end if;
  begin
    perform public.activate_live_session();
    raise exception 'Un login anterior pudo reactivarse';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bind_live_runtime(link_a,runtime_a,repeat('a',64),repeat('b',64),1);
    raise exception 'Un navegador viejo publico otra sesion';
  exception when insufficient_privilege then null;
  end;
  if public.end_live_session()->>'status'<>'superseded' then raise exception 'Cerrar la sesion antigua afecto la nueva'; end if;

  perform set_config('request.jwt.claims',json_build_object('sub',user_a,'session_id',new_a,'role','authenticated')::text,true);
  state := public.end_live_session();
  if state->>'status'<>'inactive' or (state->>'version')::integer<>3 or (state->>'previousSessionId')::uuid<>runtime_new then raise exception 'No se cerro la sesion actual'; end if;
  if (public.end_live_session()->>'version')::integer<>3 then raise exception 'Cerrar dos veces no es idempotente'; end if;
  if public.live_session_status()->>'status'<>'closed' then raise exception 'Se permitio usar una sesion cerrada'; end if;
  begin
    perform public.activate_live_session();
    raise exception 'Se reactivo la sesion despues del logout';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims',json_build_object('sub',user_a,'session_id',next_a,'role','authenticated')::text,true);
  state := public.activate_live_session();
  if (state->>'version')::integer<>4 then raise exception 'Un login nuevo no recupero el control'; end if;
  if (select link_token from public.live_overlay_links where id=link_a)<>key_a then raise exception 'Cambio el enlace permanente'; end if;
  if (select tiktok_username from public.live_settings where user_id=user_a)<>'streamer.a' then raise exception 'Se perdio la configuracion'; end if;
  begin
    update public.live_overlay_links set backend_session_id=null where id=link_a;
    raise exception 'Se permitio modificar credenciales sin validar la sesion activa';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from live_private.session_state;
    raise exception 'Se expuso el estado privado';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims',json_build_object('sub',user_b,'session_id',session_b,'role','authenticated')::text,true);
  perform public.activate_live_session();
  if public.bind_live_runtime(link_a,gen_random_uuid(),repeat('e',64),repeat('f',64),1) then raise exception 'Otra cuenta pudo asociar un enlace ajeno'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',user_b,'session_id',next_a,'role','authenticated')::text,true);
  if public.live_session_status()->>'status'<>'expired' then raise exception 'Se acepto una sesion de otra cuenta'; end if;

  reset role;
  delete from auth.sessions where id=next_a;
  perform set_config('request.jwt.claims',json_build_object('sub',user_a,'session_id',next_a,'role','authenticated')::text,true);
  set local role authenticated;
  if public.live_session_status()->>'status'<>'expired' then raise exception 'Un JWT de una sesion revocada conserva acceso'; end if;
  set local role anon;
  begin
    perform public.activate_live_session();
    raise exception 'Se permitio activar sin autenticar';
  exception when insufficient_privilege then null;
  end;
  reset role;
end;
$$;
select 'Control de sesiones, revocacion, aislamiento y permanencia verificados' as result;
rollback;
