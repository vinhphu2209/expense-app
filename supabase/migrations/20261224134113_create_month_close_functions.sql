-- Migration: create_month_close_functions
-- Issue: #32 (P2-02)
-- Backward compatible: yes (new functions; the guards only affect closed months, none exist yet)
-- Rollback: forward-only; to undo, create a new migration dropping them.

begin;

-- Result of the regular envelopes: planned − spent ± moved by hand − overspend carried in (plan §3.5).
create function public.fn_month_net(p_month date)
returns bigint
language sql
stable
set search_path = ''
as $$
  select (coalesce((
            select sum(v.assigned - v.spent + v.moved)
              from public.v_envelope_month v
              join public.envelopes e on e.user_id = v.user_id and e.id = v.envelope_id
             where v.month = p_month and v.user_id = (select auth.uid()) and not e.rollover), 0)
          - coalesce((
            select m.carried_in from public.budget_months m
             where m.month = p_month and m.user_id = (select auth.uid())), 0))::bigint;
$$;

-- Applies a close worked out by planMonthClose() (src/lib/domain/month-close) in one transaction.
-- p_changes: [{envelope_id, before, change}] for every fund. The database checks the numbers again:
-- nothing may have changed since the preview, and no money may appear or disappear.
-- SECURITY DEFINER because clients may not write close results or 'month_close' movements directly.
-- Every statement is limited to auth.uid().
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
  -- An expense without an envelope would be frozen by the close and missing from its result.
  if exists (select 1 from public.transactions
              where user_id = (select auth.uid()) and type = 'expense' and status = 'pending' and deleted_at is null
                and date_trunc('month', occurred_at at time zone 'Asia/Ho_Chi_Minh')::date = p_month) then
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

-- Undoes the latest close with opposite movements (history is insert-only), so a forgotten
-- expense can be added and the month closed again. SECURITY DEFINER like fn_close_month.
create function public.fn_reopen_month(p_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month public.budget_months;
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

  update public.budget_months
     set closed_at = null, closed_net = null, closed_uncovered = null, closed_unassigned = null
   where id = v_month.id;
  update public.budget_months set carried_in = 0
   where user_id = (select auth.uid()) and month = (p_month + interval '1 month')::date;
end;
$$;

-- Raises when a month is frozen: closed, or before a closed month. Months close in order, so it is
-- enough to look at the first budget month from p_month on. FOR SHARE locks it whether it is open
-- or closed, so a write and a concurrent close wait for each other: the close counts the write, or
-- the write sees the closed month.
create function public.fn_assert_month_open(p_user_id uuid, p_month date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_closed_at timestamptz;
begin
  select m.closed_at into v_closed_at from public.budget_months m
    where m.user_id = p_user_id and m.month >= p_month
    order by m.month limit 1 for share;
  if v_closed_at is not null then
    raise exception 'month_already_closed';
  end if;
end;
$$;

-- Spending in a frozen month cannot change: it would silently break the close result.
create function public.fn_guard_closed_month()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_month date;
begin
  -- A retry of a saved expense must reach the unique constraint (and do nothing), not fail here.
  if tg_op = 'INSERT' and exists (select 1 from public.transactions t
                                   where t.user_id = new.user_id and t.client_id = new.client_id) then
    return new;
  end if;
  -- Oldest month first, like fn_close_month, so the two cannot deadlock.
  for v_month in
    select distinct date_trunc('month', t.occurred_at at time zone 'Asia/Ho_Chi_Minh')::date
      from unnest(case when tg_op = 'UPDATE' then array[old, new] else array[new] end) t
     where t.type = 'expense' and t.deleted_at is null
     order by 1
  loop
    perform public.fn_assert_month_open(new.user_id, v_month);
  end loop;
  return new;
end;
$$;

create trigger trg_transactions_guard_closed_month
  before insert or update on public.transactions
  for each row execute function public.fn_guard_closed_month();

-- The budget of a closed month is frozen too. SECURITY DEFINER only to see whether the owner is
-- being deleted (auth.users cascade), which must stay possible.
create function public.fn_guard_closed_budget_line()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.budget_lines;
  v_closed_at timestamptz;
begin
  if tg_op = 'DELETE' and not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;
  foreach v_row in array (case tg_op when 'UPDATE' then array[old, new] when 'DELETE' then array[old] else array[new] end) loop
    -- This check runs before row level security: say nothing about another user's month.
    if (select auth.uid()) <> v_row.user_id then
      raise exception 'not_found';
    end if;
    select m.closed_at into v_closed_at from public.budget_months m
      where m.user_id = v_row.user_id and m.id = v_row.budget_month_id for share;
    if v_closed_at is not null then
      raise exception 'month_already_closed';
    end if;
  end loop;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger trg_budget_lines_guard_closed_month
  before insert or update or delete on public.budget_lines
  for each row execute function public.fn_guard_closed_budget_line();

create function public.fn_guard_closed_budget_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.closed_at is not null and new.closed_at is not null then
    raise exception 'month_already_closed';
  end if;
  return new;
end;
$$;

create trigger trg_budget_months_guard_closed_month
  before update of month, income_planned, carried_in on public.budget_months
  for each row execute function public.fn_guard_closed_budget_month();

-- An open month before a closed one could never be closed.
create function public.fn_guard_new_budget_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.budget_months m
              where m.user_id = new.user_id and m.month > new.month and m.closed_at is not null) then
    raise exception 'next_month_closed';
  end if;
  return new;
end;
$$;

create trigger trg_budget_months_guard_new_month
  before insert on public.budget_months
  for each row execute function public.fn_guard_new_budget_month();

create function public.fn_guard_closed_movement()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.fn_assert_month_open(new.user_id, new.month);
  return new;
end;
$$;

-- Reopening writes 'month_close' movements while the month is still closed.
create trigger trg_envelope_movements_guard_closed_month
  before insert on public.envelope_movements
  for each row when (new.reason = 'manual') execute function public.fn_guard_closed_movement();

-- Turning a used regular envelope into a fund (or back) would rewrite the balances of past months.
create function public.fn_guard_envelope_rollover()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.v_envelope_month v where v.user_id = old.user_id and v.envelope_id = old.id) then
    raise exception 'invalid_input';
  end if;
  return new;
end;
$$;

create trigger trg_envelopes_guard_rollover
  before update of rollover on public.envelopes
  for each row when (old.rollover is distinct from new.rollover)
  execute function public.fn_guard_envelope_rollover();

-- Clients write only the planned side of a month; close results come from the functions above.
revoke insert, update on table public.budget_months from authenticated;
grant insert (id, user_id, month, income_planned, income_gross, bhxh_salary),
      update (income_planned, income_gross, bhxh_salary)
  on table public.budget_months to authenticated;
drop policy "envelope_movements: insert own rows" on public.envelope_movements;
create policy "envelope_movements: insert own rows" on public.envelope_movements
  for insert to authenticated with check ((select auth.uid()) = user_id and reason = 'manual');

revoke all on function public.fn_guard_closed_month() from public, anon, authenticated;
revoke all on function public.fn_guard_closed_budget_line() from public, anon, authenticated;
revoke all on function public.fn_guard_closed_budget_month() from public, anon, authenticated;
revoke all on function public.fn_guard_closed_movement() from public, anon, authenticated;
revoke all on function public.fn_guard_new_budget_month() from public, anon, authenticated;
revoke all on function public.fn_assert_month_open(uuid, date) from public, anon;
grant execute on function public.fn_assert_month_open(uuid, date) to authenticated;
revoke all on function public.fn_guard_envelope_rollover() from public, anon, authenticated;
revoke all on function public.fn_month_net(date) from public, anon;
revoke all on function public.fn_reopen_month(date) from public, anon;
revoke all on function public.fn_close_month(date, bigint, jsonb, bigint, bigint, bigint, public.surplus_option, public.overspend_option, uuid) from public, anon;
grant execute on function public.fn_month_net(date) to authenticated;
grant execute on function public.fn_reopen_month(date) to authenticated;
grant execute on function public.fn_close_month(date, bigint, jsonb, bigint, bigint, bigint, public.surplus_option, public.overspend_option, uuid) to authenticated;

commit;
