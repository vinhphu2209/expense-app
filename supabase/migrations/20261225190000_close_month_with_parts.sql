-- Migration: close_month_with_parts
-- Issue: #113
-- Backward compatible: yes (new nullable column and function; fn_repayments returns one more column)
-- Rollback: forward-only; to undo, create a new migration restoring fn_reopen_month, fn_open_debt
--   and fn_repayments, and dropping fn_close_month_with_parts.

begin;

-- A loan: the month whose overspending the fund paid when it was closed (ADR-0026).
alter table public.repayments
  add column closed_month date,
  add constraint ck_repayments_loan
    check (closed_month is null
           or (covered_envelope_id is null and first_month = (closed_month + interval '1 month')::date));

-- Only a close creates loans.
revoke insert on table public.repayments from authenticated;
grant insert (id, user_id, payer_envelope_id, fund_id, covered_envelope_id, total, monthly, first_month)
  on table public.repayments to authenticated;

drop function public.fn_repayments(date);
-- Every plan, stopped ones included, with what it has paid: in all months, and only after p_month.
create function public.fn_repayments(p_month date)
returns table (id uuid, payer_envelope_id uuid, fund_id uuid, covered_envelope_id uuid, total bigint, monthly bigint,
  first_month date, stopped_at timestamptz, paid bigint, paid_later bigint, closed_month date)
language sql
stable
set search_path = ''
as $$
  select r.id, r.payer_envelope_id, r.fund_id, r.covered_envelope_id, r.total, r.monthly, r.first_month, r.stopped_at,
         coalesce(sum(m.signed), 0)::bigint,
         coalesce(sum(m.signed) filter (where m.month > p_month), 0)::bigint,
         r.closed_month
    from public.repayments r
    left join lateral (
      select v.month, case when v.to_envelope_id = r.fund_id then v.amount else -v.amount end as signed
        from public.envelope_movements v
       where v.user_id = r.user_id and v.repayment_id = r.id
    ) m on true
   where r.user_id = (select auth.uid())
   group by r.id;
$$;

-- Same as before, without loans: what a fund lent is not the debt of a fund below zero.
create or replace function public.fn_open_debt(p_month date, p_fund_id uuid, p_covered_envelope_id uuid, p_owed bigint)
returns bigint
language sql
stable
set search_path = ''
as $$
  select case when coalesce(bool_or(r.stopped_at is null and r.paid < r.total), false) then 0
              else greatest(p_owed - coalesce(sum(r.paid_later), 0), 0) end::bigint
    from public.fn_repayments(p_month) r
   where r.closed_month is null and r.fund_id = p_fund_id and r.covered_envelope_id is not distinct from p_covered_envelope_id
     and (p_covered_envelope_id is null or r.first_month = (p_month + interval '1 month')::date);
$$;

-- Closes a month whose overspending is covered in several ways. fn_close_month does the checks and
-- the part of the funds; budget cuts are first carried like the rest and then taken from the budget
-- of an envelope instead. SECURITY DEFINER because clients may not write close results.
--   p_cuts:  [{envelope_id, amount}]           from what a regular envelope gets next month
--   p_loans: [{fund_id, payer_id, amount, monthly}]  part of what p_changes takes from the fund
create function public.fn_close_month_with_parts(
  p_month date,
  p_expected_net bigint,
  p_changes jsonb,
  p_carried_out bigint,
  p_surplus public.surplus_option,
  p_overspend public.overspend_option,
  p_overspend_fund_id uuid,
  p_cuts jsonb,
  p_loans jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_next date := (p_month + interval '1 month')::date;
  v_cut bigint;
  v_later date;
begin
  if v_user is null then
    raise exception 'unauthenticated';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 1));

  if p_expected_net is null or p_expected_net >= 0 or p_carried_out is null or p_carried_out < 0
     or jsonb_typeof(p_cuts) is distinct from 'array' or jsonb_typeof(p_loans) is distinct from 'array' then
    raise exception 'invalid_input';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_cuts) as x(envelope_id uuid, amount bigint)
              where x.amount is null or x.amount <= 0
                 or not exists (select 1 from public.envelopes e
                                 where e.user_id = v_user and e.id = x.envelope_id
                                   and not e.rollover and e.archived_at is null))
     or (select count(*) <> count(distinct x.envelope_id) from jsonb_to_recordset(p_cuts) as x(envelope_id uuid))
     or exists (select 1 from jsonb_to_recordset(p_loans) as x(fund_id uuid, payer_id uuid, amount bigint, monthly bigint)
                 where x.amount is null or x.monthly is null or x.monthly < 1 or x.monthly > x.amount
                    or (select count(*) from public.envelopes e
                         where e.user_id = v_user and e.archived_at is null
                           and ((e.id = x.payer_id and not e.rollover) or (e.id = x.fund_id and e.rollover))) <> 2) then
    raise exception 'invalid_input';
  end if;
  -- A fund cannot lend more than this close takes from it.
  if exists (
    select 1 from (select x.fund_id, sum(x.amount) as lent
                     from jsonb_to_recordset(p_loans) as x(fund_id uuid, amount bigint) group by x.fund_id) l
     where l.lent > coalesce((select -sum(c.change) from jsonb_to_recordset(p_changes) as c(envelope_id uuid, change bigint)
                               where c.envelope_id = l.fund_id), 0)) then
    raise exception 'invalid_input';
  end if;

  select coalesce(sum(x.amount), 0) into v_cut from jsonb_to_recordset(p_cuts) as x(amount bigint);
  perform public.fn_close_month(p_month, p_expected_net, p_changes, 0, 0, p_carried_out + v_cut,
    p_surplus, p_overspend, p_overspend_fund_id);
  update public.budget_months set carried_in = p_carried_out
   where user_id = v_user and month = v_next;

  insert into public.envelope_movements (month, from_envelope_id, amount, reason)
  select v_next, x.envelope_id, x.amount, 'budget_cut'
    from jsonb_to_recordset(p_cuts) as x(envelope_id uuid, amount bigint);

  insert into public.repayments (payer_envelope_id, fund_id, total, monthly, first_month, closed_month)
  select x.payer_id, x.fund_id, x.amount, x.monthly, v_next, p_month
    from jsonb_to_recordset(p_loans) as x(fund_id uuid, payer_id uuid, amount bigint, monthly bigint);
  for v_later in select b.month from public.budget_months b
                  where b.user_id = v_user and b.month > p_month order by b.month loop
    perform public.fn_pay_installments(v_later);
  end loop;

  -- A budget cannot be cut below zero: the preview was made with another budget.
  if exists (select 1 from jsonb_to_recordset(p_cuts) as x(envelope_id uuid)
              where coalesce((select v.assigned + v.moved from public.v_envelope_month v
                               where v.user_id = v_user and v.month = v_next and v.envelope_id = x.envelope_id), 0) < 0) then
    raise exception 'month_changed';
  end if;
end;
$$;

-- Same as before, plus the budget cuts and loans of the close.
create or replace function public.fn_reopen_month(p_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month public.budget_months;
  v_next date := (p_month + interval '1 month')::date;
  v_plan uuid;
begin
  -- One budget operation at a time per user: they read and write neighbouring months.
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  select * into v_month from public.budget_months
   where user_id = (select auth.uid()) and month = p_month for update;
  if v_month.id is null or v_month.closed_at is null then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.budget_months
              where user_id = (select auth.uid()) and month > p_month and closed_at is not null) then
    raise exception 'next_month_closed';
  end if;

  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason, note)
  select p_month,
         case when total > 0 then envelope_id end,
         case when total < 0 then envelope_id end,
         abs(total), 'month_close', 'reopened'
    from (
      select envelope_id, sum(amount)::bigint as total
        from (
          select to_envelope_id as envelope_id, amount from public.envelope_movements
           where user_id = (select auth.uid()) and month = p_month and reason = 'month_close' and to_envelope_id is not null
          union all
          select from_envelope_id, -amount from public.envelope_movements
           where user_id = (select auth.uid()) and month = p_month and reason = 'month_close' and from_envelope_id is not null
        ) moves
       group by envelope_id
    ) totals
   where total <> 0;

  -- Next month gets its budgets back.
  insert into public.envelope_movements (month, to_envelope_id, amount, reason, note)
  select v_next, envelope_id, sum(amount)::bigint, 'budget_cut', 'reopened'
    from (
      select from_envelope_id as envelope_id, amount from public.envelope_movements
       where user_id = (select auth.uid()) and month = v_next and reason = 'budget_cut' and from_envelope_id is not null
      union all
      select to_envelope_id, -amount from public.envelope_movements
       where user_id = (select auth.uid()) and month = v_next and reason = 'budget_cut' and to_envelope_id is not null
    ) cuts
   group by envelope_id having sum(amount) > 0;

  -- The loans of this close never happened. Stopped ones too: what they paid back is not owed.
  for v_plan in select r.id from public.repayments r
                 where r.user_id = (select auth.uid()) and r.closed_month = p_month loop
    update public.repayments set stopped_at = now()
     where user_id = (select auth.uid()) and id = v_plan and stopped_at is null;
    perform public.fn_take_back_installments(v_plan, p_month);
  end loop;

  update public.budget_months
     set closed_at = null, closed_net = null, closed_uncovered = null, closed_unassigned = null
   where id = v_month.id;
  update public.budget_months set carried_in = 0
   where user_id = (select auth.uid()) and month = v_next;
end;
$$;

revoke all on function public.fn_repayments(date) from public, anon;
grant execute on function public.fn_repayments(date) to authenticated;
revoke all on function public.fn_close_month_with_parts(date, bigint, jsonb, bigint, public.surplus_option, public.overspend_option, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.fn_close_month_with_parts(date, bigint, jsonb, bigint, public.surplus_option, public.overspend_option, uuid, jsonb, jsonb) to authenticated;

commit;
