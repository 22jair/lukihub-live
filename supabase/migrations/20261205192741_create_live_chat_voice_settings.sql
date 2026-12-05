create table public.live_chat_voice_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  audience text not null,
  minimum_fan_level integer,
  revision integer not null default 1,
  constraint live_chat_voice_settings_audience_check check (
    audience in (
      'public', 'moderators', 'subscribers', 'fan_club',
      'moderators_and_subscribers', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    )
  ),
  constraint live_chat_voice_settings_minimum_fan_level_check check (
    case when audience in (
      'fan_club', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    ) then minimum_fan_level is not null and minimum_fan_level between 1 and 999
    else minimum_fan_level is null end
  )
);

create function public.bump_live_chat_voice_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;

revoke all on function public.bump_live_chat_voice_revision() from public, anon, authenticated;

create trigger live_chat_voice_settings_revision
  before update on public.live_chat_voice_settings
  for each row execute function public.bump_live_chat_voice_revision();

alter table public.live_chat_voice_settings enable row level security;

revoke all on table public.live_chat_voice_settings from public, anon, authenticated;
grant select on table public.live_chat_voice_settings to authenticated;
grant insert (user_id, audience, minimum_fan_level),
  update (user_id, audience, minimum_fan_level)
  on public.live_chat_voice_settings to authenticated;

create policy live_chat_voice_settings_select_own
  on public.live_chat_voice_settings for select to authenticated
  using ((select auth.uid()) = user_id);

create policy live_chat_voice_settings_insert_own
  on public.live_chat_voice_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy live_chat_voice_settings_update_own
  on public.live_chat_voice_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
