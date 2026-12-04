-- Prueba transaccional: no conserva cuentas, enlaces ni claves de prueba.
begin;
do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  link_a uuid;
  key_a text;
  link_b uuid;
  session_a uuid := gen_random_uuid();
  login_a uuid := gen_random_uuid();
  login_b uuid := gen_random_uuid();
begin
  insert into auth.users (id) values (user_a), (user_b);
  insert into auth.sessions(id,user_id,created_at) values(login_a,user_a,now()),(login_b,user_b,now());
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'session_id',login_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.activate_live_session();
  insert into public.live_overlay_links (user_id, kind) values (user_a, 'gift-jar') returning id, link_token into link_a, key_a;
  insert into public.live_overlay_links (user_id, kind) values (user_a, 'gift-jar') on conflict (user_id, kind) do nothing;
  if (select count(*) from public.live_overlay_links) <> 1 then raise exception 'Se duplico el enlace'; end if;
  if (select link_token from public.live_overlay_links where id=link_a) <> key_a then raise exception 'Cambio la clave permanente'; end if;

  begin
    update public.live_overlay_links set link_token=repeat('a',64) where id=link_a;
    raise exception 'Se permitio reemplazar la clave estable';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.live_overlay_links set backend_session_id=session_a where id=link_a;
    raise exception 'Se permitio una sesion incompleta';
  exception when insufficient_privilege then null;
  end;
  if not public.bind_live_runtime(link_a,session_a,repeat('c',64),repeat('d',64),1) then raise exception 'No se pudo asociar la sesion'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'session_id',login_b, 'role', 'authenticated')::text, true);
  if exists(select id from public.live_overlay_links where id=link_a) then raise exception 'Otra cuenta leyo el enlace'; end if;
  insert into public.live_overlay_links (user_id, kind) values (user_b, 'gift-jar') returning id into link_b;
  begin
    insert into public.live_overlay_links (user_id, kind) values (user_a, 'gift-jar') on conflict (user_id,kind) do update set backend_session_id=null, backend_control_token=null, backend_view_token=null;
    raise exception 'Otra cuenta modifico la sesion';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.headers', json_build_object('x-overlay-key',key_a)::text, true);
  if exists(select id from public.live_overlay_links where id=link_a) then raise exception 'Un JWT ajeno uso la politica anonima para leer controles'; end if;

  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  if (select backend_session_id from public.live_overlay_links where id=link_a) <> session_a then raise exception 'La fuente no pudo resolver su sesion'; end if;
  if exists(select id from public.live_overlay_links where id=link_b) then raise exception 'La fuente leyo otro enlace'; end if;
  begin
    perform backend_control_token from public.live_overlay_links where id=link_a;
    raise exception 'Se expuso la clave de control';
  exception when insufficient_privilege then null;
  end;
  begin
    perform link_token from public.live_overlay_links where id=link_a;
    raise exception 'Se permitio leer claves permanentes';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.live_overlay_links set backend_session_id=null where id=link_a;
    raise exception 'La fuente pudo modificar la sesion';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.headers', '{}', true);
  if exists(select id from public.live_overlay_links) then raise exception 'Se permitio listar sin clave'; end if;
  perform set_config('request.headers', json_build_object('x-overlay-key',repeat('0',64))::text, true);
  if exists(select id from public.live_overlay_links) then raise exception 'Se acepto una clave incorrecta'; end if;
  reset role;
end;
$$;
select 'Enlace estable, aislamiento por cuenta y permisos de solo lectura verificados' as result;
rollback;
