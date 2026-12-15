-- Transactional integration test. All fixtures are discarded by ROLLBACK.
begin;

insert into auth.users(id) values
  ('fa000000-0000-4000-8000-000000000001'),
  ('fa000000-0000-4000-8000-000000000002');
insert into public.live_audio_assets(user_id, audio_path, file_name) values
  ('fa000000-0000-4000-8000-000000000001', 'fa000000-0000-4000-8000-000000000001/fa000000-0000-4000-8000-000000000011.mp3', 'first.mp3'),
  ('fa000000-0000-4000-8000-000000000001', 'fa000000-0000-4000-8000-000000000001/fa000000-0000-4000-8000-000000000012.mp3', 'unassigned.mp3'),
  ('fa000000-0000-4000-8000-000000000002', 'fa000000-0000-4000-8000-000000000002/fa000000-0000-4000-8000-000000000022.mp3', 'other.mp3');
insert into public.live_gift_sounds(user_id, gift_id, audio_path) values
  ('fa000000-0000-4000-8000-000000000001', '5655', 'fa000000-0000-4000-8000-000000000001/fa000000-0000-4000-8000-000000000011.mp3'),
  ('fa000000-0000-4000-8000-000000000002', '5655', 'fa000000-0000-4000-8000-000000000002/fa000000-0000-4000-8000-000000000022.mp3');
insert into public.live_overlay_links(id, user_id, kind, link_token) values
  ('fa000000-0000-4000-8000-000000000031', 'fa000000-0000-4000-8000-000000000001', 'emote-audio', repeat('c',64));
insert into public.live_overlay_links(user_id, kind, backend_session_id, backend_control_token, backend_view_token) values
  ('fa000000-0000-4000-8000-000000000001', 'gift-jar', 'fa000000-0000-4000-8000-000000000041', repeat('d',64), repeat('e',64));

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.live_gift_sounds) <> 1 then
    raise exception 'A user can read another account gift rules';
  end if;
  if (select audience from public.live_gift_sounds) <> 'moderators_and_subscribers' then
    raise exception 'New rules do not share the sticker default audience';
  end if;
  update public.live_gift_sounds set volume = 45 where gift_id = '5655';
  if not found then raise exception 'Owner could not edit their rule'; end if;
  begin
    insert into public.live_gift_sounds(user_id, gift_id, audio_path) values
      ('fa000000-0000-4000-8000-000000000002', '7', 'fa000000-0000-4000-8000-000000000002/fa000000-0000-4000-8000-000000000022.mp3');
    raise exception 'Cross-account insert was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.live_gift_sounds set audio_path = 'fa000000-0000-4000-8000-000000000002/fa000000-0000-4000-8000-000000000022.mp3';
    raise exception 'Foreign-account audio was allowed';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.live_gift_sounds set user_id = 'fa000000-0000-4000-8000-000000000002';
    raise exception 'Ownership reassignment was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.live_gift_sounds set volume = 101;
    raise exception 'Invalid volume was allowed';
  exception when check_violation then null;
  end;
  begin
    update public.live_gift_sounds set audience = 'unknown';
    raise exception 'Unknown audience was allowed';
  exception when check_violation then null;
  end;
  begin
    update public.live_gift_sounds set audience = 'fan_club', minimum_fan_level = null;
    raise exception 'Fan club without a level was allowed';
  exception when check_violation then null;
  end;
  begin
    update public.live_gift_sounds set audience = 'fan_club', minimum_fan_level = 1000;
    raise exception 'Out of range fan level was allowed';
  exception when check_violation then null;
  end;
  begin
    update public.live_gift_sounds set audience = 'public', minimum_fan_level = 20;
    raise exception 'Public audience with redundant fan level was allowed';
  exception when check_violation then null;
  end;
  update public.live_gift_sounds set audience = 'moderators_and_fan_club', minimum_fan_level = 20;
  delete from public.live_gift_sounds where user_id = 'fa000000-0000-4000-8000-000000000002';
  if found then raise exception 'Cross-account delete was allowed'; end if;
end
$$;

reset role;
set local role anon;
select set_config('request.headers', '{"x-overlay-id":"fa000000-0000-4000-8000-000000000031","x-overlay-key":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"}', true);
do $$
declare source jsonb;
begin
  source := public.emote_audio_source('fa000000-0000-4000-8000-000000000031', repeat('c',64));
  if jsonb_array_length(source->'giftRules') <> 1 or source->'giftRules'->0->>'giftId' <> '5655' then
    raise exception 'Source did not receive only its own gift rules';
  end if;
  if source->'giftRules'->0->>'volume' <> '45' then raise exception 'Volume did not persist'; end if;
  if source->'giftRules'->0->>'audience' <> 'moderators_and_fan_club'
    or source->'giftRules'->0->>'minimumFanLevel' <> '20' then
    raise exception 'Source did not receive the saved audience';
  end if;
  if public.emote_audio_source('fa000000-0000-4000-8000-000000000031', repeat('f',64)) is not null then
    raise exception 'Invalid source key was allowed';
  end if;
  if not live_private.can_read_emote_audio('fa000000-0000-4000-8000-000000000001/fa000000-0000-4000-8000-000000000011.mp3') then
    raise exception 'Gift-only audio could not be signed';
  end if;
  if live_private.can_read_emote_audio('fa000000-0000-4000-8000-000000000001/fa000000-0000-4000-8000-000000000012.mp3') then
    raise exception 'Unassigned audio could be signed';
  end if;
  if live_private.can_read_emote_audio('fa000000-0000-4000-8000-000000000002/fa000000-0000-4000-8000-000000000022.mp3') then
    raise exception 'Another account audio could be signed';
  end if;
  begin
    perform * from public.live_gift_sounds;
    raise exception 'Anonymous access to gift rules table was allowed';
  exception when insufficient_privilege then null;
  end;
end
$$;

reset role;
delete from public.live_gift_sounds where user_id = 'fa000000-0000-4000-8000-000000000001';
do $$
begin
  if not exists (select 1 from public.live_audio_assets where user_id = 'fa000000-0000-4000-8000-000000000001') then
    raise exception 'Deleting a rule removed the audio library';
  end if;
end
$$;
rollback;
