alter table public.live_tree_settings
  add constraint live_tree_star_photo_owner check (
    settings->>'starPhoto' is null or (
      jsonb_typeof(settings->'starPhoto') = 'string'
      and settings->>'starPhoto' ~ ('^' || user_id || '/[a-f0-9]{64}\.webp$')
    )
  );

create or replace function live_private.can_read_tree_photo(photo_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.live_tree_settings tree
    where tree.id::text = coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb->>'x-tree-id'
      and tree.link_token = coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb->>'x-tree-key'
      and (
        tree.settings->>'starPhoto' = photo_path
        or tree.settings->'rows' @> jsonb_build_array(jsonb_build_array(jsonb_build_object('photo', photo_path)))
      )
  )
$$;
