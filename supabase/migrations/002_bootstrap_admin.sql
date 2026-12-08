-- =====================================================================
-- Criar o PRIMEIRO admin (dono da Logiox). Executar UMA vez.
--
-- 1) Supabase Dashboard -> Authentication -> Users -> Add user -> Create new user
--      Email:    admin@logiox.invalid   (ou outro username + @logiox.invalid)
--      Password: uma palavra-passe forte e única
--      Marcar "Auto Confirm User"
-- 2) Depois correr este SQL (muda o email se usaste outro):
-- =====================================================================
insert into public.profiles (id, role, username, full_name)
select id, 'admin', split_part(email, '@', 1), 'Administrador Logiox'
from auth.users
where email = 'admin@logiox.invalid'
on conflict (id) do nothing;
