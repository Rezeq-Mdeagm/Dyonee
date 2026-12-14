-- The admin address can only get an account through Google sign-in (which proves Google owns
-- the mailbox). Email + password sign-up with that address is refused.
create or replace function public.block_admin_password_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.admins a where a.email = lower(new.email))
     and coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'google' then
    raise exception 'This email can only sign in with Google';
  end if;
  return new;
end $$;

drop trigger if exists block_admin_password_signup on auth.users;
create trigger block_admin_password_signup before insert on auth.users
for each row execute function public.block_admin_password_signup();
revoke execute on function public.block_admin_password_signup from public, anon, authenticated;
