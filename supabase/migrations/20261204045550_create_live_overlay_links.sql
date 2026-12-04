create table public.live_overlay_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'gift-jar' check (kind = 'gift-jar'),
  link_token text not null default encode(extensions.gen_random_bytes(32), 'hex')
    check (link_token ~ '^[a-f0-9]{64}$'),
  backend_session_id uuid,
  backend_control_token text check (backend_control_token ~ '^[a-f0-9]{64}$'),
  backend_view_token text check (backend_view_token ~ '^[a-f0-9]{64}$'),
  unique (user_id, kind),
  check (num_nonnulls(backend_session_id, backend_control_token, backend_view_token) in (0, 3))
);

alter table public.live_overlay_links enable row level security;
revoke all on public.live_overlay_links from public, anon, authenticated;
grant select on public.live_overlay_links to authenticated;
grant insert (user_id, kind) on public.live_overlay_links to authenticated;
grant update (backend_session_id, backend_control_token, backend_view_token)
  on public.live_overlay_links to authenticated;
grant select (id, backend_session_id, backend_view_token)
  on public.live_overlay_links to anon;

create policy live_overlay_links_owner_read
  on public.live_overlay_links for select to authenticated
  using ((select auth.uid()) = user_id);
create policy live_overlay_links_owner_create
  on public.live_overlay_links for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy live_overlay_links_owner_bind
  on public.live_overlay_links for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy live_overlay_links_source_read
  on public.live_overlay_links for select to anon
  using (
    link_token = (
      coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
      ->> 'x-overlay-key'
    )
  );
