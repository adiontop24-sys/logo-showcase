-- A student may propose a brand-new subject while contributing a PDF. The
-- subject waits as 'pending' until a moderator approves it together with the
-- upload, then it becomes 'approved' and shows up in the public listings.
alter table public.subjects
  add column if not exists status public.resource_status not null default 'approved';

grant insert on public.subjects to anon;

-- The public only ever sees published subjects.
drop policy if exists "Anyone can view subjects" on public.subjects;
create policy "Anyone can view subjects" on public.subjects
  for select to anon using (status = 'approved');

-- Guests may propose a subject, but only in the pending state.
drop policy if exists "Guests propose pending subjects" on public.subjects;
create policy "Guests propose pending subjects" on public.subjects
  for insert to anon with check (status = 'pending');

notify pgrst, 'reload schema';
