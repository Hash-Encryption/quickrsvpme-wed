-- ==============================================================================
-- QuickRSVP Forward-Only Migration: P0 Fixes (Stable Guest Links, Manual Check-In,
-- and Clean Staff Token Overload)
-- ==============================================================================

begin;

-- 1. Persist non-rotating share_token on personal_invitations (owner-only via RLS)
alter table public.personal_invitations
  add column if not exists share_token text;

-- Update create_event_guest to store share_token alongside token_hash
create or replace function public.create_event_guest(
  p_event_id uuid,
  p_name text,
  p_phone text default null,
  p_allowed_companions integer default 0,
  p_invitation_variant_override text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  guest public.event_guests;
  invitation public.personal_invitations;
  raw_token text := private.new_invitation_token();
begin
  if not exists (
    select 1 from public.events
    where id = p_event_id
      and client_id = public.current_client_id()
      and deleted_at is null
  ) then
    raise exception 'Event was not found.' using errcode = '42501';
  end if;

  insert into public.event_guests(
    event_id, client_id, name, phone, allowed_companions, invitation_variant_override
  ) values (
    p_event_id, public.current_client_id(), btrim(p_name),
    nullif(btrim(p_phone), ''), p_allowed_companions, p_invitation_variant_override
  )
  returning * into guest;

  insert into public.personal_invitations(
    event_id, client_id, guest_id, token_hash, share_token
  ) values (
    p_event_id, guest.client_id, guest.id, private.token_hash(raw_token), raw_token
  )
  returning * into invitation;

  return jsonb_build_object(
    'guest', to_jsonb(guest),
    'invitation_id', invitation.id,
    'token', raw_token
  );
end;
$$;

-- Update rotate_personal_invitation to store the new share_token alongside token_hash
create or replace function public.rotate_personal_invitation(p_guest_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_token text := private.new_invitation_token();
begin
  update public.personal_invitations
  set token_hash = private.token_hash(raw_token),
      share_token = raw_token,
      revoked_at = null,
      first_opened_at = null,
      last_opened_at = null,
      open_count = 0,
      updated_at = now()
  where guest_id = p_guest_id
    and client_id = public.current_client_id();

  if not found then
    raise exception 'Invitation was not found.' using errcode = '42501';
  end if;

  return raw_token;
end;
$$;

-- Update review_general_invitation_request so approved guests also get share_token
create or replace function public.review_general_invitation_request(
  p_event_id uuid,
  p_request_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.events;
  request public.general_invitation_requests;
  guest public.event_guests;
  invitation public.personal_invitations;
  raw_token text;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.' using errcode = '22023';
  end if;

  select * into event_row
  from public.events e
  where e.id = p_event_id
    and e.deleted_at is null
    and (e.client_id = public.current_client_id() or public.is_platform_admin());

  if event_row.id is null then
    raise exception 'Event was not found.' using errcode = '42501';
  end if;
  if event_row.lifecycle_status not in ('planning', 'active') then
    raise exception 'Ended, archived, cancelled, and soft-deleted Events are read-only.' using errcode = '42501';
  end if;

  select * into request
  from public.general_invitation_requests r
  where r.id = p_request_id
    and r.event_id = p_event_id
  for update;

  if request.id is null then
    raise exception 'General invitation request was not found.' using errcode = '42501';
  end if;

  if request.state = p_decision then
    return jsonb_build_object(
      'request_id', request.id,
      'state', request.state,
      'guest_id', request.guest_id,
      'token', null
    );
  end if;
  if request.state <> 'awaiting' then
    raise exception 'General invitation request has already been reviewed.' using errcode = '22023';
  end if;

  if p_decision = 'rejected' then
    update public.general_invitation_requests
    set state = 'rejected', reviewed_by = auth.uid(), reviewed_at = now()
    where id = request.id
    returning * into request;

    return jsonb_build_object(
      'request_id', request.id,
      'state', request.state,
      'guest_id', null,
      'token', null
    );
  end if;

  raw_token := private.new_invitation_token();
  insert into public.event_guests(
    event_id, client_id, source, general_request_id,
    name, phone, allowed_companions
  ) values (
    request.event_id, request.client_id, 'general_invite', request.id,
    request.name, request.phone, event_row.general_invite_allowed_companions
  )
  returning * into guest;

  insert into public.personal_invitations(
    event_id, client_id, guest_id, token_hash, share_token
  ) values (
    request.event_id, request.client_id, guest.id, private.token_hash(raw_token), raw_token
  )
  returning * into invitation;

  update public.general_invitation_requests
  set state = 'approved', guest_id = guest.id,
      reviewed_by = auth.uid(), reviewed_at = now()
  where id = request.id
  returning * into request;

  return jsonb_build_object(
    'request_id', request.id,
    'state', request.state,
    'guest_id', guest.id,
    'invitation_id', invitation.id,
    'token', raw_token
  );
end;
$$;

-- 2. Owner-scoped manual check-in RPCs (by guest_id, never token_hash)
create or replace function public.resolve_checkin_by_guest_id(
  p_event_id uuid,
  p_guest_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  guest_row public.event_guests;
  event_row public.events;
  event_state text;
begin
  if auth.uid() is null or public.current_client_id() is null then
    return jsonb_build_object('status', 'not_authorized');
  end if;

  select * into guest_row
  from public.event_guests
  where id = p_guest_id;

  if guest_row.id is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if guest_row.client_id <> public.current_client_id() then
    return jsonb_build_object('status', 'not_authorized');
  end if;
  if p_event_id is not null and guest_row.event_id <> p_event_id then
    return jsonb_build_object('status', 'wrong_event');
  end if;

  select * into event_row
  from public.events
  where id = guest_row.event_id;

  event_state := private.checkin_event_state(event_row.id);
  if event_state <> 'active' then
    return jsonb_build_object('status', event_state);
  end if;

  return private.checkin_guest_payload(guest_row, event_row);
end;
$$;

create or replace function public.check_in_party_members_by_guest_id(
  p_event_id uuid,
  p_guest_id uuid,
  p_arriving_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  guest_row public.event_guests;
begin
  if auth.uid() is null or public.current_client_id() is null then
    raise exception 'Authentication is required.' using errcode = '42501';
  end if;
  if p_arriving_count is null or p_arriving_count <= 0 then
    raise exception 'Arriving count must be positive.' using errcode = '22023';
  end if;

  select * into guest_row
  from public.event_guests
  where id = p_guest_id;

  if guest_row.id is null or guest_row.client_id <> public.current_client_id() then
    raise exception 'Guest was not found for this Client.' using errcode = '42501';
  end if;
  if p_event_id is not null and guest_row.event_id <> p_event_id then
    raise exception 'Guest belongs to another Event.' using errcode = '42501';
  end if;

  return private.apply_guest_checkin(guest_row.id, p_arriving_count, 'arrival');
end;
$$;

-- 3. Staff-scoped manual check-in RPCs (Token + PIN + guest_id, no raw guest token)
create or replace function public.resolve_staff_checkin_by_guest_id(
  p_staff_token text,
  p_pin text,
  p_guest_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth record;
  guest_row public.event_guests;
  event_row public.events;
  event_state text;
begin
  select * into v_auth from private.authorize_staff(p_staff_token, p_pin);

  if v_auth.status <> 'authorized' then
    return jsonb_build_object('status', 'not_authorized');
  end if;

  select * into guest_row
  from public.event_guests
  where id = p_guest_id;

  if guest_row.id is null then
    return jsonb_build_object('status', 'invalid');
  end if;

  if guest_row.event_id <> v_auth.event_id then
    return jsonb_build_object('status', 'wrong_event');
  end if;

  select * into event_row
  from public.events
  where id = guest_row.event_id;

  event_state := private.checkin_event_state(event_row.id);
  if event_state <> 'active' then
    return jsonb_build_object('status', event_state);
  end if;

  return private.checkin_guest_payload(guest_row, event_row);
end;
$$;

create or replace function public.staff_check_in_party_members_by_guest_id(
  p_staff_token text,
  p_pin text,
  p_guest_id uuid,
  p_arriving_count integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auth record;
  guest_row public.event_guests;
  event_row public.events;
  previous_count integer;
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

  select * into guest_row
  from public.event_guests
  where id = p_guest_id
  for update;

  if guest_row.id is null then
    raise exception 'Guest was not found.' using errcode = '42501';
  end if;

  if guest_row.event_id <> v_auth.event_id then
    raise exception 'Guest belongs to another Event.' using errcode = '42501';
  end if;

  select * into event_row
  from public.events
  where id = v_auth.event_id;

  if private.checkin_event_state(event_row.id) <> 'active' then
    raise exception 'Check-in is unavailable for this Event.' using errcode = '42501';
  end if;

  if guest_row.rsvp_status <> 'accepted' then
    raise exception 'Only accepted Guests may be checked in.' using errcode = '42501';
  end if;

  target_count := guest_row.checked_in_count + p_arriving_count;
  if target_count > guest_row.confirmed_party_size then
    raise exception 'Checked-in count is outside the confirmed party size.' using errcode = '22023';
  end if;

  if target_count = guest_row.checked_in_count then
    return private.checkin_guest_payload(guest_row, event_row);
  end if;

  previous_count := guest_row.checked_in_count;
  update public.event_guests
  set checked_in_count = target_count,
      first_checked_in_at = coalesce(first_checked_in_at, now()),
      last_checkin_activity_at = now()
  where id = guest_row.id
  returning * into guest_row;

  activity_action := case
    when target_count = guest_row.confirmed_party_size then 'checkin_completed'
    else 'arrival_added'
  end;

  insert into public.event_checkin_activity(
    event_id, client_id, guest_id, actor_user_id, action, previous_count, new_count
  ) values (
    guest_row.event_id, guest_row.client_id, guest_row.id, null,
    activity_action, previous_count, guest_row.checked_in_count
  );

  return private.checkin_guest_payload(guest_row, event_row);
end;
$$;

-- 4. Drop obsolete 3-argument create_event_staff_token overload
drop function if exists public.create_event_staff_token(uuid, text, timestamptz);

-- 5. Permissions
revoke all on function public.resolve_checkin_by_guest_id(uuid, uuid) from public, anon, authenticated;
grant execute on function public.resolve_checkin_by_guest_id(uuid, uuid) to authenticated;

revoke all on function public.check_in_party_members_by_guest_id(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.check_in_party_members_by_guest_id(uuid, uuid, integer) to authenticated;

revoke all on function public.resolve_staff_checkin_by_guest_id(text, text, uuid) from public, anon, authenticated;
grant execute on function public.resolve_staff_checkin_by_guest_id(text, text, uuid) to anon, authenticated;

revoke all on function public.staff_check_in_party_members_by_guest_id(text, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.staff_check_in_party_members_by_guest_id(text, text, uuid, integer) to anon, authenticated;

commit;
