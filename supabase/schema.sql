-- =====================================================================
--  School ERP (multi-school) — Supabase schema + Row Level Security
--  Supabase Dashboard > SQL Editor me poora file ek baar Run karein.
--  Har table par RLS ON hai. Har request par check hota hai ki data
--  usi school / usi user ka hai.
-- =====================================================================

create extension if not exists pgcrypto;

do $$ begin
  create type app_role as enum ('super_admin','school_admin','teacher','student','parent');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- core
create table if not exists schools (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^[a-z0-9-]{2,30}$'),
  name text not null,
  tagline text, address text, phone text, email text, website text,
  about text, logo_url text, favicon_url text,
  theme text default 'navy',
  session text default '2026-27',
  socials jsonb default '{}'::jsonb,          -- {youtube, youtube2, facebook, instagram, whatsapp}
  principal text,
  form_price numeric(10,2) default 0,        -- admission form ki default price
  plan text default 'basic',
  expires_on date,
  active boolean default true,
  created_at timestamptz default now()
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid references schools(id) on delete cascade,
  role app_role not null,
  full_name text,
  login_id text,
  phone text,
  student_id uuid,
  staff_id uuid,
  created_at timestamptz default now()
);

create table if not exists site_settings (key text primary key, value text);

-- ------------------------------------------------------------ helpers
-- School jo login user ka hai (expiry/active check ke bina)
create or replace function profile_school() returns uuid
language sql stable security definer set search_path = public as
$$ select school_id from profiles where id = auth.uid() $$;

-- School sirf tab milega jab active ho aur plan expire na hua ho
create or replace function my_school() returns uuid
language sql stable security definer set search_path = public as
$$ select p.school_id from profiles p join schools s on s.id = p.school_id
   where p.id = auth.uid() and s.active and (s.expires_on is null or s.expires_on >= current_date) $$;

create or replace function my_role() returns app_role
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;

create or replace function is_super() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role = 'super_admin' from profiles where id = auth.uid()), false) $$;

create or replace function my_student() returns uuid
language sql stable security definer set search_path = public as
$$ select student_id from profiles where id = auth.uid() and role in ('student','parent') $$;

-- ------------------------------------------------------- school tables
create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  name text not null, sort int default 0, form_price numeric(10,2),
  unique (school_id, name)
);

create table if not exists subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  name text not null, code text,
  theory_max int default 100, practical_max int default 0
);

create table if not exists class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  stream text,
  unique (class_id, subject_id)
);

create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  adm_no text not null, form_no text,
  name text not null, father text, mother text, father_occupation text,
  dob date, gender text, blood_group text, aadhaar text, pen text,
  class_id uuid references classes(id) on delete set null,
  section text, stream text, medium text,
  status text default 'active' check (status in ('active','passed','left','archived')),
  admission_date date default current_date,
  category text, religion text, nationality text default 'Indian',
  mobile text, alt_mobile text, email text,
  address text, pin text, district text, state text,
  transport_fee numeric(10,2) default 0,
  photo_url text, remarks text,
  session text,
  created_at timestamptz default now(),
  unique (school_id, adm_no)
);

create table if not exists enquiries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  name text not null, father text, mobile text,
  class_id uuid references classes(id) on delete set null,
  address text, remarks text,
  status text default 'new' check (status in ('new','form_issued','admitted','closed')),
  form_no text, form_fee numeric(10,2), discount numeric(10,2) default 0, discount_reason text,
  issued_at date, student_id uuid references students(id) on delete set null,
  source text default 'office', utm jsonb,
  created_at timestamptz default now()
);

create table if not exists fee_types (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  name text not null, amount numeric(10,2) not null check (amount >= 0),
  session text not null, frequency text default 'One-Time',
  unique (class_id, name, session)
);

create table if not exists student_fees (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  fee_type_id uuid references fee_types(id) on delete set null,
  name text not null, session text not null,
  amount numeric(10,2) not null check (amount >= 0),
  unique (student_id, session, name)
);

create table if not exists fee_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  receipt_no text,
  student_id uuid not null references students(id) on delete cascade,
  student_fee_id uuid references student_fees(id) on delete set null,
  fee_name text, amount numeric(10,2) not null check (amount > 0),
  mode text default 'Cash', month text, remarks text,
  paid_on date default current_date,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);

create table if not exists fee_deletion_log (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null, payment jsonb, deleted_by uuid, reason text,
  deleted_at timestamptz default now()
);

create table if not exists attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  class_id uuid references classes(id) on delete set null,
  date date not null, status char(1) not null check (status in ('P','A','L')),
  unique (student_id, date)
);

create table if not exists exams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  name text not null, session text not null
);

create table if not exists exam_schedule (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  exam_id uuid not null references exams(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  exam_date date, start_time text, end_time text
);

create table if not exists marks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  exam_id uuid not null references exams(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  theory numeric(6,2), practical numeric(6,2),
  unique (exam_id, student_id, subject_id)
);

create table if not exists staff (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  name text not null, designation text, phone text, email text,
  salary numeric(10,2) default 0, join_date date, active boolean default true
);

create table if not exists salaries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  month text not null, amount numeric(10,2) not null, mode text default 'Cash',
  paid_on date default current_date
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  date date default current_date, category text, amount numeric(10,2) not null, note text
);

create table if not exists notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  title text not null, body text, audience text default 'All',
  date date default current_date
);

create table if not exists counters (
  school_id uuid references schools(id) on delete cascade,
  kind text, period text, n int default 0,
  primary key (school_id, kind, period)
);

-- SMTP: password kabhi frontend par nahi jata (column grant niche)
create table if not exists smtp_settings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid unique references schools(id) on delete cascade,  -- null = platform (super admin)
  host text, port int default 465, secure boolean default true,
  username text, password text, from_email text, from_name text
);

-- Sirf edge functions (service role) access karte hain
create table if not exists login_attempts (
  id bigserial primary key, login text, ip text, ok boolean, at timestamptz default now()
);
create index if not exists login_attempts_idx on login_attempts (login, at desc);
create index if not exists login_attempts_ip_idx on login_attempts (ip, at desc);

create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text, phone text, email text, message text, utm jsonb, ip text,
  created_at timestamptz default now()
);

-- Push notification tokens (Android app). User sirf apna token jod / hata sakta hai.
create table if not exists push_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  school_id uuid references schools(id) on delete cascade,
  platform text default 'android',
  updated_at timestamptz default now()
);
create index if not exists push_tokens_school_idx on push_tokens (school_id);

create index if not exists students_school_idx on students (school_id, class_id, status);
create index if not exists payments_school_idx on fee_payments (school_id, paid_on);
create index if not exists attendance_idx on attendance (school_id, date);

-- ------------------------------------------------------- numbering
-- kind: ADM -> ADM-26-1001, FORM -> FORM-26-1001, RCP -> RCP-2610-01001
create or replace function next_no(p_kind text) returns text
language plpgsql security definer set search_path = public as $$
declare s uuid := my_school(); p text; v int;
begin
  if s is null or my_role() not in ('school_admin','teacher') then raise exception 'not allowed'; end if;
  p := case when p_kind = 'RCP' then to_char(now(),'YYMM') else to_char(now(),'YY') end;
  insert into counters(school_id, kind, period, n) values (s, p_kind, p, 1)
    on conflict (school_id, kind, period) do update set n = counters.n + 1 returning n into v;
  return p_kind || '-' || p || '-' || case when p_kind = 'RCP' then lpad((1000+v)::text,5,'0') else (1000+v)::text end;
end $$;

create or replace function set_receipt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.receipt_no is null then new.receipt_no := next_no('RCP'); end if;
  return new;
end $$;
drop trigger if exists trg_receipt on fee_payments;
create trigger trg_receipt before insert on fee_payments for each row execute function set_receipt();

create or replace function log_fee_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into fee_deletion_log(school_id, payment, deleted_by) values (old.school_id, to_jsonb(old), auth.uid());
  return old;
end $$;
drop trigger if exists trg_fee_delete on fee_payments;
create trigger trg_fee_delete after delete on fee_payments for each row execute function log_fee_delete();

-- School admin plan/expiry/active/code khud nahi badal sakta
create or replace function guard_school() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_super() then
    new.plan := old.plan; new.expires_on := old.expires_on; new.active := old.active; new.code := old.code;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_school on schools;
create trigger trg_guard_school before update on schools for each row execute function guard_school();

-- school_id hamesha login user ka school (frontend se galat school_id bhejne par bhi)
create or replace function force_school() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_super() then new.school_id := my_school(); end if;
  return new;
end $$;

-- Class ke saare fee types student ko assign (duplicate skip)
create or replace function assign_class_fees(p_class uuid, p_session text, p_student uuid default null)
returns int language plpgsql security invoker set search_path = public as $$
declare c int;
begin
  insert into student_fees(school_id, student_id, fee_type_id, name, session, amount)
  select s.school_id, s.id, f.id, f.name, f.session, f.amount
  from students s join fee_types f on f.class_id = s.class_id and f.session = p_session
  where s.class_id = p_class and s.status = 'active' and (p_student is null or s.id = p_student)
  on conflict (student_id, session, name) do nothing;
  get diagnostics c = row_count; return c;
end $$;

-- Fee summary per student (RLS lagta hai — security_invoker)
create or replace view v_fee_summary with (security_invoker = true) as
select sf.school_id, sf.student_id, sf.session,
       sum(sf.amount) as total,
       coalesce((select sum(p.amount) from fee_payments p
                  join student_fees x on x.id = p.student_fee_id
                  where x.student_id = sf.student_id and x.session = sf.session),0) as paid
from student_fees sf group by sf.school_id, sf.student_id, sf.session;

-- Public (bina login) — sirf zaroori columns, sirf active schools
create or replace view public_schools as
select id, code, name, tagline, address, phone, email, website, about, logo_url, favicon_url, theme, socials
from schools where active and (expires_on is null or expires_on >= current_date);

-- --------------------------------------------------------------- RLS
alter table schools enable row level security;
alter table profiles enable row level security;
alter table site_settings enable row level security;
alter table smtp_settings enable row level security;
alter table login_attempts enable row level security;
alter table contact_messages enable row level security;
alter table counters enable row level security;
alter table fee_deletion_log enable row level security;
alter table push_tokens enable row level security;

-- Token hamesha login user aur uske school ke naam par save hota hai
create or replace function own_push_token() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid(); new.school_id := profile_school(); new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_push_token on push_tokens;
create trigger trg_push_token before insert or update on push_tokens for each row execute function own_push_token();
drop policy if exists push_own on push_tokens;
create policy push_own on push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Ek phone par login badle (parent -> teacher) to token naye user ka ho jata hai
create or replace function save_push_token(p_token text, p_platform text default 'android') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or length(coalesce(p_token, '')) < 20 then raise exception 'not allowed'; end if;
  delete from push_tokens where token = p_token;
  insert into push_tokens(token, platform) values (p_token, left(p_platform, 20));
end $$;
revoke execute on function save_push_token(text, text) from anon, public;
grant execute on function save_push_token(text, text) to authenticated;

drop policy if exists sch_sel on schools;
create policy sch_sel on schools for select using (is_super() or id = profile_school());
drop policy if exists sch_upd on schools;
create policy sch_upd on schools for update using (is_super() or (id = my_school() and my_role() = 'school_admin'));
drop policy if exists sch_ins on schools;
create policy sch_ins on schools for insert with check (is_super());
drop policy if exists sch_del on schools;
create policy sch_del on schools for delete using (is_super());

drop policy if exists prof_sel on profiles;
create policy prof_sel on profiles for select using (
  id = auth.uid() or is_super() or (school_id = my_school() and my_role() = 'school_admin'));
-- profiles me insert/update sirf edge function (service role) se — role badalna impossible

drop policy if exists ss_sel on site_settings;
create policy ss_sel on site_settings for select using (true);
drop policy if exists ss_all on site_settings;
create policy ss_all on site_settings for all using (is_super()) with check (is_super());

drop policy if exists smtp_all on smtp_settings;
create policy smtp_all on smtp_settings for all
  using (is_super() and school_id is null or (school_id = my_school() and my_role() = 'school_admin'))
  with check (is_super() and school_id is null or (school_id = my_school() and my_role() = 'school_admin'));

drop policy if exists cm_sel on contact_messages;
create policy cm_sel on contact_messages for select using (is_super());
drop policy if exists cm_del on contact_messages;
create policy cm_del on contact_messages for delete using (is_super());

drop policy if exists fdl_sel on fee_deletion_log;
create policy fdl_sel on fee_deletion_log for select using (is_super() or (school_id = my_school() and my_role() = 'school_admin'));

-- School-scoped tables: admin = sab kuch, teacher = padh sakta hai
do $$
declare t text;
begin
  foreach t in array array['classes','subjects','class_subjects','students','enquiries','fee_types',
    'student_fees','fee_payments','attendance','exams','exam_schedule','marks','staff','salaries','expenses','notices']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t||'_admin', t);
    execute format($p$create policy %I on %I for all
      using (is_super() or (school_id = my_school() and my_role() = 'school_admin'))
      with check (is_super() or (school_id = my_school() and my_role() = 'school_admin'))$p$, t||'_admin', t);
    execute format('drop trigger if exists trg_force_school on %I', t);
    execute format('create trigger trg_force_school before insert on %I for each row execute function force_school()', t);
  end loop;

  -- teacher: padhne wali tables (salary/expense/staff/enquiry nahi)
  foreach t in array array['classes','subjects','class_subjects','students','exams','exam_schedule','marks','attendance','notices']
  loop
    execute format('drop policy if exists %I on %I', t||'_teacher_sel', t);
    execute format($p$create policy %I on %I for select
      using (school_id = my_school() and my_role() = 'teacher')$p$, t||'_teacher_sel', t);
  end loop;

  -- student/parent: school ki common tables
  foreach t in array array['classes','subjects','class_subjects','exams','exam_schedule','notices']
  loop
    execute format('drop policy if exists %I on %I', t||'_member_sel', t);
    execute format($p$create policy %I on %I for select
      using (school_id = my_school() and my_role() in ('student','parent'))$p$, t||'_member_sel', t);
  end loop;

  -- student/parent: sirf apna data
  foreach t in array array['student_fees','fee_payments','attendance','marks']
  loop
    execute format('drop policy if exists %I on %I', t||'_own', t);
    execute format($p$create policy %I on %I for select
      using (school_id = my_school() and student_id = my_student())$p$, t||'_own', t);
  end loop;
end $$;

drop policy if exists students_own on students;
create policy students_own on students for select using (school_id = my_school() and id = my_student());

-- teacher: attendance aur marks likh sakta hai
drop policy if exists attendance_teacher_w on attendance;
create policy attendance_teacher_w on attendance for insert with check (school_id = my_school() and my_role() = 'teacher');
drop policy if exists attendance_teacher_u on attendance;
create policy attendance_teacher_u on attendance for update using (school_id = my_school() and my_role() = 'teacher');
drop policy if exists marks_teacher_w on marks;
create policy marks_teacher_w on marks for insert with check (school_id = my_school() and my_role() = 'teacher');
drop policy if exists marks_teacher_u on marks;
create policy marks_teacher_u on marks for update using (school_id = my_school() and my_role() = 'teacher');

-- --------------------------------------------------------------- grants
revoke all on login_attempts, contact_messages, counters from anon, authenticated;
grant select, delete on contact_messages to authenticated;
revoke all on smtp_settings from anon, authenticated;
grant select (id, school_id, host, port, secure, username, from_email, from_name) on smtp_settings to authenticated;
grant insert, update on smtp_settings to authenticated;
grant select on public_schools to anon, authenticated;
revoke execute on function next_no(text) from anon;
-- (auth.uid() null = service role / SQL editor: triggers us par school force nahi karte)

-- ------------------------------------------------- storage (photos/logo)
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('media','media', true) on conflict do nothing;
    drop policy if exists media_write on storage.objects;
    create policy media_write on storage.objects for insert to authenticated with check (
      bucket_id = 'media' and (is_super() or ((storage.foldername(name))[1] = my_school()::text and my_role() in ('school_admin','teacher'))));
    drop policy if exists media_update on storage.objects;
    create policy media_update on storage.objects for update to authenticated using (
      bucket_id = 'media' and (is_super() or ((storage.foldername(name))[1] = my_school()::text and my_role() = 'school_admin')));
    drop policy if exists media_delete on storage.objects;
    create policy media_delete on storage.objects for delete to authenticated using (
      bucket_id = 'media' and (is_super() or ((storage.foldername(name))[1] = my_school()::text and my_role() = 'school_admin')));
  end if;
end $$;
