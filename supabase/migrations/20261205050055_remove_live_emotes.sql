alter table public.live_emotes
  add column removed boolean not null default false;

grant update (removed, image) on public.live_emotes to authenticated;
create policy live_emotes_owner_remove on public.live_emotes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and removed and image = '');

create function public.remove_live_emote(p_creator_id text, p_emote_id text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  -- Serialize removal and sound assignment for this account and sticker.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(owner_id::text || ':' || p_creator_id || ':' || p_emote_id, 0)
  );

  insert into public.live_emotes(user_id, creator_id, emote_id, username, removed)
    values(owner_id, p_creator_id, p_emote_id, 'removed', true)
    on conflict (user_id, creator_id, emote_id) do update set removed = true, image = '';

  delete from public.live_emote_sounds
    where user_id = owner_id and creator_id = p_creator_id and emote_id = p_emote_id;
end
$$;

create function public.save_live_emote_sound(
  p_creator_id text, p_emote_id text, p_audio_path text, p_file_name text,
  p_volume integer, p_cooldown integer, p_enabled boolean
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(owner_id::text || ':' || p_creator_id || ':' || p_emote_id, 0)
  );
  if exists (
    select 1 from public.live_emotes
    where user_id = owner_id and creator_id = p_creator_id and emote_id = p_emote_id and removed
  ) then
    raise exception 'El sticker fue quitado de Mis stickers.' using errcode = '23514';
  end if;

  insert into public.live_emote_sounds(
    user_id, creator_id, emote_id, audio_path, file_name, volume, cooldown, enabled
  ) values(owner_id, p_creator_id, p_emote_id, p_audio_path, p_file_name, p_volume, p_cooldown, p_enabled)
  on conflict (user_id, creator_id, emote_id) do update set
    audio_path = excluded.audio_path, file_name = excluded.file_name, volume = excluded.volume,
    cooldown = excluded.cooldown, enabled = excluded.enabled;
end
$$;

revoke all on function public.remove_live_emote(text,text),
  public.save_live_emote_sound(text,text,text,text,integer,integer,boolean) from public, anon;
grant execute on function public.remove_live_emote(text,text),
  public.save_live_emote_sound(text,text,text,text,integer,integer,boolean) to authenticated;
