-- Execute this in the Mercado Kwanza Supabase SQL Editor AFTER the administrator has registered.
-- Replace the email below with the exact email used for the administrator account.
insert into public.admin_roles (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = lower('SUBSTITUIR_PELO_EMAIL_DO_ADMIN')
on conflict (user_id) do update set role = 'admin';

-- Confirm that exactly the intended account received administrator access:
select u.email, r.role
from public.admin_roles r
join auth.users u on u.id = r.user_id
where lower(u.email) = lower('SUBSTITUIR_PELO_EMAIL_DO_ADMIN');
