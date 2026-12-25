create table orders (
  id uuid primary key,
  customer_id uuid not null,
  total numeric(10, 2) not null,
  status text not null
);

-- Help articles and past support tickets of every company
create table documents (
  id uuid primary key,
  company_id uuid not null,
  title text not null,
  body text not null
);
