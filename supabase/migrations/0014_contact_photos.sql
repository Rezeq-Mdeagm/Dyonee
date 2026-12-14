-- A photo for each customer, kept in a private storage bucket.
-- Files live at <account id>/<contact id>-<time>.jpg, so access follows the account.
alter table contacts add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contact-photos', 'contact-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Turns the first folder of a path into an account id, or null when it isn't one.
create or replace function photo_account(p_name text) returns uuid
language plpgsql immutable set search_path = public as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;

drop policy if exists "members see contact photos" on storage.objects;
drop policy if exists "editors add contact photos" on storage.objects;
drop policy if exists "editors change contact photos" on storage.objects;
drop policy if exists "editors delete contact photos" on storage.objects;
create policy "members see contact photos" on storage.objects for select to authenticated
  using (bucket_id = 'contact-photos' and is_member(photo_account(name)));
create policy "editors add contact photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'contact-photos' and can_edit(photo_account(name)));
create policy "editors change contact photos" on storage.objects for update to authenticated
  using (bucket_id = 'contact-photos' and can_edit(photo_account(name)))
  with check (bucket_id = 'contact-photos' and can_edit(photo_account(name)));
create policy "editors delete contact photos" on storage.objects for delete to authenticated
  using (bucket_id = 'contact-photos' and can_edit(photo_account(name)));

-- contact_balances and the debt lists read contacts through embedded selects, so nothing else changes.
