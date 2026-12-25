-- Migration: create_cover_functions
-- Issue: #93
-- Backward compatible: yes (new functions)
-- Rollback: forward-only; to undo, create a new migration dropping them.

begin;

-- What each fund can give in a month: its lowest balance from then on, because later months may
-- already have spent some of it.
create function public.fn_fund_available(p_month date)
returns table (envelope_id uuid, available bigint)
language sql
stable
set search_path = ''
as $$
  select f.envelope_id, least(f.balance, min(r.balance))::bigint
    from public.fn_fund_balances(p_month) f
    left join (
      select v.envelope_id, v.month,
             sum(v.assigned - v.spent + v.moved) over (partition by v.envelope_id order by v.month) as balance
        from public.v_envelope_month v
       where v.user_id = (select auth.uid())
    ) r on r.envelope_id = f.envelope_id and r.month > p_month
   group by f.envelope_id, f.balance;
$$;

-- Covers an envelope below zero from others, as manual movements (no money transactions, ADR-0003).
-- p_short is how far below zero the user saw it; p_sources: [{envelope_id, amount}].
create function public.fn_cover_envelope(p_month date, p_envelope_id uuid, p_short bigint, p_sources jsonb)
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

  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason)
  select p_month, x.envelope_id, p_envelope_id, x.amount, 'manual'
    from jsonb_to_recordset(p_sources) as x(envelope_id uuid, amount bigint);
end;
$$;

-- Gives back everything one envelope gave another by hand in a month. p_amount is the total the
-- user saw, so a repeated request does nothing.
create function public.fn_undo_cover(p_month date, p_from_envelope_id uuid, p_to_envelope_id uuid, p_amount bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_moved bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 1));
  select coalesce(sum(case when m.from_envelope_id = p_from_envelope_id then m.amount else -m.amount end), 0)
    into v_moved
    from public.envelope_movements m
   where m.user_id = (select auth.uid()) and m.month = p_month and m.reason = 'manual'
     and ((m.from_envelope_id = p_from_envelope_id and m.to_envelope_id = p_to_envelope_id)
       or (m.from_envelope_id = p_to_envelope_id and m.to_envelope_id = p_from_envelope_id));
  if v_moved <= 0 or v_moved is distinct from p_amount then
    raise exception 'month_changed';
  end if;
  insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason, note)
  values (p_month, p_to_envelope_id, p_from_envelope_id, p_amount, 'manual', 'undone');
end;
$$;

revoke all on function public.fn_fund_available(date) from public, anon;
grant execute on function public.fn_fund_available(date) to authenticated;
revoke all on function public.fn_cover_envelope(date, uuid, bigint, jsonb) from public, anon;
revoke all on function public.fn_undo_cover(date, uuid, uuid, bigint) from public, anon;
grant execute on function public.fn_cover_envelope(date, uuid, bigint, jsonb) to authenticated;
grant execute on function public.fn_undo_cover(date, uuid, uuid, bigint) to authenticated;

commit;
