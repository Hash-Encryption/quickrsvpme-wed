-- Additive, non-destructive performance indexes identified in the forensic audit.
-- Targets hot foreign keys, dashboard/planner sort paths, guest filters, and RLS columns.

begin;

create index if not exists events_client_active_created_idx
  on public.events (client_id, created_at desc)
  where deleted_at is null;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'events'
      and column_name = 'source_draft_id'
  ) then
    execute 'create index if not exists events_source_draft_id_idx on public.events (source_draft_id) where source_draft_id is not null';
  end if;
end;
$$;

create index if not exists design_drafts_client_updated_idx
  on public.design_drafts (client_id, updated_at desc);

create index if not exists event_guests_event_rsvp_idx
  on public.event_guests (event_id, rsvp_status);

create index if not exists event_guest_tag_assignments_event_idx
  on public.event_guest_tag_assignments (event_id);

create index if not exists invitation_assets_event_id_idx
  on public.invitation_assets (event_id)
  where event_id is not null;

create index if not exists invitation_assets_draft_id_idx
  on public.invitation_assets (draft_id)
  where draft_id is not null;

create index if not exists wedding_event_configs_artwork_asset_idx
  on public.wedding_event_configs (artwork_asset_id)
  where artwork_asset_id is not null;

create index if not exists event_staff_tokens_client_id_idx
  on public.event_staff_tokens (client_id);

create index if not exists general_invitation_requests_client_id_idx
  on public.general_invitation_requests (client_id);

create index if not exists event_checkin_activity_guest_id_idx
  on public.event_checkin_activity (guest_id);

commit;
