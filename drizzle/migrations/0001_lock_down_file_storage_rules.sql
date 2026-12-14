drop policy "Anyone can open published files" on storage.objects;
drop policy "Guests upload submission files" on storage.objects;
drop policy "Signed-in open published files, moderators open submissions" on storage.objects;
drop policy "Signed-in upload submissions, moderators publish files" on storage.objects;

create policy "Moderators open files" on storage.objects for select to authenticated
  using (bucket_id in ('resources', 'submissions') and (select public.has_role((select auth.uid()), 'admin')));
create policy "Moderators add files" on storage.objects for insert to authenticated
  with check (bucket_id in ('resources', 'submissions') and (select public.has_role((select auth.uid()), 'admin')));