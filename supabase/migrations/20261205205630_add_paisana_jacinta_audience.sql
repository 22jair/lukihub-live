alter table public.live_chat_voice_settings
  alter column audience set default 'moderators_and_subscribers',
  add column pj_audience text not null default 'moderators_and_subscribers',
  add column pj_minimum_fan_level integer,
  add constraint live_chat_voice_settings_pj_audience_check check (
    pj_audience in (
      'public', 'moderators', 'subscribers', 'fan_club',
      'moderators_and_subscribers', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    )
  ),
  add constraint live_chat_voice_settings_pj_fan_level_check check (
    case when pj_audience in (
      'fan_club', 'moderators_and_fan_club', 'subscribers_and_fan_club',
      'moderators_and_subscribers_and_fan_club'
    ) then pj_minimum_fan_level is not null and pj_minimum_fan_level between 1 and 999
    else pj_minimum_fan_level is null end
  );

grant insert (pj_audience, pj_minimum_fan_level),
  update (pj_audience, pj_minimum_fan_level)
  on public.live_chat_voice_settings to authenticated;
