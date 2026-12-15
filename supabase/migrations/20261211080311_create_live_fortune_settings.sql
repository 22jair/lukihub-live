create function public.valid_live_fortune_settings(settings jsonb) returns boolean
language plpgsql immutable strict set search_path = '' as $$
begin
  if jsonb_typeof(settings) is distinct from 'object'
    or jsonb_typeof(settings->'categories') is distinct from 'array' then
    return false;
  end if;
  return (
    (select count(*) from jsonb_object_keys(settings)) = 2
    and settings->>'theme' in ('classic', 'christmas')
    and jsonb_array_length(settings->'categories') between 1 and 6
    and settings->'categories' <@ '["amor","navidad","humor","suerte","motivacion","amistad"]'::jsonb
    and (select count(distinct value) from jsonb_array_elements_text(settings->'categories'))
      = jsonb_array_length(settings->'categories')
  ) is true;
end;
$$;
revoke all on function public.valid_live_fortune_settings(jsonb) from public, anon;
grant execute on function public.valid_live_fortune_settings(jsonb) to authenticated;

create table public.live_fortune_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{"theme":"classic","categories":["amor","navidad","humor","suerte","motivacion","amistad"]}'::jsonb
    check (octet_length(settings::text) <= 512 and public.valid_live_fortune_settings(settings)),
  revision bigint not null default 0 check (revision between 0 and 9007199254740991)
);
alter table public.live_fortune_settings enable row level security;
revoke all on public.live_fortune_settings from public, anon, authenticated;
grant select on public.live_fortune_settings to authenticated;
grant insert (user_id), update (settings) on public.live_fortune_settings to authenticated;
create policy live_fortune_settings_owner on public.live_fortune_settings
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function live_private.revise_fortune_settings() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function live_private.revise_fortune_settings() from public, anon, authenticated;
create trigger revise_fortune_settings before update on public.live_fortune_settings
  for each row execute function live_private.revise_fortune_settings();

-- El enlace privado de la cuenta ya autoriza lectura del runtime. No concede
-- control ni escribe preferencias; solo devuelve configuración y lectura.
create function live_private.fortune_source(p_id uuid, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'session', source.backend_session_id,
    'token', source.backend_view_token,
    'settings', coalesce(fortune.settings,
      '{"theme":"classic","categories":["amor","navidad","humor","suerte","motivacion","amistad"]}'::jsonb),
    'revision', coalesce(fortune.revision, 0)
  )
  from public.live_overlay_links source
  left join public.live_fortune_settings fortune on fortune.user_id = source.user_id
  where source.id = p_id and source.kind = 'gift-jar' and source.link_token = p_key
    and p_key ~ '^[a-f0-9]{64}$'
$$;
create function public.fortune_source(p_id uuid, p_key text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select live_private.fortune_source(p_id, p_key)
$$;
revoke all on function live_private.fortune_source(uuid, text),
  public.fortune_source(uuid, text) from public, anon, authenticated;
grant execute on function live_private.fortune_source(uuid, text),
  public.fortune_source(uuid, text) to anon;
