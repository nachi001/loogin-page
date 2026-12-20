create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null,
    email text not null unique,
    created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
    on public.profiles
    for select
    to authenticated
    using ((select auth.uid()) = id);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, username, email)
    values (
        new.id,
        coalesce(nullif(trim(new.raw_user_meta_data ->> 'username'), ''), 'Member'),
        new.email
    )
    on conflict (id) do update
        set username = excluded.username,
            email = excluded.email;

    return new;
end;
$$;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup
    after insert or update of email on auth.users
    for each row execute procedure public.create_profile_for_new_user();
