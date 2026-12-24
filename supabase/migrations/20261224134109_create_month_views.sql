-- Migration: create_month_views
-- Issue: #26 (P1-06), #31 (P2-01)
-- Backward compatible: yes (new objects)
-- Rollback: forward-only; to undo, create a new migration dropping them.

begin;

-- Per envelope and month in Asia/Ho_Chi_Minh: planned, spent, and moved by month close or by hand.
-- Only confirmed, not deleted expenses are spending; transfers and movements never are (ADR-0003).
create view public.v_envelope_month with (security_invoker = true) as
select user_id, envelope_id, month,
       sum(assigned)::bigint as assigned,
       sum(spent)::bigint as spent,
       sum(moved)::bigint as moved
  from (
    select l.user_id, l.envelope_id, m.month, l.assigned_amount as assigned, 0::bigint as spent, 0::bigint as moved
      from public.budget_lines l
      join public.budget_months m on m.user_id = l.user_id and m.id = l.budget_month_id
    union all
    select t.user_id, t.envelope_id,
           date_trunc('month', t.occurred_at at time zone 'Asia/Ho_Chi_Minh')::date,
           0, t.amount, 0
      from public.transactions t
     where t.type = 'expense' and t.status = 'confirmed' and t.deleted_at is null
    union all
    select v.user_id, v.to_envelope_id, v.month, 0, 0, v.amount
      from public.envelope_movements v where v.to_envelope_id is not null
    union all
    select v.user_id, v.from_envelope_id, v.month, 0, 0, -v.amount
      from public.envelope_movements v where v.from_envelope_id is not null
  ) parts
 group by user_id, envelope_id, month;

create view public.v_month_summary with (security_invoker = true) as
select m.user_id, m.month, m.income_planned, m.carried_in, m.closed_at,
       coalesce(sum(v.assigned), 0)::bigint as assigned,
       coalesce(sum(v.spent), 0)::bigint as spent
  from public.budget_months m
  left join public.v_envelope_month v on v.user_id = m.user_id and v.month = m.month
 group by m.user_id, m.id;

-- Money really in each account. Pending expenses count here: the money has already left, only the
-- envelope is unknown.
create view public.v_account_balance with (security_invoker = true) as
select a.user_id, a.id as account_id,
       (a.opening_balance + coalesce(sum(
         case
           when t.type = 'income' then t.amount
           when t.type = 'transfer' and t.to_account_id = a.id then t.amount
           else -t.amount
         end), 0))::bigint as balance
  from public.accounts a
  left join public.transactions t
    on t.user_id = a.user_id and t.deleted_at is null and a.id in (t.account_id, t.to_account_id)
 group by a.user_id, a.id;

revoke all on table public.v_envelope_month, public.v_month_summary, public.v_account_balance
  from anon, authenticated;
grant select on table public.v_envelope_month, public.v_month_summary, public.v_account_balance
  to authenticated;

-- Balance of every fund at the end of a month: everything planned, spent and moved up to then.
create function public.fn_fund_balances(p_month date)
returns table (envelope_id uuid, opening bigint, assigned bigint, spent bigint, moved bigint, balance bigint)
language sql
stable
set search_path = ''
as $$
  select e.id,
         coalesce(sum(v.assigned - v.spent + v.moved) filter (where v.month < p_month), 0)::bigint,
         coalesce(sum(v.assigned) filter (where v.month = p_month), 0)::bigint,
         coalesce(sum(v.spent) filter (where v.month = p_month), 0)::bigint,
         coalesce(sum(v.moved) filter (where v.month = p_month), 0)::bigint,
         coalesce(sum(v.assigned - v.spent + v.moved), 0)::bigint
    from public.envelopes e
    left join public.v_envelope_month v
      on v.user_id = e.user_id and v.envelope_id = e.id and v.month <= p_month
   where e.rollover and e.user_id = (select auth.uid())
   group by e.id;
$$;

revoke all on function public.fn_fund_balances(date) from public, anon;
grant execute on function public.fn_fund_balances(date) to authenticated;

commit;
