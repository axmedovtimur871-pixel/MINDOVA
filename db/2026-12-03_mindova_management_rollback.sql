-- MINDOVA MANAGEMENT ni bekor qilish. DIQQAT: mm_* jadvallaridagi yozuvlar (qatnashchilar,
-- to'lovlar, xarajatlar) ham o'chadi — avval Excel'ga eksport qiling. Mavjud sayt jadvallariga tegmaydi.
drop policy if exists mm_events_staff_read on public.events;
drop view if exists public.mm_reg_v;
drop function if exists public.mm_import_event(uuid), public.mm_set_event_region(uuid,smallint), public.mm_find_users(text),
  public.mm_set_attendance(uuid,text,timestamptz,boolean,text), public.mm_reverse_payment(uuid,text),
  public.mm_record_payment(uuid,integer,text,date,text);
drop table if exists public.mm_audit, public.mm_expenses, public.mm_payments, public.mm_registrations,
  public.mm_participants, public.mm_staff_events, public.mm_staff cascade;
drop function if exists public.mm_can_record(uuid), public.mm_participant_ok(uuid), public.mm_event_ok(uuid),
  public.mm_region_ok(smallint), public.mm_sees_all(), public.mm_is_super(), public.mm_my_region(), public.mm_role(),
  public.mm_audit_trg(), public.mm_touch();
alter table public.events drop column if exists region_id;
drop table if exists public.mm_regions;
