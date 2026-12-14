alter table public.subjects add column branches text[] not null default '{}';
update public.subjects set branches = array[branch];
alter table public.subjects alter column branch set default '';
comment on column public.subjects.branch is 'DEPRECATED: replaced by branches';
create index subjects_branches_idx on public.subjects using gin (branches);
create index subjects_year_idx on public.subjects (year);