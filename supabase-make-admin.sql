update public.profiles p set role = 'admin', updated_at = now() from auth.users u where p.id = u.id and lower(u.email) = lower('YOUR_ADMIN_EMAIL@example.com');
