create function public.remove_live_emotes(p_emotes jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  sticker record;
begin
  if jsonb_typeof(p_emotes) is distinct from 'array' then
    raise exception 'Selecciona los stickers que quieres quitar.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_emotes) not between 1 and 1500 then
    raise exception 'Cantidad de stickers no válida.' using errcode = '22023';
  end if;

  -- Keep lock acquisition ordered for simultaneous removals in the same account.
  for sticker in
    select distinct "creatorId", "emoteId"
    from jsonb_to_recordset(p_emotes) as item("creatorId" text, "emoteId" text)
    order by "creatorId", "emoteId"
  loop
    perform public.remove_live_emote(sticker."creatorId", sticker."emoteId");
  end loop;
end
$$;

revoke all on function public.remove_live_emotes(jsonb) from public, anon;
grant execute on function public.remove_live_emotes(jsonb) to authenticated;
