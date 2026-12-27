-- SkyFletch accounts and gallery. Paste all of this into Supabase > SQL Editor and press Run, once.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));

create table public.designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  design jsonb not null check (jsonb_typeof(design) = 'object' and octet_length(design::text) < 60000),
  altitude_m real check (altitude_m between 0 and 200000),
  motor text check (char_length(motor) < 60),
  is_public boolean not null default false,
  hidden boolean not null default false, -- set to true here to remove a design from the gallery
  updated_at timestamptz not null default now()
);
create index designs_gallery on public.designs (updated_at desc) where is_public and not hidden;
create index designs_owner on public.designs (user_id);

create table public.reports (
  id bigint generated always as identity primary key,
  design_id uuid not null references public.designs (id) on delete cascade,
  reporter uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (design_id, reporter)
);

-- Who may do what. Row Level Security decides which rows; grants decide which columns.
alter table public.profiles enable row level security;
alter table public.designs enable row level security;
alter table public.reports enable row level security;
revoke all on public.profiles, public.designs, public.reports from anon, authenticated;
grant select (id, username) on public.profiles to anon, authenticated;
grant select on public.designs to anon, authenticated;
grant insert (name, design, altitude_m, motor, is_public) on public.designs to authenticated;
grant update (name, design, altitude_m, motor, is_public) on public.designs to authenticated;
grant delete on public.designs to authenticated;
grant insert (design_id) on public.reports to authenticated;

create policy "usernames are public" on public.profiles for select to anon, authenticated using (true);
create policy "read shared designs or my own" on public.designs for select to anon, authenticated using ((is_public and not hidden) or user_id = (select auth.uid()));
create policy "add my own" on public.designs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change my own" on public.designs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete my own" on public.designs for delete to authenticated using (user_id = (select auth.uid()));
create policy "report a shared design" on public.reports for insert to authenticated with check (reporter = (select auth.uid()) and exists (select 1 from public.designs d where d.id = design_id and d.is_public));

-- A profile is made when someone signs up, using the username they chose.
create function public.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, new.raw_user_meta_data ->> 'username');
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function public.on_signup();

-- Keeps the time honest and stops one person filling the database.
create function public.on_design() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and (select count(*) from public.designs where user_id = new.user_id) >= 50 then
    raise exception 'limit_reached';
  end if;
  return new;
end $$;
create trigger on_design before insert or update on public.designs for each row execute function public.on_design();

-- Lets people delete their account and everything in it.
create function public.delete_my_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.on_signup(), public.on_design(), public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
