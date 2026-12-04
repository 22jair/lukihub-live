alter policy live_overlay_links_source_read on public.live_overlay_links
  using (
    link_token = (
      select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb
        ->> 'x-overlay-key'
    )
  );
