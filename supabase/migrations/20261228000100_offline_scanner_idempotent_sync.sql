-- ==============================================================================
-- QuickRSVP Forward-Only Migration: Offline-First Scanner Idempotent Sync
-- Description: Adds idempotency key on event_checkin_activity, exposes
--              share_token/token_hash in list_staff_guests and starts_at in
--              verify_staff_pin, and adds idempotent conflict-aware offline
--              check-in sync RPCs for both Host and Staff scanners.
-- Migration: 20261228000100_offline_scanner_idempotent_sync.sql
-- ==============================================================================

begin;

-- 1. Idempotency key on check-in activity
alter table public.event_checkin_activity
  add column if not exists client_operation_id uuid;

create unique index if not exists event_checkin_activity_client_op_idx
  on public.event_checkin_activity (client_operation_id)
  where client_operation_id is not null;

-- 2. Update verify_staff_pin to include starts_at for dual Hijri/Gregorian header
create or replace function public.verify_staff_pin(p_staff_token text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth record;
  event_row public.events;
begin
  select * into v_auth from private.authorize_staff(p_staff_token, p_pin);

  if v_auth.status = 'invalid_or_expired' then
    return jsonb_build_object('success', false, 'error', 'invalid_or_expired');
  end if;

  if v_auth.status = 'locked_out' then
    return jsonb_build_object(
      'success', false,
      'error', 'locked_out',
      'minutes_remaining', coalesce(v_auth.minutes_remaining, 15),
      'locked_until', v_auth.locked_until
    );
  end if;

  if v_auth.status = 'incorrect_pin' then
    return jsonb_build_object(
      'success', false,
      'error', 'incorrect_pin',
      'attempts_remaining', coalesce(v_auth.attempts_remaining, 0)
    );
  end if;

  select * into event_row from public.events where id = v_auth.event_id;

  return jsonb_build_object(
    'success', true,
    'event_id', event_row.id,
    'event_title', event_row.title,
    'product_id', event_row.product_id,
    'starts_at', event_row.starts_at,
    'label', v_auth.label
  );
end;
$$;

-- 3. Update list_staff_guests to include share_token and token_hash (limit 2500)
create or replace function public.list_staff_guests(
  p_staff_token text,
  p_pin text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth record;
  v_guests jsonb;
begin
  select * into v_auth from private.authorize_staff(p_staff_token, p_pin);

  if v_auth.status <> 'authorized' then
    return jsonb_build_object(
      'status', 'not_authorized',
      'guests', jsonb_build_array()
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'phone', s.phone,
        'allowed_companions', s.allowed_companions,
        'rsvp_status', s.rsvp_status,
        'confirmed_party_size', s.confirmed_party_size,
        'checked_in_count', s.checked_in_count,
        'first_checked_in_at', s.first_checked_in_at,
        'share_token', s.share_token,
        'token_hash', s.token_hash
      ) order by s.name
    ),
    jsonb_build_array()
  ) into v_guests
  from (
    select
      g.id,
      g.name,
      g.phone,
      g.allowed_companions,
      g.rsvp_status,
      g.confirmed_party_size,
      g.checked_in_count,
      g.first_checked_in_at,
      pi.share_token,
      pi.token_hash
    from public.event_guests g
    left join public.personal_invitations pi
      on pi.guest_id = g.id
      and pi.revoked_at is null
    where g.event_id = v_auth.event_id
    order by g.name
    limit 2500
  ) s;

  return jsonb_build_object(
    'status', 'authorized',
    'guests', v_guests
  );
end;
$$;

-- 4. Host idempotent offline-sync RPC
create or replace function public.sync_offline_party_checkin(
  p_event_id uuid,
  p_guest_id uuid,
  p_arriving_count integer,
  p_client_operation_id uuid,
  p_recorded_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.events;
  guest_row public.event_guests;
  previous_count integer;
  v_remaining integer;
  v_applied integer;
  target_count integer;
  activity_action text;
begin
  if auth.uid() is null or public.current_client_id() is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;

  if p_arriving_count is null or p_arriving_count <= 0 then
    raise exception 'Arriving count must be positive.' using errcode = '22023';
  end if;

  if p_client_operation_id is null then
    raise exception 'Client operation id is required.' using errcode = '22023';
  end if;

  select * into event_row
  from public.events
  where id = p_event_id
    and deleted_at is null
    and (client_id = public.current_client_id() or public.is_platform_admin());

  if event_row.id is null then
    raise exception 'Event was not found.' using errcode = '42501';
  end if;

  if private.checkin_event_state(event_row.id) <> 'active' then
    raise exception 'Check-in is unavailable for this Event.' using errcode = '42501';
  end if;

  select * into guest_row
  from public.event_guests
  where id = p_guest_id
    and event_id = p_event_id
  for update;

  if guest_row.id is null then
    raise exception 'Guest was not found for this Event.' using errcode = '42501';
  end if;

  if guest_row.rsvp_status <> 'accepted' then
    raise exception 'Only accepted Guests may be checked in.' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.event_checkin_activity
    where client_operation_id = p_client_operation_id
  ) then
    return jsonb_build_object(
      'status', 'already_applied',
      'applied_count', 0,
      'guest_id', guest_row.id,
      'checked_in_count', guest_row.checked_in_count,
      'confirmed_party_size', guest_row.confirmed_party_size,
      'first_checked_in_at', guest_row.first_checked_in_at,
      'last_checkin_activity_at', guest_row.last_checkin_activity_at
    );
  end if;

  if guest_row.checked_in_count >= guest_row.confirmed_party_size then
    return jsonb_build_object(
      'status', 'already_checked_in',
      'applied_count', 0,
      'guest_id', guest_row.id,
      'checked_in_count', guest_row.checked_in_count,
      'confirmed_party_size', guest_row.confirmed_party_size,
      'first_checked_in_at', guest_row.first_checked_in_at,
      'last_checkin_activity_at', guest_row.last_checkin_activity_at
    );
  end if;

  v_remaining := guest_row.confirmed_party_size - guest_row.checked_in_count;
  v_applied := least(p_arriving_count, v_remaining);
  target_count := guest_row.checked_in_count + v_applied;
  previous_count := guest_row.checked_in_count;

  update public.event_guests
  set checked_in_count = target_count,
      first_checked_in_at = coalesce(first_checked_in_at, p_recorded_at, now()),
      last_checkin_activity_at = now()
  where id = guest_row.id
  returning * into guest_row;

  activity_action := case
    when target_count = guest_row.confirmed_party_size then 'checkin_completed'
    else 'arrival_added'
  end;

  insert into public.event_checkin_activity(
    event_id, client_id, guest_id, actor_user_id, action, previous_count, new_count, client_operation_id
  ) values (
    guest_row.event_id, guest_row.client_id, guest_row.id, auth.uid(),
    activity_action, previous_count, guest_row.checked_in_count, p_client_operation_id
  );

  return jsonb_build_object(
    'status', case when v_applied < p_arriving_count then 'clamped_conflict' else 'applied' end,
    'applied_count', v_applied,
    'guest_id', guest_row.id,
    'checked_in_count', guest_row.checked_in_count,
    'confirmed_party_size', guest_row.confirmed_party_size,
    'first_checked_in_at', guest_row.first_checked_in_at,
    'last_checkin_activity_at', guest_row.last_checkin_activity_at
  );
end;
$$;

-- 5. Staff idempotent offline-sync RPC
create or replace function public.staff_sync_offline_party_checkin(
  p_staff_token text,
  p_pin text,
  p_guest_id uuid,
  p_arriving_count integer,
  p_client_operation_id uuid,
  p_recorded_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth record;
  event_row public.events;
  guest_row public.event_guests;
  previous_count integer;
  v_remaining integer;
  v_applied integer;
  target_count integer;
  activity_action text;
begin
  select * into v_auth from private.authorize_staff(p_staff_token, p_pin);

  if v_auth.status <> 'authorized' then
    return jsonb_build_object('status', 'not_authorized');
  end if;

  if p_arriving_count is null or p_arriving_count <= 0 then
    raise exception 'Arriving count must be positive.' using errcode = '22023';
  end if;

  if p_client_operation_id is null then
    raise exception 'Client operation id is required.' using errcode = '22023';
  end if;

  select * into event_row
  from public.events
  where id = v_auth.event_id;

  if private.checkin_event_state(event_row.id) <> 'active' then
    raise exception 'Check-in is unavailable for this Event.' using errcode = '42501';
  end if;

  select * into guest_row
  from public.event_guests
  where id = p_guest_id
    and event_id = v_auth.event_id
  for update;

  if guest_row.id is null then
    raise exception 'Guest was not found for this Event.' using errcode = '42501';
  end if;

  if guest_row.rsvp_status <> 'accepted' then
    raise exception 'Only accepted Guests may be checked in.' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.event_checkin_activity
    where client_operation_id = p_client_operation_id
  ) then
    return jsonb_build_object(
      'status', 'already_applied',
      'applied_count', 0,
      'guest_id', guest_row.id,
      'checked_in_count', guest_row.checked_in_count,
      'confirmed_party_size', guest_row.confirmed_party_size,
      'first_checked_in_at', guest_row.first_checked_in_at,
      'last_checkin_activity_at', guest_row.last_checkin_activity_at
    );
  end if;

  if guest_row.checked_in_count >= guest_row.confirmed_party_size then
    return jsonb_build_object(
      'status', 'already_checked_in',
      'applied_count', 0,
      'guest_id', guest_row.id,
      'checked_in_count', guest_row.checked_in_count,
      'confirmed_party_size', guest_row.confirmed_party_size,
      'first_checked_in_at', guest_row.first_checked_in_at,
      'last_checkin_activity_at', guest_row.last_checkin_activity_at
    );
  end if;

  v_remaining := guest_row.confirmed_party_size - guest_row.checked_in_count;
  v_applied := least(p_arriving_count, v_remaining);
  target_count := guest_row.checked_in_count + v_applied;
  previous_count := guest_row.checked_in_count;

  update public.event_guests
  set checked_in_count = target_count,
      first_checked_in_at = coalesce(first_checked_in_at, p_recorded_at, now()),
      last_checkin_activity_at = now()
  where id = guest_row.id
  returning * into guest_row;

  activity_action := case
    when target_count = guest_row.confirmed_party_size then 'checkin_completed'
    else 'arrival_added'
  end;

  insert into public.event_checkin_activity(
    event_id, client_id, guest_id, actor_user_id, action, previous_count, new_count, client_operation_id
  ) values (
    guest_row.event_id, guest_row.client_id, guest_row.id, null,
    activity_action, previous_count, guest_row.checked_in_count, p_client_operation_id
  );

  return jsonb_build_object(
    'status', case when v_applied < p_arriving_count then 'clamped_conflict' else 'applied' end,
    'applied_count', v_applied,
    'guest_id', guest_row.id,
    'checked_in_count', guest_row.checked_in_count,
    'confirmed_party_size', guest_row.confirmed_party_size,
    'first_checked_in_at', guest_row.first_checked_in_at,
    'last_checkin_activity_at', guest_row.last_checkin_activity_at
  );
end;
$$;

-- 6. Permissions
revoke all on function public.verify_staff_pin(text, text) from public, anon, authenticated;
grant execute on function public.verify_staff_pin(text, text) to anon, authenticated;

revoke all on function public.list_staff_guests(text, text) from public, anon, authenticated;
grant execute on function public.list_staff_guests(text, text) to anon, authenticated;

revoke all on function public.sync_offline_party_checkin(uuid, uuid, integer, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.sync_offline_party_checkin(uuid, uuid, integer, uuid, timestamptz) to authenticated;

revoke all on function public.staff_sync_offline_party_checkin(text, text, uuid, integer, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.staff_sync_offline_party_checkin(text, text, uuid, integer, uuid, timestamptz) to anon, authenticated;

commit;
