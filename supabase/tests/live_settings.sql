-- Ejecutar en el proyecto de pruebas con permisos de administrador.
-- Todas las cuentas y filas de prueba desaparecen al hacer ROLLBACK.
begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  user_c uuid := gen_random_uuid();
  affected integer;
begin
  insert into auth.users (id) values (user_a), (user_b), (user_c);

  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.live_settings (user_id, tiktok_username) values (user_a, 'tester.a');
  insert into public.live_settings (user_id, tiktok_username) values (user_a, 'tester.updated')
    on conflict (user_id) do update set tiktok_username = excluded.tiktok_username;
  if (select tiktok_username from public.live_settings where user_id = user_a) <> 'tester.updated' then
    raise exception 'No se recupero la configuracion guardada';
  end if;

  begin
    insert into public.live_settings (user_id, tiktok_username) values (user_c, 'forged');
    raise exception 'Se permitio insertar como otro propietario';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.live_settings set user_id = user_c where user_id = user_a;
    raise exception 'Se permitio transferir la propiedad';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.live_settings set tiktok_username = 'https://invalid.example' where user_id = user_a;
    raise exception 'Se permitio un usuario invalido';
  exception when check_violation then null;
  end;

  update public.live_settings set tiktok_username = '' where user_id = user_a;
  if (select tiktok_username from public.live_settings where user_id = user_a) <> '' then
    raise exception 'No se pudo quitar el usuario guardado';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.live_settings) then
    raise exception 'Otra cuenta pudo leer configuraciones ajenas';
  end if;
  update public.live_settings set tiktok_username = 'attacker' where user_id = user_a;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Otra cuenta pudo modificar una fila ajena'; end if;
  insert into public.live_settings (user_id, tiktok_username) values (user_b, 'tester.b');

  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  if (select count(*) from public.live_settings) <> 1 then
    raise exception 'No se aislaron las configuraciones de dos cuentas';
  end if;

  begin
    delete from public.live_settings where user_id = user_a;
    raise exception 'Se concedio DELETE sin necesitarlo';
  exception when insufficient_privilege then null;
  end;

  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  begin
    perform 1 from public.live_settings;
    raise exception 'Se permitio lectura anonima';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.live_settings (user_id, tiktok_username) values (user_c, 'anonymous');
    raise exception 'Se permitio escritura anonima';
  exception when insufficient_privilege then null;
  end;
  reset role;
end;
$$;

select 'live_settings: persistencia, validacion y aislamiento RLS verificados' as result;
rollback;
