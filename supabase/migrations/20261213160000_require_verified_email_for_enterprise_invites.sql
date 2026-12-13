begin;
create or replace function public.enterprise_accept_team_invite(p_token_hash text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_email text; v_invite public.enterprise_team_invites%rowtype; v_scope uuid;
begin
  if v_actor is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select lower(u.email) into v_email from auth.users u
   where u.id=v_actor and u.email_confirmed_at is not null;
  if v_email is null then raise exception 'verified_email_required' using errcode='42501'; end if;
  select * into v_invite from public.enterprise_team_invites
   where token_hash=p_token_hash and email=v_email and accepted_at is null
     and revoked_at is null and expires_at>now()
   for update;
  if not found then raise exception 'invite_invalid_expired_or_email_mismatch' using errcode='22023'; end if;
  if exists(select 1 from public.users u where u.id=v_actor and u.barbershop_id is not null) then
    raise exception 'user_already_belongs_to_an_organization' using errcode='42501';
  end if;
  perform set_config('app.silentra_invite_join','true',true);
  update public.users set barbershop_id=v_invite.barbershop_id,role='barber'
   where id=v_actor and barbershop_id is null;
  if not found then raise exception 'user_profile_not_found' using errcode='P0002'; end if;
  insert into public.enterprise_member_scopes(barbershop_id,user_id,role_id,scope_type,created_by)
  values(v_invite.barbershop_id,v_actor,v_invite.role_id,v_invite.scope_type,v_invite.invited_by)
  on conflict(barbershop_id,user_id) do update set role_id=excluded.role_id,scope_type=excluded.scope_type
  returning id into v_scope;
  delete from public.enterprise_member_scope_locations where membership_scope_id=v_scope;
  if v_invite.scope_type='locations' then
    insert into public.enterprise_member_scope_locations(membership_scope_id,barbershop_id,location_id)
    select v_scope,v_invite.barbershop_id,x from unnest(v_invite.location_ids) x;
  end if;
  update public.enterprise_team_invites set accepted_at=now(),accepted_by=v_actor where id=v_invite.id;
  insert into public.enterprise_team_audit(barbershop_id,actor_id,target_user_id,invite_id,operation,details)
  values(v_invite.barbershop_id,v_actor,v_actor,v_invite.id,'invite.accepted','{}'::jsonb);
  return v_invite.barbershop_id;
end;
$$;
notify pgrst,'reload schema';
commit;
