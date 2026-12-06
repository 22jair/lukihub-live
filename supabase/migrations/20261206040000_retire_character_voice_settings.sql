-- One-time conversion of the old character-specific settings. Runtime code only
-- reads voice_rules; existing JSON rules take precedence over the copied values.
update public.live_chat_voice_settings
set voice_rules = jsonb_build_object(
  'paisana_jacinta', jsonb_build_object(
    'audience', pj_audience, 'minimumFanLevel', pj_minimum_fan_level
  ),
  'homero_simpson', jsonb_build_object(
    'audience', hs_audience, 'minimumFanLevel', hs_minimum_fan_level
  )
) || voice_rules;

alter table public.live_chat_voice_settings
  drop column pj_audience,
  drop column pj_minimum_fan_level,
  drop column hs_audience,
  drop column hs_minimum_fan_level;
