-- Permite conservar el diseño de fondo del estilo como una elección guardada.
create or replace function public.valid_live_fortune_settings(settings jsonb) returns boolean
language plpgsql immutable strict set search_path = '' as $$
begin
  if jsonb_typeof(settings) is distinct from 'object'
    or jsonb_typeof(settings->'categories') is distinct from 'array' then
    return false;
  end if;
  return (
    settings - array['theme', 'categories', 'background'] = '{}'::jsonb
    and (not (settings ? 'background') or (
      jsonb_typeof(settings->'background') = 'string'
      and (settings->>'background' in ('theme', 'transparent') or settings->>'background' ~ '^#[a-fA-F0-9]{6}$')
    ))
    and settings->>'theme' in ('classic', 'christmas')
    and jsonb_array_length(settings->'categories') between 1 and 6
    and settings->'categories' <@ '["amor","navidad","humor","suerte","motivacion","amistad"]'::jsonb
    and (select count(distinct value) from jsonb_array_elements_text(settings->'categories'))
      = jsonb_array_length(settings->'categories')
  ) is true;
end;
$$;
