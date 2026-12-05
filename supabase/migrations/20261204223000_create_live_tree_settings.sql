create function public.valid_live_tree_settings(settings jsonb, owner_id uuid) returns boolean
language plpgsql immutable strict set search_path = '' as $$
declare
  max_balls integer[] := array[2, 3, 4, 4];
  row_index integer;
  tree_row jsonb;
  ball jsonb;
  ball_id text;
  seen_ids text[] := array[]::text[];
begin
  if jsonb_typeof(settings) is distinct from 'object'
    or (settings->>'treeColor' ~ '^#[0-9A-Fa-f]{6}$') is not true
    or (settings->>'starColor' ~ '^#[0-9A-Fa-f]{6}$') is not true
    or jsonb_typeof(settings->'rows') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(settings->'rows') <> 4 then return false; end if;

  for row_index in 1..4 loop
    tree_row := settings->'rows'->(row_index - 1);
    if jsonb_typeof(tree_row) is distinct from 'array' then return false; end if;
    if jsonb_array_length(tree_row) > max_balls[row_index] then return false; end if;
    for ball in select value from jsonb_array_elements(tree_row) loop
      ball_id := ball->>'id';
      if jsonb_typeof(ball) is distinct from 'object'
        or (ball_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') is not true
        or ball_id = any(seen_ids)
        or jsonb_typeof(ball->'name') is distinct from 'string'
        or length(ball->>'name') > 24
        or (ball->>'photo' is not null and
          (ball->>'photo' !~ ('^' || owner_id || '/[0-9a-f]{64}\.webp$'))) then
        return false;
      end if;
      seen_ids := array_append(seen_ids, ball_id);
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function public.valid_live_tree_settings(jsonb, uuid) from public;
grant execute on function public.valid_live_tree_settings(jsonb, uuid) to authenticated;

create table public.live_tree_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  link_token text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  settings jsonb check (octet_length(settings::text) <= 8192 and
    public.valid_live_tree_settings(settings, user_id))
);
alter table public.live_tree_settings enable row level security;
revoke all on public.live_tree_settings from public, anon, authenticated;
grant select on public.live_tree_settings to authenticated;
grant insert (user_id), update (settings) on public.live_tree_settings to authenticated;
create policy live_tree_settings_owner on public.live_tree_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function live_private.tree_source(source_id uuid, source_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('settings', tree.settings)
  from public.live_tree_settings tree
  where tree.id = source_id and tree.link_token = source_key
$$;

create function public.tree_source(source_id uuid, source_key text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select live_private.tree_source(source_id, source_key)
$$;
revoke all on function live_private.tree_source(uuid, text) from public;
revoke all on function public.tree_source(uuid, text) from public;
grant execute on function live_private.tree_source(uuid, text) to anon;
grant execute on function public.tree_source(uuid, text) to anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('live-tree-photos', 'live-tree-photos', false, 65536, array['image/webp']);

create policy live_tree_photo_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'live-tree-photos' and name ~
      ('^' || (select auth.uid())::text || '/[a-f0-9]{64}\.webp$')
  );
create policy live_tree_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'live-tree-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy live_tree_photo_update on storage.objects for update to authenticated
  using (bucket_id = 'live-tree-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (
    bucket_id = 'live-tree-photos' and name ~
      ('^' || (select auth.uid())::text || '/[a-f0-9]{64}\.webp$')
  );

-- Only images included in the saved tree are available to its private source.
create function live_private.can_read_tree_photo(photo_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.live_tree_settings tree
    where tree.id::text = coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb->>'x-tree-id'
      and tree.link_token = coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb->>'x-tree-key'
      and tree.settings->'rows' @> jsonb_build_array(jsonb_build_array(jsonb_build_object('photo', photo_path)))
  )
$$;
revoke all on function live_private.can_read_tree_photo(text) from public;
grant execute on function live_private.can_read_tree_photo(text) to anon;
create policy live_tree_photo_source_read on storage.objects for select to anon
  using (bucket_id = 'live-tree-photos' and live_private.can_read_tree_photo(name));
