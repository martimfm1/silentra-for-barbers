begin;

create or replace function public.platform_admin_find_auth_user_by_email(
  p_email text
)
returns table (
  user_id uuid,
  email text,
  email_confirmed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    auth_user.id,
    auth_user.email,
    auth_user.email_confirmed_at
  from auth.users as auth_user
  where nullif(btrim(coalesce(p_email, '')), '') is not null
    and lower(auth_user.email) = lower(btrim(p_email))
  order by auth_user.created_at desc
  limit 2;
$function$;

revoke all on function public.platform_admin_find_auth_user_by_email(text)
  from public, anon, authenticated;
grant execute on function public.platform_admin_find_auth_user_by_email(text)
  to service_role;

notify pgrst, 'reload schema';

commit;
