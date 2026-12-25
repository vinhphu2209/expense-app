-- Migration: require_covered_overspend
-- Issue: #111
-- Backward compatible: yes (same signature; a close that leaves overspending uncovered is refused)
-- Rollback: forward-only; to undo, create a new migration with the earlier function body.

begin;

-- Only the check of the overspend option differs from 20261225160000_block_close_on_earlier_pending.sql.
create or replace function public.fn_close_month(
  p_month date,
  p_expected_net bigint,
  p_changes jsonb,
  p_unassigned bigint,
  p_uncovered bigint,
  p_carried_out bigint,
  p_surplus public.surplus_option,
  p_overspend public.overspend_option,
  p_overspend_fund_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month public.budget_months;
  v_next date := (p_month + interval '1 month')::date;
  v_moved numeric;
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated';
  end if;
  -- One budget operation at a time per user: they read and write neighbouring months.
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  select * into v_month from public.budget_months
   where user_id = (select auth.uid()) and month = p_month for update;
  if v_month.id is null then
    raise exception 'not_found';
  end if;
  if v_month.closed_at is not null then
    raise exception 'month_already_closed';
  end if;
  if exists (select 1 from public.budget_months
              where user_id = (select auth.uid()) and month < p_month and closed_at is null) then
    raise exception 'previous_month_open';
  end if;
  if exists (select 1 from public.budget_months
              where user_id = (select auth.uid()) and month > p_month and closed_at is not null) then
    raise exception 'next_month_closed';
  end if;
  -- An expense without an envelope would be frozen by the close and missing from its result. Also
  -- one from before the first budget month: the close freezes every earlier month.
  if exists (select 1 from public.transactions
              where user_id = (select auth.uid()) and type = 'expense' and status = 'pending' and deleted_at is null
                and date_trunc('month', occurred_at at time zone 'Asia/Ho_Chi_Minh')::date <= p_month) then
    raise exception 'pending_transactions';
  end if;
  if public.fn_month_net(p_month) <> p_expected_net then
    raise exception 'month_changed';
  end if;

  select coalesce(sum(x.change), 0) into v_moved
    from jsonb_to_recordset(p_changes) as x(envelope_id uuid, change bigint);
  if least(p_unassigned, p_uncovered, p_carried_out) < 0
     or v_moved + p_unassigned - p_uncovered - p_carried_out <> p_expected_net
     or (p_expected_net >= 0 and p_uncovered + p_carried_out > 0)
     or (p_expected_net < 0 and p_unassigned > 0)
     -- Overspending is always covered. The enum keeps 'leave' for months closed before (ADR-0025).
     or (p_expected_net < 0 and (p_overspend is null or p_overspend = 'leave' or p_uncovered > 0))
     or (select count(*) <> count(distinct x.envelope_id) from jsonb_to_recordset(p_changes) as x(envelope_id uuid))
     or exists (
       select 1 from jsonb_to_recordset(p_changes) as x(envelope_id uuid, before bigint, change bigint)
        where (p_expected_net >= 0 and x.change < 0)
           or (p_expected_net < 0 and x.change > 0)
           or -x.change > greatest(x.before, 0)
           or not exists (select 1 from public.envelopes e
                           where e.id = x.envelope_id and e.user_id = (select auth.uid()) and e.rollover)) then
    raise exception 'invalid_input';
  end if;
  if exists (
    select 1 from public.fn_fund_balances(p_month) b
      full join jsonb_to_recordset(p_changes) as x(envelope_id uuid, before bigint)
        on x.envelope_id = b.envelope_id
     where x.before is distinct from b.balance) then
    raise exception 'month_changed';
  end if;

  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason)
  select p_month,
         case when x.change < 0 then x.envelope_id end,
         case when x.change > 0 then x.envelope_id end,
         abs(x.change), 'month_close'
    from jsonb_to_recordset(p_changes) as x(envelope_id uuid, change bigint)
   where x.change <> 0;

  update public.budget_months
     set closed_at = now(), closed_net = p_expected_net,
         closed_uncovered = p_uncovered, closed_unassigned = p_unassigned
   where id = v_month.id;

  perform public.fn_create_month(v_next);
  update public.budget_months set carried_in = p_carried_out
   where user_id = (select auth.uid()) and month = v_next;

  insert into public.settings (close_surplus, close_overspend, close_overspend_fund_id)
  values (p_surplus, p_overspend, p_overspend_fund_id)
  on conflict (user_id) do update
    set close_surplus = excluded.close_surplus,
        close_overspend = coalesce(excluded.close_overspend, public.settings.close_overspend),
        close_overspend_fund_id = coalesce(excluded.close_overspend_fund_id, public.settings.close_overspend_fund_id);
end;
$$;

commit;
