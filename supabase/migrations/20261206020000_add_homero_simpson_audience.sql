alter table public.live_chat_voice_settings
  alter column audience set default 'moderators_and_subscribers',
  add column hs_audience text not null default 'moderators_and_subscribers',
  add column hs_minimum_fan_level integer,
  add constraint live_chat_voice_settings_hs_audience_check check (
    hs_audience in (
      'public', 'moderators', 'subscribers', 'fan_club',
      'moderators_and_subscribers', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    )
  ),
  add constraint live_chat_voice_settings_hs_fan_level_check check (
    case when hs_audience in (
      'fan_club', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    ) then hs_minimum_fan_level is not null and hs_minimum_fan_level between 1 and 999
    else hs_minimum_fan_level is null end
  );

grant insert (hs_audience, hs_minimum_fan_level),
  update (hs_audience, hs_minimum_fan_level)
  on public.live_chat_voice_settings to authenticated;
