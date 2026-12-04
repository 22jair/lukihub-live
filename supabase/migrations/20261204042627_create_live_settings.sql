create table public.live_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tiktok_username text not null default '',
  constraint live_settings_tiktok_username_check
    check (tiktok_username = '' or tiktok_username ~ '^[a-zA-Z0-9_.]{1,32}$')
);

alter table public.live_settings enable row level security;

revoke all on table public.live_settings from public, anon, authenticated;
grant select, insert, update on table public.live_settings to authenticated;

create policy live_settings_select_own
  on public.live_settings for select to authenticated
  using ((select auth.uid()) = user_id);

create policy live_settings_insert_own
  on public.live_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy live_settings_update_own
  on public.live_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
