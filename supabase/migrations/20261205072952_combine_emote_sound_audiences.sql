alter table public.live_emote_sounds
  drop constraint live_emote_sounds_audience_check,
  drop constraint live_emote_sounds_minimum_fan_level_check,
  add constraint live_emote_sounds_audience_check check (
    audience in (
      'public', 'moderators', 'subscribers', 'fan_club',
      'moderators_and_subscribers', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    )
  ),
  add constraint live_emote_sounds_minimum_fan_level_check check (
    case when audience in (
      'fan_club', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    ) then minimum_fan_level is not null and minimum_fan_level between 1 and 999
    else minimum_fan_level is null end
  );
