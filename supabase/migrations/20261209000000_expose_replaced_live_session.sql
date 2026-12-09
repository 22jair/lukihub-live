-- Permite al proceso web cancelar la cola de la sesión que fue reemplazada.
-- Solo expone el session_id autenticado que ya está siendo retirado; no acepta
-- identificadores enviados por el cliente.
create or replace function live_private.session_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  identity jsonb;
  state live_private.session_state%rowtype;
begin
  identity := live_private.session_identity();
  select * into state from live_private.session_state where user_id=(identity->>'userId')::uuid;
  if not found then return jsonb_build_object('status','uninitialized'); end if;
  if state.active_session_id is distinct from (identity->>'sessionId')::uuid then
    return jsonb_build_object(
      'status', case when state.last_session_id=(identity->>'sessionId')::uuid then 'closed' else 'replaced' end,
      'userId', state.user_id,
      'previousSessionId', (identity->>'sessionId')::uuid,
      'version', state.version
    );
  end if;
  return jsonb_build_object('status','active','userId',state.user_id,'sessionId',state.active_session_id,'version',state.version,'previousSessionId',state.retiring_session_id);
exception when insufficient_privilege then
  return jsonb_build_object('status','expired');
end;
$$;
