-- Migration: create_repayments
-- Issue: #94
-- Backward compatible: yes (new table, new nullable column, same function signatures)
-- Rollback: forward-only; to undo, create a new migration dropping the new objects and restoring
--   fn_create_month, fn_cover_envelope and fn_undo_cover.

begin;

-- A shortfall paid back in monthly installments: every month payer_envelope_id gives fund_id
-- `monthly` of its budget until `total` is reached. No money transactions (ADR-0003).
create table public.repayments (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  payer_envelope_id    uuid not null,
  fund_id              uuid not null,
  -- The envelope that fund_id covered; null when fund_id itself is below zero.
  covered_envelope_id  uuid,
  total                bigint not null,
  monthly              bigint not null,
  first_month          date not null,
  stopped_at           timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint uq_repayments_user_id_id unique (user_id, id),
  constraint fk_repayments_payer_envelope
    foreign key (user_id, payer_envelope_id) references public.envelopes (user_id, id),
  constraint fk_repayments_fund foreign key (user_id, fund_id) references public.envelopes (user_id, id),
  constraint fk_repayments_covered_envelope
    foreign key (user_id, covered_envelope_id) references public.envelopes (user_id, id),
  constraint ck_repayments_distinct_envelopes
    check (payer_envelope_id <> fund_id and covered_envelope_id is distinct from fund_id),
  constraint ck_repayments_amounts check (monthly >= 1 and monthly <= total and total <= 9007199254740991),
  constraint ck_repayments_first_month_first_day check (first_month = date_trunc('month', first_month)::date)
);

create index idx_repayments_user_id on public.repayments (user_id) where stopped_at is null;

create trigger trg_repayments_updated_at
  before update on public.repayments
  for each row execute function public.fn_set_updated_at();

alter table public.repayments enable row level security;
revoke all on table public.repayments from anon;
-- A plan never changes; it is only stopped with stopped_at, so that past installments stay linked.
revoke update, delete, truncate, references, trigger on table public.repayments from authenticated;

grant update (stopped_at) on table public.repayments to authenticated;

create policy "repayments: select own rows" on public.repayments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "repayments: insert own rows" on public.repayments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "repayments: update own rows" on public.repayments
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

alter table public.envelope_movements
  add column repayment_id uuid,
  add constraint fk_envelope_movements_repayment
    foreign key (user_id, repayment_id) references public.repayments (user_id, id);
-- One installment per month, and at most one that takes it back.
create unique index uq_envelope_movements_repayment_month
  on public.envelope_movements (repayment_id, month, from_envelope_id) where repayment_id is not null;

-- Every plan, stopped ones included, with what it has paid: in all months, and only after p_month.
create function public.fn_repayments(p_month date)
returns table (id uuid, payer_envelope_id uuid, fund_id uuid, covered_envelope_id uuid, total bigint, monthly bigint,
  first_month date, stopped_at timestamptz, paid bigint, paid_later bigint)
language sql
stable
set search_path = ''
as $$
  select r.id, r.payer_envelope_id, r.fund_id, r.covered_envelope_id, r.total, r.monthly, r.first_month, r.stopped_at,
         coalesce(sum(m.signed), 0)::bigint,
         coalesce(sum(m.signed) filter (where m.month > p_month), 0)::bigint
    from public.repayments r
    left join lateral (
      select v.month, case when v.to_envelope_id = r.fund_id then v.amount else -v.amount end as signed
        from public.envelope_movements v
       where v.user_id = r.user_id and v.repayment_id = r.id
    ) m on true
   where r.user_id = (select auth.uid())
   group by r.id;
$$;

-- Adds this month's installment of every running plan; the last one is only what is left. An
-- archived envelope has no budget, so it neither pays nor receives.
create function public.fn_pay_installments(p_month date)
returns void
language sql
set search_path = ''
as $$
  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason, repayment_id)
  select p_month, r.payer_envelope_id, r.fund_id, least(r.monthly, r.total - r.paid), 'manual', r.id
    from public.fn_repayments(p_month) r
   where r.stopped_at is null and r.first_month <= p_month and r.paid < r.total
     and not exists (select 1 from public.envelope_movements m
                      where m.user_id = (select auth.uid()) and m.repayment_id = r.id and m.month = p_month)
     and not exists (select 1 from public.envelopes e
                      where e.id in (r.payer_envelope_id, r.fund_id) and e.archived_at is not null);
$$;

-- What may still be paid of a shortfall in p_month: nothing while a plan runs, and less when later
-- months already paid a part back, also by a plan that was stopped.
create function public.fn_open_debt(p_month date, p_fund_id uuid, p_covered_envelope_id uuid, p_owed bigint)
returns bigint
language sql
stable
set search_path = ''
as $$
  select case when coalesce(bool_or(r.stopped_at is null and r.paid < r.total), false) then 0
              else greatest(p_owed - coalesce(sum(r.paid_later), 0), 0) end::bigint
    from public.fn_repayments(p_month) r
   where r.fund_id = p_fund_id and r.covered_envelope_id is not distinct from p_covered_envelope_id
     and (p_covered_envelope_id is null or r.first_month = (p_month + interval '1 month')::date);
$$;

-- Takes back the installments of a plan in every month after p_month.
create function public.fn_take_back_installments(p_id uuid, p_month date)
returns void
language sql
set search_path = ''
as $$
  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason, note, repayment_id)
  select m.month, m.to_envelope_id, m.from_envelope_id, m.amount, 'manual', 'taken back', m.repayment_id
    from public.envelope_movements m
    join public.repayments r on r.user_id = m.user_id and r.id = m.repayment_id
   where m.user_id = (select auth.uid()) and m.repayment_id = p_id and m.month > p_month
     and m.to_envelope_id = r.fund_id
     and not exists (select 1 from public.envelope_movements b
                      where b.user_id = m.user_id and b.repayment_id = m.repayment_id and b.month = m.month
                        and b.from_envelope_id = r.fund_id);
$$;

-- p_id comes from the client, so a repeated request does not start a second plan.
create function public.fn_start_repayment(p_id uuid, p_month date, p_payer_envelope_id uuid, p_fund_id uuid,
  p_covered_envelope_id uuid, p_total bigint, p_monthly bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_owed bigint;
  v_month date;
begin
  -- One budget operation at a time per user.
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  if exists (select 1 from public.repayments where user_id = (select auth.uid()) and id = p_id) then
    return;
  end if;
  perform public.fn_assert_month_open((select auth.uid()), p_month);
  if (select count(*) from public.envelopes e
       where e.user_id = (select auth.uid()) and e.archived_at is null
         and (e.id = p_payer_envelope_id or (e.id = p_fund_id and e.rollover))) <> 2 then
    raise exception 'invalid_input';
  end if;

  if p_covered_envelope_id is null then
    select -f.balance into v_owed from public.fn_fund_balances(p_month) f where f.envelope_id = p_fund_id;
  else
    select sum(case when m.from_envelope_id = p_fund_id then m.amount else -m.amount end) into v_owed
      from public.envelope_movements m
     where m.user_id = (select auth.uid()) and m.month = p_month and m.reason = 'manual' and m.repayment_id is null
       and ((m.from_envelope_id = p_fund_id and m.to_envelope_id = p_covered_envelope_id)
         or (m.from_envelope_id = p_covered_envelope_id and m.to_envelope_id = p_fund_id));
  end if;
  if p_total > public.fn_open_debt(p_month, p_fund_id, p_covered_envelope_id, coalesce(v_owed, 0)) then
    raise exception 'month_changed';
  end if;

  insert into public.repayments (id, payer_envelope_id, fund_id, covered_envelope_id, total, monthly, first_month)
  values (p_id, p_payer_envelope_id, p_fund_id, p_covered_envelope_id, p_total, p_monthly,
    (p_month + interval '1 month')::date);
  -- Months that were already planned ahead.
  for v_month in select b.month from public.budget_months b
                  where b.user_id = (select auth.uid()) and b.month > p_month and b.closed_at is null
                  order by b.month loop
    perform public.fn_pay_installments(v_month);
  end loop;
end;
$$;

-- Stops a plan. Installments of months up to p_month stay; those of later months are taken back.
create function public.fn_stop_repayment(p_id uuid, p_month date)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  update public.repayments set stopped_at = now()
   where user_id = (select auth.uid()) and id = p_id and stopped_at is null;
  if not found then
    raise exception 'not_found';
  end if;
  perform public.fn_take_back_installments(p_id, p_month);
end;
$$;

-- Same as before, but never more than what plans leave open.
create or replace function public.fn_cover_envelope(p_month date, p_envelope_id uuid, p_short bigint, p_sources jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_available jsonb;
  v_balance bigint;
begin
  -- One budget operation at a time per user, so a repeated request sees the first one's result.
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  perform public.fn_assert_month_open((select auth.uid()), p_month);

  -- Balances of later months build on the ones before, so the oldest open month comes first.
  if exists (select 1 from public.budget_months
              where user_id = (select auth.uid()) and month < p_month and closed_at is null) then
    raise exception 'previous_month_open';
  end if;

  select f.balance into v_balance from public.fn_fund_balances(p_month) f where f.envelope_id = p_envelope_id;
  if not found then
    select v.assigned - v.spent + v.moved into v_balance from public.v_envelope_month v
     where v.user_id = (select auth.uid()) and v.month = p_month and v.envelope_id = p_envelope_id;
  end if;
  if p_short is null or p_short <= 0 or v_balance is distinct from -p_short then
    raise exception 'month_changed';
  end if;

  -- What every active envelope can give: a regular envelope only what is left of this month.
  select coalesce(jsonb_object_agg(b.envelope_id, b.available), '{}') into v_available
    from (
      select f.envelope_id, f.available from public.fn_fund_available(p_month) f
        join public.envelopes e on e.id = f.envelope_id and e.archived_at is null
      union all
      select v.envelope_id, v.assigned - v.spent + v.moved
        from public.v_envelope_month v
        join public.envelopes e on e.user_id = v.user_id and e.id = v.envelope_id
       where v.user_id = (select auth.uid()) and v.month = p_month and not e.rollover and e.archived_at is null
    ) b;

  if not exists (select 1 from jsonb_to_recordset(p_sources) as x(envelope_id uuid))
     or exists (select 1 from jsonb_to_recordset(p_sources) as x(envelope_id uuid, amount bigint)
                 where x.envelope_id is null or x.amount is null or x.amount <= 0 or x.envelope_id = p_envelope_id)
     or (select count(*) <> count(distinct x.envelope_id) or sum(x.amount) > p_short
           from jsonb_to_recordset(p_sources) as x(envelope_id uuid, amount bigint)) then
    raise exception 'invalid_input';
  end if;
  -- A source never gives more than it has.
  if exists (select 1 from jsonb_to_recordset(p_sources) as x(envelope_id uuid, amount bigint)
              where x.amount > coalesce((v_available->>x.envelope_id::text)::bigint, 0)) then
    raise exception 'month_changed';
  end if;

  -- A plan already pays, or has paid, a part of what a fund is short.
  if (select sum(x.amount) from jsonb_to_recordset(p_sources) as x(amount bigint))
     > public.fn_open_debt(p_month, p_envelope_id, null, p_short) then
    raise exception 'month_changed';
  end if;

  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason)
  select p_month, x.envelope_id, p_envelope_id, x.amount, 'manual'
    from jsonb_to_recordset(p_sources) as x(envelope_id uuid, amount bigint);
end;
$$;

-- Same as before, without installments; undoing a cover also ends every plan that
-- pays it back and takes back what they paid.
create or replace function public.fn_undo_cover(p_month date, p_from_envelope_id uuid, p_to_envelope_id uuid, p_amount bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_moved bigint;
  v_plan uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  select coalesce(sum(case when m.from_envelope_id = p_from_envelope_id then m.amount else -m.amount end), 0)
    into v_moved
    from public.envelope_movements m
   where m.user_id = (select auth.uid()) and m.month = p_month and m.reason = 'manual' and m.repayment_id is null
     and ((m.from_envelope_id = p_from_envelope_id and m.to_envelope_id = p_to_envelope_id)
       or (m.from_envelope_id = p_to_envelope_id and m.to_envelope_id = p_from_envelope_id));
  if v_moved <= 0 or v_moved is distinct from p_amount then
    raise exception 'month_changed';
  end if;
  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason, note)
  values (p_month, p_to_envelope_id, p_from_envelope_id, p_amount, 'manual', 'undone');

  -- Stopped plans too: what they paid back is no longer owed.
  for v_plan in select r.id from public.repayments r
                 where r.user_id = (select auth.uid())
                   and r.fund_id = p_from_envelope_id and r.covered_envelope_id = p_to_envelope_id
                   and r.first_month = (p_month + interval '1 month')::date loop
    update public.repayments set stopped_at = now()
     where user_id = (select auth.uid()) and id = v_plan and stopped_at is null;
    perform public.fn_take_back_installments(v_plan, p_month);
  end loop;
end;
$$;

-- Same as before, plus the month's installments.
create or replace function public.fn_create_month(p_month date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_previous public.budget_months;
begin
  -- One budget operation at a time per user: they read and write neighbouring months.
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  if exists (select 1 from public.budget_months
              where user_id = (select auth.uid()) and month = p_month) then
    return;
  end if;
  -- An open month before a closed one could never be closed correctly.
  if exists (select 1 from public.budget_months
              where user_id = (select auth.uid()) and month > p_month and closed_at is not null) then
    raise exception 'next_month_closed';
  end if;

  select * into v_previous from public.budget_months
   where user_id = (select auth.uid()) and month < p_month order by month desc limit 1;

  insert into public.budget_months (month, income_planned)
  values (p_month, coalesce(v_previous.income_planned, 0))
  returning id into v_id;

  insert into public.budget_lines (budget_month_id, envelope_id, pct, assigned_amount)
  select v_id, e.id, coalesce(l.pct, 0),
         round(coalesce(v_previous.income_planned, 0) * coalesce(l.pct, 0) / 100, -3)::bigint
    from public.envelopes e
    left join public.budget_lines l
      on l.user_id = e.user_id and l.envelope_id = e.id and l.budget_month_id = v_previous.id
   where e.user_id = (select auth.uid()) and e.archived_at is null;

  perform public.fn_pay_installments(p_month);
end;
$$;

revoke all on function public.fn_repayments(date) from public, anon;
revoke all on function public.fn_open_debt(date, uuid, uuid, bigint) from public, anon;
revoke all on function public.fn_take_back_installments(uuid, date) from public, anon;
revoke all on function public.fn_pay_installments(date) from public, anon;
revoke all on function public.fn_start_repayment(uuid, date, uuid, uuid, uuid, bigint, bigint) from public, anon;
revoke all on function public.fn_stop_repayment(uuid, date) from public, anon;
grant execute on function public.fn_repayments(date) to authenticated;
grant execute on function public.fn_open_debt(date, uuid, uuid, bigint) to authenticated;
grant execute on function public.fn_take_back_installments(uuid, date) to authenticated;
grant execute on function public.fn_pay_installments(date) to authenticated;
grant execute on function public.fn_start_repayment(uuid, date, uuid, uuid, uuid, bigint, bigint) to authenticated;
grant execute on function public.fn_stop_repayment(uuid, date) to authenticated;

commit;
