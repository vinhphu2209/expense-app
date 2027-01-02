-- Migration: create_fn_start_over
-- Issue: #149
-- Backward compatible: yes (new function)
-- Rollback: forward-only; to undo, create a new migration dropping it.

begin;

-- Sets the income, the fund balances and the accounts of an open month together (ADR-0029), with the
-- numbers worked out by the app (src/lib/domain/start-over).
-- p_lines: as in fn_save_budget. p_funds: [{envelope_id, before, saved}], p_accounts: [{account_id,
-- before, balance}]. `before` is what the user saw. A fund counts without this month's plan. When
-- anything changed since, nothing is saved: two requests at once can never add up.
create function public.fn_start_over(
  p_month date,
  p_expected_net bigint,
  p_income bigint,
  p_lines jsonb,
  p_funds jsonb,
  p_accounts jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_month public.budget_months;
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated';
  end if;
  -- One budget operation at a time per user, as for closing a month.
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
  if exists (select 1 from public.transactions
              where user_id = (select auth.uid()) and type = 'expense' and status = 'pending' and deleted_at is null
                and date_trunc('month', occurred_at at time zone 'Asia/Ho_Chi_Minh')::date <= p_month) then
    raise exception 'pending_transactions';
  end if;

  -- Setting one account by hand does not take the lock above.
  perform 1 from public.accounts where user_id = (select auth.uid()) for update;

  if p_income is null or p_income < 0
     or exists (select 1 from jsonb_to_recordset(p_funds) as x(before bigint, saved bigint)
                 where x.before is null or x.saved is null or x.saved < 0)
     or (select count(*) <> count(distinct x.envelope_id) from jsonb_to_recordset(p_funds) as x(envelope_id uuid))
     or (select count(*) <> count(distinct x.account_id) from jsonb_to_recordset(p_accounts) as x(account_id uuid))
     -- An asset holds money; a debt is a negative balance (plan §3.3).
     or exists (
       select 1 from jsonb_to_recordset(p_accounts) as x(account_id uuid, before bigint, balance bigint)
         left join public.accounts a on a.user_id = (select auth.uid()) and a.id = x.account_id
        where x.before is null or x.balance is null
           or (a.type = 'asset' and x.balance < 0) or (a.type = 'liability' and x.balance > 0)) then
    raise exception 'invalid_input';
  end if;

  -- A fund or account that is unknown, or that is missing while it holds something, also differs.
  if public.fn_month_net(p_month) is distinct from p_expected_net
     or exists (
       select 1 from public.fn_fund_balances(p_month) b
         full join jsonb_to_recordset(p_funds) as x(envelope_id uuid, before bigint)
           on x.envelope_id = b.envelope_id
        where coalesce(x.before, 0) is distinct from b.balance - b.assigned)
     or exists (
       select 1 from (select v.account_id, v.balance
                        from public.v_account_balance v
                        join public.accounts a on a.user_id = v.user_id and a.id = v.account_id
                       where v.user_id = (select auth.uid()) and a.archived_at is null) b
         full join jsonb_to_recordset(p_accounts) as x(account_id uuid, before bigint)
           on x.account_id = b.account_id
        where x.before is distinct from b.balance) then
    raise exception 'month_changed';
  end if;

  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason)
  select p_month,
         case when x.saved < x.before then x.envelope_id end,
         case when x.saved > x.before then x.envelope_id end,
         abs(x.saved - x.before), 'manual'
    from jsonb_to_recordset(p_funds) as x(envelope_id uuid, before bigint, saved bigint)
   where x.saved <> x.before;

  update public.accounts a
     set opening_balance = a.opening_balance + x.balance - x.before
    from jsonb_to_recordset(p_accounts) as x(account_id uuid, before bigint, balance bigint)
   where a.user_id = (select auth.uid()) and a.id = x.account_id and x.balance <> x.before;

  perform public.fn_save_budget(p_month, p_income, p_lines);
end;
$$;

revoke all on function public.fn_start_over(date, bigint, bigint, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.fn_start_over(date, bigint, bigint, jsonb, jsonb, jsonb) to authenticated;

commit;
