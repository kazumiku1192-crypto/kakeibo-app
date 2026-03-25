create extension if not exists pgcrypto;

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.family_members (
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  entry_year int not null,
  entry_month int not null,
  entry_day int not null,
  expense numeric not null default 0,
  income numeric not null default 0,
  memo text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.ledger_entries enable row level security;

create policy "family members can read families"
on public.families
for select
using (
  exists (
    select 1
    from public.family_members
    where family_members.family_id = families.id
      and family_members.user_id = auth.uid()
  )
);

create policy "family creators can read families"
on public.families
for select
using (created_by = auth.uid());

create policy "users can create families"
on public.families
for insert
with check (created_by = auth.uid());

create policy "members can read memberships"
on public.family_members
for select
using (user_id = auth.uid());

create policy "users can join families"
on public.family_members
for insert
with check (user_id = auth.uid());

create policy "family members can read entries"
on public.ledger_entries
for select
using (
  exists (
    select 1
    from public.family_members
    where family_members.family_id = ledger_entries.family_id
      and family_members.user_id = auth.uid()
  )
);

create policy "family members can create entries"
on public.ledger_entries
for insert
with check (
  created_by = auth.uid()
  and exists (
    select 1
    from public.family_members
    where family_members.family_id = ledger_entries.family_id
      and family_members.user_id = auth.uid()
  )
);

create policy "family members can update entries"
on public.ledger_entries
for update
using (
  exists (
    select 1
    from public.family_members
    where family_members.family_id = ledger_entries.family_id
      and family_members.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.family_members
    where family_members.family_id = ledger_entries.family_id
      and family_members.user_id = auth.uid()
  )
);

create policy "family members can delete entries"
on public.ledger_entries
for delete
using (
  exists (
    select 1
    from public.family_members
    where family_members.family_id = ledger_entries.family_id
      and family_members.user_id = auth.uid()
  )
);

create or replace function public.join_family_by_invite(input_invite_code text)
returns setof public.families
language plpgsql
security definer
set search_path = public
as $$
declare
  target_family public.families;
begin
  select *
  into target_family
  from public.families
  where invite_code = upper(trim(input_invite_code))
  limit 1;

  if target_family.id is null then
    raise exception '招待コードが見つかりません。';
  end if;

  insert into public.family_members (family_id, user_id, role)
  values (target_family.id, auth.uid(), 'member')
  on conflict (family_id, user_id) do nothing;

  return query
  select *
  from public.families
  where id = target_family.id;
end;
$$;

grant execute on function public.join_family_by_invite(text) to authenticated;
