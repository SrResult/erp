-- Pehla Super Admin (aap) banane ke liye — sirf ek baar.
-- 1) Supabase > Authentication > Users > "Add user" > apna email + password, "Auto Confirm User" ON
-- 2) Us user ki UUID copy karein aur niche paste karke SQL Editor me Run karein.

insert into profiles (id, school_id, role, full_name, login_id)
values ('PASTE-USER-UUID-HERE', null, 'super_admin', 'Super Administrator', 'superadmin');

-- Landing website ki basic settings (baad me panel se bhi badal sakte hain)
insert into site_settings (key, value) values
  ('site_name', 'OCS School ERP'),
  ('contact_email', 'info@ocsdigital.in'),
  ('whatsapp', '917310095239')
on conflict (key) do update set value = excluded.value;
