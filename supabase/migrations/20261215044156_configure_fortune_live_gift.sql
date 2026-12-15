-- Solo se guarda la regla del regalo. La cola sigue en memoria.
create or replace function public.valid_live_fortune_settings(settings jsonb) returns boolean
language plpgsql immutable strict set search_path = '' as $$
begin
  if jsonb_typeof(settings) is distinct from 'object'
    or jsonb_typeof(settings->'categories') is distinct from 'array' then
    return false;
  end if;
  return (
    settings - array['theme', 'categories', 'background', 'gift'] = '{}'::jsonb
    and (not (settings ? 'background') or (
      jsonb_typeof(settings->'background') = 'string'
      and (settings->>'background' in ('theme', 'transparent') or settings->>'background' ~ '^#[a-fA-F0-9]{6}$')
    ))
    and (not (settings ? 'gift') or settings->'gift' = 'null'::jsonb or (
      jsonb_typeof(settings->'gift') = 'object'
      and (settings->'gift') - array['id', 'name'] = '{}'::jsonb
      and jsonb_typeof(settings->'gift'->'id') = 'string'
      and settings->'gift'->>'id' ~ '^[0-9]{1,20}$'
      and jsonb_typeof(settings->'gift'->'name') = 'string'
      and length(btrim(settings->'gift'->>'name')) between 1 and 80
      and not (settings->'gift'->>'name' ~ '[[:cntrl:]]')
    ))
    and settings->>'theme' in ('classic', 'christmas')
    and jsonb_array_length(settings->'categories') between 1 and 6
    and settings->'categories' <@ '["amor","navidad","humor","suerte","motivacion","amistad"]'::jsonb
    and (select count(distinct value) from jsonb_array_elements_text(settings->'categories'))
      = jsonb_array_length(settings->'categories')
  ) is true;
end;
$$;
