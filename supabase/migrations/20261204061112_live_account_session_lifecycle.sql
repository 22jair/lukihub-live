create schema if not exists live_private;
revoke all on schema live_private from public, anon;
grant usage on schema live_private to authenticated;

create table live_private.session_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active_session_id uuid,
  last_session_id uuid not null,
  last_session_created_at timestamptz not null,
  version integer not null check (version > 0),
  retiring_session_id uuid
);
alter table live_private.session_state enable row level security;
revoke all on live_private.session_state from public, anon, authenticated;

create function live_private.session_identity() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  sid uuid := (auth.jwt()->>'session_id')::uuid;
  started timestamptz;
begin
  if caller is null or sid is null then
    raise insufficient_privilege using message = 'Sesion no valida';
  end if;
  select created_at into started from auth.sessions where id=sid and user_id=caller;
  if not found or started is null then
    raise insufficient_privilege using message = 'Sesion revocada';
  end if;
  return jsonb_build_object('userId',caller,'sessionId',sid,'createdAt',started);
end;
$$;

create function live_private.session_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  identity jsonb;
  state live_private.session_state%rowtype;
begin
  identity := live_private.session_identity();
  select * into state from live_private.session_state where user_id=(identity->>'userId')::uuid;
  if not found then return jsonb_build_object('status','uninitialized'); end if;
  if state.active_session_id is distinct from (identity->>'sessionId')::uuid then
    return jsonb_build_object('status',case when state.last_session_id=(identity->>'sessionId')::uuid then 'closed' else 'replaced' end);
  end if;
  return jsonb_build_object('status','active','userId',state.user_id,'sessionId',state.active_session_id,'version',state.version,'previousSessionId',state.retiring_session_id);
exception when insufficient_privilege then
  return jsonb_build_object('status','expired');
end;
$$;

create function live_private.activate_session() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  identity jsonb := live_private.session_identity();
  caller uuid := (identity->>'userId')::uuid;
  sid uuid := (identity->>'sessionId')::uuid;
  started timestamptz := (identity->>'createdAt')::timestamptz;
  state live_private.session_state%rowtype;
  previous uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  select * into state from live_private.session_state where user_id=caller for update;
  if found then
    if state.active_session_id=sid then
      return jsonb_build_object('status','active','userId',caller,'sessionId',sid,'version',state.version,'previousSessionId',state.retiring_session_id);
    end if;
    if started <= state.last_session_created_at then
      raise insufficient_privilege using message = 'Inicia sesion nuevamente';
    end if;
    update live_private.session_state set active_session_id=sid,last_session_id=sid,last_session_created_at=started,version=version+1 where user_id=caller returning * into state;
  else
    insert into live_private.session_state(user_id,active_session_id,last_session_id,last_session_created_at,version)
      values(caller,sid,sid,started,1) returning * into state;
  end if;
  select backend_session_id into previous from public.live_overlay_links where user_id=caller and kind='gift-jar';
  update live_private.session_state set retiring_session_id=coalesce(previous,retiring_session_id) where user_id=caller returning * into state;
  update public.live_overlay_links set backend_session_id=null,backend_control_token=null,backend_view_token=null where user_id=caller;
  return jsonb_build_object('status','active','userId',caller,'sessionId',sid,'version',state.version,'previousSessionId',state.retiring_session_id);
end;
$$;

create function live_private.end_session() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  sid uuid := (auth.jwt()->>'session_id')::uuid;
  started timestamptz;
  state live_private.session_state%rowtype;
  previous uuid;
begin
  if caller is null or sid is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  select * into state from live_private.session_state where user_id=caller for update;
  if found and state.last_session_id<>sid then
    return jsonb_build_object('status','superseded');
  end if;
  select backend_session_id into previous from public.live_overlay_links where user_id=caller and kind='gift-jar';
  if state.user_id is null then
    if previous is null then return jsonb_build_object('status','none'); end if;
    select created_at into started from auth.sessions where id=sid and user_id=caller;
    insert into live_private.session_state(user_id,last_session_id,last_session_created_at,version,retiring_session_id)
      values(caller,sid,coalesce(started,clock_timestamp()),1,previous) returning * into state;
  elsif state.active_session_id is not null then
    update live_private.session_state set active_session_id=null,version=version+1,retiring_session_id=coalesce(previous,retiring_session_id)
      where user_id=caller returning * into state;
  end if;
  update public.live_overlay_links set backend_session_id=null,backend_control_token=null,backend_view_token=null where user_id=caller;
  return jsonb_build_object('status','inactive','userId',caller,'sessionId',null,'version',state.version,'previousSessionId',state.retiring_session_id);
end;
$$;

create function live_private.bind_runtime(p_link_id uuid,p_session_id uuid,p_control_token text,p_view_token text,p_version integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  identity jsonb := live_private.session_identity();
  caller uuid := (identity->>'userId')::uuid;
  state live_private.session_state%rowtype;
  affected integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
  select * into state from live_private.session_state where user_id=caller;
  if not found or state.active_session_id is distinct from (identity->>'sessionId')::uuid or state.version<>p_version then
    raise insufficient_privilege using message='Sesion de Live reemplazada';
  end if;
  update public.live_overlay_links set backend_session_id=p_session_id,backend_control_token=p_control_token,backend_view_token=p_view_token
    where id=p_link_id and user_id=caller;
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;

create function public.live_session_status() returns jsonb language sql security invoker set search_path='' as 'select live_private.session_status()';
create function public.activate_live_session() returns jsonb language sql security invoker set search_path='' as 'select live_private.activate_session()';
create function public.end_live_session() returns jsonb language sql security invoker set search_path='' as 'select live_private.end_session()';
create function public.bind_live_runtime(p_link_id uuid,p_session_id uuid,p_control_token text,p_view_token text,p_version integer)
returns boolean language sql security invoker set search_path='' as 'select live_private.bind_runtime(p_link_id,p_session_id,p_control_token,p_view_token,p_version)';

revoke all on all functions in schema live_private from public, anon, authenticated;
grant execute on function live_private.session_status(),live_private.activate_session(),live_private.end_session(),live_private.bind_runtime(uuid,uuid,text,text,integer) to authenticated;
revoke all on function public.live_session_status(),public.activate_live_session(),public.end_live_session(),public.bind_live_runtime(uuid,uuid,text,text,integer) from public, anon;
grant execute on function public.live_session_status(),public.activate_live_session(),public.end_live_session(),public.bind_live_runtime(uuid,uuid,text,text,integer) to authenticated;
revoke update on public.live_overlay_links from authenticated;
revoke update (backend_session_id,backend_control_token,backend_view_token) on public.live_overlay_links from authenticated;
