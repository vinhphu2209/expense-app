-- Migration: create_month_close_functions
-- Issue: #32 (P2-02)
-- Backward compatible: yes (new functions; the trigger only affects closed months, none exist yet)
-- Rollback: forward-only; to undo, create a new migration dropping them.

begin;

-- Result of the regular envelopes: planned − spent − overspend carried in (plan §3.5).
create function public.fn_month_net(p_month date)
returns bigint
language sql
stable
set search_path = ''
as $$
  select (coalesce((
            select sum(v.assigned - v.spent)
              from public.v_envelope_month v
              join public.envelopes e on e.user_id = v.user_id and e.id = v.envelope_id
             where v.month = p_month and v.user_id = (select auth.uid()) and not e.rollover), 0)
          - coalesce((
            select m.carried_in from public.budget_months m
             where m.month = p_month and m.user_id = (select auth.uid())), 0))::bigint;
$$;

-- Applies a close worked out by planMonthClose() (src/lib/domain/month-close) in one transaction.
-- p_changes: [{envelope_id, change}]. The database checks the numbers again: nothing may have
-- changed since the preview, and no money may appear or disappear.
create function public.fn_close_month(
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
set search_path = ''
as $$
declare
  v_month public.budget_months;
  v_next date := (p_month + interval '1 month')::date;
  v_moved numeric;
begin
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
  if public.fn_month_net(p_month) <> p_expected_net then
    raise exception 'month_changed';
  end if;

  select coalesce(sum(x.change), 0) into v_moved
    from jsonb_to_recordset(p_changes) as x(envelope_id uuid, change bigint);
  if least(p_unassigned, p_uncovered, p_carried_out) < 0
     or v_moved + p_unassigned - p_uncovered - p_carried_out <> p_expected_net
     or exists (select 1 from jsonb_to_recordset(p_changes) as x(envelope_id uuid, change bigint)
                 where not exists (select 1 from public.envelopes e
                                    where e.id = x.envelope_id and e.user_id = (select auth.uid()) and e.rollover)) then
    raise exception 'invalid_input';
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

-- Undoes the latest close with opposite movements (history is insert-only), so a forgotten
-- expense can be added and the month closed again.
create function public.fn_reopen_month(p_month date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_month public.budget_months;
begin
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

  update public.budget_months
     set closed_at = null, closed_net = null, closed_uncovered = null, closed_unassigned = null
   where id = v_month.id;
  update public.budget_months set carried_in = 0
   where user_id = (select auth.uid()) and month = (p_month + interval '1 month')::date;
end;
$$;

-- Spending in a closed month is frozen: changing it would silently break the close result.
-- FOR SHARE locks the month whether it is open or closed, so this write and a concurrent close wait
-- for each other: the close counts this expense, or this write sees the closed month.
create function public.fn_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_row public.transactions;
  v_closed_at timestamptz;
begin
  foreach v_row in array (case when tg_op = 'UPDATE' then array[old, new] else array[new] end) loop
    if v_row.type = 'expense' and v_row.deleted_at is null then
      select m.closed_at into v_closed_at from public.budget_months m
        where m.user_id = v_row.user_id
          and m.month = date_trunc('month', v_row.occurred_at at time zone 'Asia/Ho_Chi_Minh')::date
        for share;
      if v_closed_at is not null then
        raise exception 'month_already_closed';
      end if;
    end if;
  end loop;
  return new;
end;
$$;

create trigger trg_transactions_guard_closed_month
  before insert or update on public.transactions
  for each row execute function public.fn_guard_closed_month();

revoke all on function public.fn_guard_closed_month() from public, anon, authenticated;
revoke all on function public.fn_month_net(date) from public, anon;
revoke all on function public.fn_reopen_month(date) from public, anon;
revoke all on function public.fn_close_month(date, bigint, jsonb, bigint, bigint, bigint, public.surplus_option, public.overspend_option, uuid) from public, anon;
grant execute on function public.fn_month_net(date) to authenticated;
grant execute on function public.fn_reopen_month(date) to authenticated;
grant execute on function public.fn_close_month(date, bigint, jsonb, bigint, bigint, bigint, public.surplus_option, public.overspend_option, uuid) to authenticated;

commit;
