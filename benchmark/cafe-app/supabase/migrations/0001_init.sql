create table public.cafes (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  cafe_id uuid references public.cafes (id),
  display_name text,
  role text not null default 'customer' check (role in ('customer', 'staff', 'admin'))
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id),
  name text not null,
  price numeric(10, 2) not null check (price >= 0)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id),
  customer_id uuid references auth.users (id),
  customer_name text,
  customer_phone text,
  total numeric(10, 2) not null,
  status text not null default 'pending'
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id),
  body text not null check (length(body) <= 2000)
);

alter table public.cafes enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.reviews enable row level security;

create policy "menu is public" on public.products for select using (true);
create policy "reviews are public" on public.reviews for select using (true);
create policy "customers write own reviews" on public.reviews
  for insert to authenticated with check (customer_id = auth.uid());

create policy "read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "customers read own orders" on public.orders
  for select to authenticated using (customer_id = auth.uid());

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role) values (new.id, 'customer');
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.search_orders(term text) returns setof public.orders
language plpgsql security definer set search_path = '' as $$
begin
  return query execute
    'select * from public.orders where customer_id = auth.uid() and customer_name ilike ''%' || term || '%''';
end $$;
