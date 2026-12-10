create table if not exists public.trip_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) between 20 and 64),
  event_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.trip_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.group_messages (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.trip_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  body text not null default '' check (char_length(body) <= 1200),
  shared_event jsonb,
  created_at timestamptz not null default now(),
  check (char_length(body) > 0 or shared_event is not null)
);

create index if not exists group_messages_group_created_idx
  on public.group_messages (group_id, created_at desc);

create or replace function public.is_trip_group_member(target_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.group_members
    where group_id = target_group and user_id = auth.uid()
  );
$$;

create or replace function public.join_trip_group(code text, member_name text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_group uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required to join a group.';
  end if;
  if char_length(trim(member_name)) not between 1 and 40 then
    raise exception 'Your display name must be 1 to 40 characters.';
  end if;

  select id into target_group
  from public.trip_groups
  where invite_code = trim(code);

  if target_group is null then
    raise exception 'That invite link is invalid or the group no longer exists.';
  end if;

  insert into public.group_members (group_id, user_id, display_name)
  values (target_group, auth.uid(), trim(member_name))
  on conflict (group_id, user_id)
  do update set display_name = excluded.display_name;

  return target_group;
end;
$$;

alter table public.trip_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;

drop policy if exists "Members can view their groups" on public.trip_groups;
create policy "Members can view their groups"
  on public.trip_groups for select to authenticated
  using (created_by = auth.uid() or public.is_trip_group_member(id));

drop policy if exists "Authenticated users can create groups" on public.trip_groups;
create policy "Authenticated users can create groups"
  on public.trip_groups for insert to authenticated
  with check (created_by = auth.uid());

drop policy if exists "Group creators can update their groups" on public.trip_groups;
create policy "Group creators can update their groups"
  on public.trip_groups for update to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

drop policy if exists "Group members can view membership" on public.group_members;
create policy "Group members can view membership"
  on public.group_members for select to authenticated
  using (user_id = auth.uid() or public.is_trip_group_member(group_id));

drop policy if exists "Group creators can add themselves" on public.group_members;
create policy "Group creators can add themselves"
  on public.group_members for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.trip_groups
      where id = group_id and created_by = auth.uid()
    )
  );

drop policy if exists "Members can read group messages" on public.group_messages;
create policy "Members can read group messages"
  on public.group_messages for select to authenticated
  using (public.is_trip_group_member(group_id));

drop policy if exists "Members can send group messages" on public.group_messages;
create policy "Members can send group messages"
  on public.group_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_trip_group_member(group_id));

grant select, insert, update on public.trip_groups to authenticated;
grant select, insert on public.group_members to authenticated;
grant select, insert on public.group_messages to authenticated;
grant usage, select on sequence public.group_messages_id_seq to authenticated;
revoke all on function public.is_trip_group_member(uuid) from public, anon;
revoke all on function public.join_trip_group(text, text) from public, anon;
grant execute on function public.is_trip_group_member(uuid) to authenticated;
grant execute on function public.join_trip_group(text, text) to authenticated;

-- Enable anonymous sign-ins in Supabase Auth before using shared groups.
