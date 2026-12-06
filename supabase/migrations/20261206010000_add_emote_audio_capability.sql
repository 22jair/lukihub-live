-- Voice clips only need the active runtime binding. Keep this resolver separate
-- from emote_audio_source so a !pj redemption never aggregates sound rules.
create function live_private.emote_audio_capability(p_id uuid, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'session', jar.backend_session_id,
    'binding', encode(sha256(convert_to(jar.backend_control_token, 'UTF8')), 'hex')
  )
  from public.live_overlay_links as source
  left join public.live_overlay_links as jar
    on jar.user_id = source.user_id and jar.kind = 'gift-jar'
  where source.id = p_id and source.kind = 'emote-audio' and source.link_token = p_key
    and p_key ~ '^[a-f0-9]{64}$'
$$;

create function public.emote_audio_capability(p_id uuid, p_key text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select live_private.emote_audio_capability(p_id, p_key)
$$;

revoke all on function live_private.emote_audio_capability(uuid,text),
  public.emote_audio_capability(uuid,text) from public, anon, authenticated;
grant execute on function live_private.emote_audio_capability(uuid,text),
  public.emote_audio_capability(uuid,text) to anon;
