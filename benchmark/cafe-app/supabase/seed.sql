insert into auth.users (id, email, encrypted_password, email_confirmed_at)
values ('00000000-0000-0000-0000-000000000001', 'admin@cafe.example', crypt('cafe-demo-1234', gen_salt('bf')), now());

insert into public.cafes (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Example Cafe');

update public.profiles
set role = 'admin', cafe_id = '00000000-0000-0000-0000-0000000000c1'
where id = '00000000-0000-0000-0000-000000000001';
