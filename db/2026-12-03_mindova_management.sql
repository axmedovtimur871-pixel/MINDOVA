-- =====================================================================
-- MINDOVA MANAGEMENT — milliy qatnashchi, davomat va moliya tizimi
-- 2026-12-03. Faqat QO'SHIMCHA: mavjud jadval/yozuvlar o'chirilmaydi.
-- Mavjud jadvallarga yagona o'zgarish: events.region_id (ixtiyoriy ustun).
-- Orqaga qaytarish: 2026-12-03_mindova_management_rollback.sql
-- =====================================================================

-- ---------- 1. Hududlar (14 ta) ----------
create table if not exists public.mm_regions (
  id smallint primary key,
  name text not null unique,
  sort smallint not null
);
insert into public.mm_regions (id, name, sort) values
 (1,'Qoraqalpog‘iston Respublikasi',1),(2,'Andijon viloyati',2),(3,'Buxoro viloyati',3),
 (4,'Farg‘ona viloyati',4),(5,'Jizzax viloyati',5),(6,'Xorazm viloyati',6),
 (7,'Namangan viloyati',7),(8,'Navoiy viloyati',8),(9,'Qashqadaryo viloyati',9),
 (10,'Samarqand viloyati',10),(11,'Sirdaryo viloyati',11),(12,'Surxondaryo viloyati',12),
 (13,'Toshkent viloyati',13),(14,'Toshkent shahri',14)
on conflict (id) do nothing;

alter table public.events add column if not exists region_id smallint references public.mm_regions(id);

-- ---------- 2. Xodimlar va rollar ----------
create table if not exists public.mm_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','republican','regional','event_manager')),
  region_id smallint references public.mm_regions(id),
  full_name text not null check (char_length(trim(full_name)) between 2 and 100),
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  check (role <> 'regional' or region_id is not null)
);
create table if not exists public.mm_staff_events (
  user_id uuid not null references public.mm_staff(user_id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  primary key (user_id, event_id)
);

-- ---------- 3. Qatnashchilar ----------
create table if not exists public.mm_participants (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('MP-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8))),
  first_name text not null check (char_length(trim(first_name)) between 1 and 60),
  last_name text not null check (char_length(trim(last_name)) between 1 and 60),
  phone text check (phone is null or phone ~ '^\+?[0-9][0-9 ()-]{6,19}$'),
  telegram text check (telegram is null or telegram ~* '^[a-z0-9_]{3,32}$'),
  region_id smallint references public.mm_regions(id),
  district text check (district is null or char_length(district) <= 80),
  profile_id uuid unique references public.profiles(id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists mm_participants_region_idx on public.mm_participants(region_id);
create index if not exists mm_participants_name_idx on public.mm_participants(lower(last_name), lower(first_name));
create index if not exists mm_participants_phone_idx on public.mm_participants(phone);

-- ---------- 4. Tadbirga ro'yxat (davomat + kutilgan to'lov) ----------
create table if not exists public.mm_registrations (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.mm_participants(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete restrict,
  reg_status text not null default 'registered' check (reg_status in ('registered','confirmed','cancelled')),
  attendance text not null default 'pending' check (attendance in ('pending','present','absent')),
  arrived_at timestamptz,
  certificate_issued boolean not null default false,
  expected_amount integer not null default 0 check (expected_amount >= 0),
  notes text check (notes is null or char_length(notes) <= 1000),
  legacy_registration_id uuid unique references public.registrations(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (participant_id, event_id)          -- bir tadbirga bir marta (takroriy davomat yo'q)
);
create index if not exists mm_reg_event_idx on public.mm_registrations(event_id);

-- ---------- 5. To'lov tranzaksiyalari (o'zgarmas tarix) ----------
create table if not exists public.mm_payments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('TX-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10))),
  registration_id uuid not null references public.mm_registrations(id) on delete restrict,
  participant_id uuid not null references public.mm_participants(id) on delete restrict,
  event_id uuid not null references public.events(id) on delete restrict,
  amount integer not null check (amount <> 0),
  method text not null check (method in ('cash','click','payme','bank','other')),
  paid_at date not null default current_date,
  recorded_by uuid default auth.uid(),
  note text check (note is null or char_length(note) <= 500),
  reverses uuid unique references public.mm_payments(id),
  created_at timestamptz not null default now(),
  check ((reverses is null and amount > 0) or (reverses is not null and amount < 0))
);
create index if not exists mm_pay_reg_idx on public.mm_payments(registration_id);
create index if not exists mm_pay_event_idx on public.mm_payments(event_id, paid_at);

-- ---------- 6. Xarajatlar ----------
create table if not exists public.mm_expenses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('EX-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8))),
  event_id uuid not null references public.events(id) on delete restrict,
  spent_at date not null default current_date,
  title text not null check (char_length(trim(title)) between 2 and 160),
  category text not null check (category in ('venue','coffee','certificates','gifts','tech','ads','other')),
  amount integer not null check (amount > 0),
  responsible text check (responsible is null or char_length(responsible) <= 100),
  note text check (note is null or char_length(note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mm_exp_event_idx on public.mm_expenses(event_id, spent_at);

-- ---------- 7. Audit jurnali ----------
create table if not exists public.mm_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb
);
create index if not exists mm_audit_at_idx on public.mm_audit(at desc);

-- ---------- 8. Rol yordamchilari (RLS shular orqali ishlaydi) ----------
create or replace function public.mm_role() returns text
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then 'super_admin'
              else (select role from public.mm_staff where user_id = auth.uid() and active) end
$$;
create or replace function public.mm_my_region() returns smallint
language sql stable security definer set search_path = public as $$
  select region_id from public.mm_staff where user_id = auth.uid() and active and role = 'regional'
$$;
create or replace function public.mm_is_super() returns boolean
language sql stable security definer set search_path = public as $$ select public.mm_role() = 'super_admin' $$;
create or replace function public.mm_sees_all() returns boolean
language sql stable security definer set search_path = public as $$ select public.mm_role() in ('super_admin','republican') $$;
create or replace function public.mm_region_ok(r smallint) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mm_sees_all() or (r is not null and public.mm_role() = 'regional' and r = public.mm_my_region())
$$;
create or replace function public.mm_event_ok(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mm_sees_all() or (public.mm_role() = 'event_manager'
    and exists (select 1 from public.mm_staff_events s where s.user_id = auth.uid() and s.event_id = e))
$$;
create or replace function public.mm_participant_ok(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mm_sees_all()
      or exists (select 1 from public.mm_participants x where x.id = p and public.mm_region_ok(x.region_id))
      or exists (select 1 from public.mm_registrations r where r.participant_id = p and public.mm_event_ok(r.event_id))
$$;
-- moliya: to'lov yozish huquqi (super admin yoki o'z hududidagi hududiy koordinator)
create or replace function public.mm_can_record(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.mm_is_super() or exists (select 1 from public.mm_participants x
    where x.id = p and public.mm_role() = 'regional' and x.region_id = public.mm_my_region())
$$;

-- ---------- 9. updated_at va audit triggerlari ----------
create or replace function public.mm_touch() returns trigger
language plpgsql set search_path = public as $$ begin new.updated_at := now(); return new; end $$;
create or replace function public.mm_audit_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare rid uuid; d jsonb;
begin
  if tg_op = 'DELETE' then rid := (to_jsonb(old)->>case when tg_table_name='mm_staff' then 'user_id' else 'id' end)::uuid; d := to_jsonb(old);
  elsif tg_op = 'UPDATE' then rid := (to_jsonb(new)->>case when tg_table_name='mm_staff' then 'user_id' else 'id' end)::uuid;
    select jsonb_object_agg(n.key, jsonb_build_array(o.value, n.value)) into d
      from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key not in ('updated_at');
    if d is null then return new; end if;
  else rid := (to_jsonb(new)->>case when tg_table_name='mm_staff' then 'user_id' else 'id' end)::uuid; d := to_jsonb(new); end if;
  insert into public.mm_audit(action, entity, entity_id, details) values (lower(tg_op), tg_table_name, rid, d);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['mm_participants','mm_registrations','mm_expenses'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$s; create trigger %1$s_touch before update on public.%1$s for each row execute function public.mm_touch();', t);
  end loop;
  foreach t in array array['mm_participants','mm_registrations','mm_payments','mm_expenses','mm_staff'] loop
    execute format('drop trigger if exists %1$s_audit on public.%1$s; create trigger %1$s_audit after insert or update or delete on public.%1$s for each row execute function public.mm_audit_trg();', t);
  end loop;
end $$;

-- ---------- 10. RLS ----------
alter table public.mm_regions enable row level security;
alter table public.mm_staff enable row level security;
alter table public.mm_staff_events enable row level security;
alter table public.mm_participants enable row level security;
alter table public.mm_registrations enable row level security;
alter table public.mm_payments enable row level security;
alter table public.mm_expenses enable row level security;
alter table public.mm_audit enable row level security;

drop policy if exists mm_regions_read on public.mm_regions;
create policy mm_regions_read on public.mm_regions for select to authenticated using (true);

drop policy if exists mm_staff_read on public.mm_staff;
create policy mm_staff_read on public.mm_staff for select to authenticated using (user_id = auth.uid() or public.mm_sees_all());
drop policy if exists mm_staff_write on public.mm_staff;
create policy mm_staff_write on public.mm_staff for all to authenticated using (public.mm_is_super()) with check (public.mm_is_super());
drop policy if exists mm_staff_events_read on public.mm_staff_events;
create policy mm_staff_events_read on public.mm_staff_events for select to authenticated using (user_id = auth.uid() or public.mm_sees_all());
drop policy if exists mm_staff_events_write on public.mm_staff_events;
create policy mm_staff_events_write on public.mm_staff_events for all to authenticated using (public.mm_is_super()) with check (public.mm_is_super());

drop policy if exists mm_part_read on public.mm_participants;
create policy mm_part_read on public.mm_participants for select to authenticated using (public.mm_participant_ok(id));
drop policy if exists mm_part_ins on public.mm_participants;
create policy mm_part_ins on public.mm_participants for insert to authenticated
  with check (public.mm_is_super() or (public.mm_role() = 'regional' and region_id = public.mm_my_region()));
drop policy if exists mm_part_upd on public.mm_participants;
create policy mm_part_upd on public.mm_participants for update to authenticated
  using (public.mm_is_super() or (public.mm_role() = 'regional' and region_id = public.mm_my_region()))
  with check (public.mm_is_super() or (public.mm_role() = 'regional' and region_id = public.mm_my_region()));
drop policy if exists mm_part_del on public.mm_participants;
create policy mm_part_del on public.mm_participants for delete to authenticated using (public.mm_is_super());

drop policy if exists mm_reg_read on public.mm_registrations;
create policy mm_reg_read on public.mm_registrations for select to authenticated
  using (public.mm_sees_all() or public.mm_event_ok(event_id)
     or exists (select 1 from public.mm_participants x where x.id = participant_id and public.mm_region_ok(x.region_id)));
drop policy if exists mm_reg_ins on public.mm_registrations;
create policy mm_reg_ins on public.mm_registrations for insert to authenticated with check (public.mm_can_record(participant_id));
drop policy if exists mm_reg_upd on public.mm_registrations;
create policy mm_reg_upd on public.mm_registrations for update to authenticated
  using (public.mm_can_record(participant_id)) with check (public.mm_can_record(participant_id));
drop policy if exists mm_reg_del on public.mm_registrations;
create policy mm_reg_del on public.mm_registrations for delete to authenticated using (public.mm_is_super());

drop policy if exists mm_pay_read on public.mm_payments;
create policy mm_pay_read on public.mm_payments for select to authenticated
  using (public.mm_sees_all() or exists (select 1 from public.mm_participants x
          where x.id = participant_id and public.mm_role() = 'regional' and x.region_id = public.mm_my_region()));
-- to'lovlar faqat mm_record_payment / mm_reverse_payment orqali yoziladi (to'g'ridan-to'g'ri yozish yo'q)

drop policy if exists mm_exp_read on public.mm_expenses;
create policy mm_exp_read on public.mm_expenses for select to authenticated
  using (public.mm_sees_all() or exists (select 1 from public.events e where e.id = event_id and public.mm_region_ok(e.region_id)));
drop policy if exists mm_exp_write on public.mm_expenses;
create policy mm_exp_write on public.mm_expenses for all to authenticated
  using (public.mm_is_super() or exists (select 1 from public.events e where e.id = event_id and public.mm_role() = 'regional' and e.region_id = public.mm_my_region()))
  with check (public.mm_is_super() or exists (select 1 from public.events e where e.id = event_id and public.mm_role() = 'regional' and e.region_id = public.mm_my_region()));

drop policy if exists mm_audit_read on public.mm_audit;
create policy mm_audit_read on public.mm_audit for select to authenticated using (public.mm_sees_all());

-- ---------- 11. Hisoblangan ko'rinish (RLS chaqiruvchi nomidan ishlaydi) ----------
create or replace view public.mm_reg_v with (security_invoker = on) as
select r.id, r.participant_id, r.event_id, r.reg_status, r.attendance, r.arrived_at, r.certificate_issued,
       r.expected_amount, r.notes, r.created_at, r.legacy_registration_id,
       p.code as participant_code, p.first_name, p.last_name, p.phone, p.telegram, p.region_id, p.district,
       e.title as event_title, e.starts_at as event_starts_at, e.region_id as event_region_id,
       coalesce(pay.paid, 0)::int as paid,
       greatest(r.expected_amount - coalesce(pay.paid, 0), 0)::int as balance,
       case when coalesce(pay.paid, 0) >= r.expected_amount then 'full'
            when coalesce(pay.paid, 0) <= 0 then 'unpaid' else 'partial' end as pay_status,
       lp.method as last_method, lp.paid_at as last_paid_at
  from public.mm_registrations r
  join public.mm_participants p on p.id = r.participant_id
  join public.events e on e.id = r.event_id
  left join lateral (select sum(amount) as paid from public.mm_payments m where m.registration_id = r.id) pay on true
  left join lateral (select m.method, m.paid_at from public.mm_payments m
                      where m.registration_id = r.id and m.amount > 0
                        and not exists (select 1 from public.mm_payments z where z.reverses = m.id)
                      order by m.paid_at desc, m.created_at desc limit 1) lp on true;

-- ---------- 12. Amallar (server tomonida tekshiriladi) ----------
create or replace function public.mm_record_payment(p_reg uuid, p_amount integer, p_method text, p_date date default current_date, p_note text default null)
returns public.mm_payments language plpgsql security definer set search_path = public as $$
declare r public.mm_registrations; bal int; res public.mm_payments;
begin
  select * into r from public.mm_registrations where id = p_reg for update;
  if not found then raise exception 'Ro‘yxat topilmadi'; end if;
  if not public.mm_can_record(r.participant_id) then raise exception 'To‘lov yozishga ruxsat yo‘q'; end if;
  if r.reg_status = 'cancelled' then raise exception 'Bekor qilingan ro‘yxatga to‘lov yozib bo‘lmaydi'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Summa 0 dan katta bo‘lsin'; end if;
  if p_method not in ('cash','click','payme','bank','other') then raise exception 'Noto‘g‘ri to‘lov usuli'; end if;
  if p_date is null or p_date > current_date + 1 then raise exception 'To‘lov sanasi noto‘g‘ri'; end if;
  select r.expected_amount - coalesce(sum(amount), 0) into bal from public.mm_payments where registration_id = p_reg;
  if p_amount > bal then raise exception 'Summa qoldiqdan (% so‘m) oshib ketdi', bal; end if;
  insert into public.mm_payments(registration_id, participant_id, event_id, amount, method, paid_at, note)
  values (p_reg, r.participant_id, r.event_id, p_amount, p_method, p_date, nullif(trim(coalesce(p_note, '')), ''))
  returning * into res;
  return res;
end $$;

create or replace function public.mm_reverse_payment(p_payment uuid, p_note text)
returns public.mm_payments language plpgsql security definer set search_path = public as $$
declare m public.mm_payments; res public.mm_payments;
begin
  select * into m from public.mm_payments where id = p_payment for update;
  if not found then raise exception 'To‘lov topilmadi'; end if;
  if m.amount < 0 then raise exception 'Bu yozuvning o‘zi bekor qilish yozuvi'; end if;
  if not public.mm_can_record(m.participant_id) then raise exception 'Ruxsat yo‘q'; end if;
  if exists (select 1 from public.mm_payments where reverses = m.id) then raise exception 'Bu to‘lov allaqachon bekor qilingan'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Bekor qilish sababini yozing'; end if;
  insert into public.mm_payments(registration_id, participant_id, event_id, amount, method, paid_at, note, reverses)
  values (m.registration_id, m.participant_id, m.event_id, -m.amount, m.method, current_date, 'Bekor qilindi: ' || trim(p_note), m.id)
  returning * into res;
  return res;
end $$;

create or replace function public.mm_set_attendance(p_reg uuid, p_status text, p_time timestamptz default null, p_cert boolean default null, p_note text default null)
returns public.mm_registrations language plpgsql security definer set search_path = public as $$
declare r public.mm_registrations; pr public.mm_participants;
begin
  select * into r from public.mm_registrations where id = p_reg for update;
  if not found then raise exception 'Ro‘yxat topilmadi'; end if;
  select * into pr from public.mm_participants where id = r.participant_id;
  if not (public.mm_is_super() or public.mm_event_ok(r.event_id)
          or (public.mm_role() = 'regional' and pr.region_id = public.mm_my_region())) then
    raise exception 'Davomatni belgilashga ruxsat yo‘q'; end if;
  if p_status not in ('pending','present','absent') then raise exception 'Noto‘g‘ri holat'; end if;
  update public.mm_registrations set
    attendance = p_status,
    arrived_at = case when p_status = 'present' then coalesce(p_time, arrived_at, now()) else null end,
    certificate_issued = coalesce(p_cert, certificate_issued),
    notes = coalesce(nullif(trim(coalesce(p_note, '')), ''), notes)
  where id = p_reg returning * into r;
  return r;
end $$;

-- Hodimlar qo'shish uchun foydalanuvchi qidirish (faqat super admin)
create or replace function public.mm_find_users(p_q text)
returns table(id uuid, full_name text, email text, phone text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.email, p.phone from public.profiles p
   where public.mm_is_super() and char_length(trim(p_q)) >= 2
     and (p.full_name ilike '%' || trim(p_q) || '%' or p.email ilike '%' || trim(p_q) || '%' or p.phone ilike '%' || trim(p_q) || '%')
   order by p.full_name limit 10
$$;

-- Tadbirga hudud biriktirish (events jadvali faqat app adminlarga yoziladi, shuning uchun RPC)
create or replace function public.mm_set_event_region(p_event uuid, p_region smallint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mm_is_super() then raise exception 'Ruxsat yo‘q'; end if;
  update public.events set region_id = p_region where id = p_event;
  insert into public.mm_audit(action, entity, entity_id, details) values ('update', 'events', p_event, jsonb_build_object('region_id', p_region));
end $$;

-- Saytdagi ro'yxatdan o'tganlarni import qilish (nusxa ko'paytirmaydi, qayta ishga tushirish xavfsiz)
create or replace function public.mm_import_event(p_event uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare g record; pid uuid; rid uuid; n int := 0; fn text; ln text; reg smallint;
begin
  if not public.mm_is_super() then raise exception 'Ruxsat yo‘q'; end if;
  for g in select r.*, pr.city from public.registrations r left join public.profiles pr on pr.id = r.user_id
            where r.event_id = p_event
              and not exists (select 1 from public.mm_registrations x where x.legacy_registration_id = r.id)
  loop
    fn := split_part(trim(coalesce(g.full_name, 'Noma’lum')), ' ', 1);
    ln := nullif(trim(substr(trim(coalesce(g.full_name, '')), char_length(fn) + 1)), '');
    select id into reg from public.mm_regions where g.city is not null and char_length(trim(g.city)) >= 3
       and lower(name) like lower(split_part(trim(g.city), ' ', 1)) || '%' order by id limit 1;
    pid := null;
    if g.user_id is not null then select id into pid from public.mm_participants where profile_id = g.user_id; end if;
    if pid is null then
      insert into public.mm_participants(first_name, last_name, phone, telegram, region_id, district, profile_id, notes)
      values (fn, coalesce(ln, '—'), case when g.phone ~ '^\+?[0-9][0-9 ()-]{6,19}$' then g.phone end, case when lower(regexp_replace(coalesce(g.telegram_username, ''), '^@', '')) ~ '^[a-z0-9_]{3,32}$' then lower(regexp_replace(g.telegram_username, '^@', '')) end,
              reg, left(nullif(trim(coalesce(g.city, '')), ''), 80), g.user_id, 'Saytdagi ro‘yxatdan import qilingan')
      returning id into pid;
    end if;
    insert into public.mm_registrations(participant_id, event_id, reg_status, attendance, arrived_at, expected_amount, legacy_registration_id)
    values (pid, p_event,
            case when g.payment_status in ('free','paid') then 'confirmed' when g.payment_status = 'rejected' then 'cancelled' else 'registered' end,
            case when g.checked_in then 'present' else 'pending' end, g.checked_in_at, coalesce(g.amount, 0), g.id)
    on conflict (participant_id, event_id) do update set legacy_registration_id = excluded.legacy_registration_id
    returning id into rid;
    -- admin saytda tasdiqlagan to'lovlar (avtomatik emas, admin tasdig'i bilan)
    if g.payment_status = 'paid' and coalesce(g.amount, 0) > 0
       and not exists (select 1 from public.mm_payments where registration_id = rid) then
      insert into public.mm_payments(registration_id, participant_id, event_id, amount, method, paid_at, note)
      values (rid, pid, p_event, g.amount,
              case g.paid_method when 'click' then 'click' when 'payme' then 'payme' when 'card' then 'bank' else 'other' end,
              coalesce(g.paid_at::date, g.created_at::date, current_date), 'Saytdan import: admin tasdiqlagan to‘lov');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- 13. Ruxsatlar (RLS kim nimani ko'rishini hal qiladi) ----------
revoke all on public.mm_regions, public.mm_staff, public.mm_staff_events, public.mm_participants,
  public.mm_registrations, public.mm_payments, public.mm_expenses, public.mm_audit, public.mm_reg_v from anon;
grant select on public.mm_regions, public.mm_payments, public.mm_audit, public.mm_reg_v to authenticated;
grant select, insert, update, delete on public.mm_staff, public.mm_staff_events, public.mm_participants,
  public.mm_registrations, public.mm_expenses to authenticated;

do $$ declare f text; begin
  foreach f in array array['mm_role()','mm_my_region()','mm_is_super()','mm_sees_all()','mm_region_ok(smallint)','mm_event_ok(uuid)',
    'mm_participant_ok(uuid)','mm_can_record(uuid)','mm_record_payment(uuid,integer,text,date,text)','mm_reverse_payment(uuid,text)',
    'mm_set_attendance(uuid,text,timestamptz,boolean,text)','mm_find_users(text)','mm_set_event_region(uuid,smallint)','mm_import_event(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon; grant execute on function public.%s to authenticated;', f, f);
  end loop;
  execute 'revoke all on function public.mm_audit_trg() from public, anon, authenticated';
  execute 'revoke all on function public.mm_touch() from public, anon, authenticated';
end $$;

-- ---------- 14. Sinovda topilgan tuzatishlar (bazaga qo'llangan) ----------
-- (a) Rol yo'q bo'lsa NULL emas, aniq FALSE: plpgsql IF da NULL tekshiruvdan o'tib ketmasin.
create or replace function public.mm_is_super() returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(public.mm_role() = 'super_admin', false) $$;
create or replace function public.mm_sees_all() returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(public.mm_role() in ('super_admin','republican'), false) $$;
create or replace function public.mm_region_ok(r smallint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mm_sees_all() or (r is not null and public.mm_role() = 'regional' and r = public.mm_my_region()), false) $$;
create or replace function public.mm_event_ok(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mm_sees_all() or (public.mm_role() = 'event_manager'
    and exists (select 1 from public.mm_staff_events s where s.user_id = auth.uid() and s.event_id = e)), false) $$;
create or replace function public.mm_participant_ok(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mm_sees_all()
      or exists (select 1 from public.mm_participants x where x.id = p and public.mm_region_ok(x.region_id))
      or exists (select 1 from public.mm_registrations r where r.participant_id = p and public.mm_event_ok(r.event_id)), false) $$;
create or replace function public.mm_can_record(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mm_is_super() or exists (select 1 from public.mm_participants x
    where x.id = p and public.mm_role() = 'regional' and x.region_id = public.mm_my_region()), false) $$;
-- mm_set_attendance ham shu tarzda: "if not coalesce(..., false) then raise" (bazadagi versiya)
-- (b) Mindova xodimlari tadbirlarni (qoralama ham) ko'ra olsin, aks holda qatnashchilar ko'rinmaydi.
drop policy if exists mm_events_staff_read on public.events;
create policy mm_events_staff_read on public.events for select to authenticated using (public.mm_role() is not null);
