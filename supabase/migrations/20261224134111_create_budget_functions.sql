-- Migration: create_budget_functions
-- Issue: #27 (P1-07), #28 (P1-08)
-- Backward compatible: yes (new functions)
-- Rollback: forward-only; to undo, create a new migration dropping them.

begin;

-- Creates a month by copying income and percentages from the latest earlier month (plan §3.5).
-- Overrides are not copied. Does nothing when the month exists.
create function public.fn_create_month(p_month date)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_previous public.budget_months;
begin
  select * into v_previous from public.budget_months
   where user_id = (select auth.uid()) and month < p_month order by month desc limit 1;

  insert into public.budget_months (month, income_planned)
  values (p_month, coalesce(v_previous.income_planned, 0))
  on conflict (user_id, month) do nothing
  returning id into v_id;
  if v_id is null then
    return;
  end if;

  insert into public.budget_lines (budget_month_id, envelope_id, pct, assigned_amount)
  select v_id, e.id, coalesce(l.pct, 0),
         round(coalesce(v_previous.income_planned, 0) * coalesce(l.pct, 0) / 100, -3)::bigint
    from public.envelopes e
    left join public.budget_lines l
      on l.user_id = e.user_id and l.envelope_id = e.id and l.budget_month_id = v_previous.id
   where e.user_id = (select auth.uid()) and e.archived_at is null;
end;
$$;

-- Saves income and lines together. p_lines: [{envelope_id, pct, assigned_amount, is_override}].
create function public.fn_save_budget(p_month date, p_income bigint, p_lines jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_month public.budget_months;
begin
  insert into public.budget_months (month, income_planned) values (p_month, p_income)
  on conflict (user_id, month) do nothing;
  select * into v_month from public.budget_months
   where user_id = (select auth.uid()) and month = p_month for update;
  if v_month.closed_at is not null then
    raise exception 'month_already_closed';
  end if;

  update public.budget_months set income_planned = p_income where id = v_month.id;
  insert into public.budget_lines (budget_month_id, envelope_id, pct, assigned_amount, is_override)
  select v_month.id, x.envelope_id, x.pct, x.assigned_amount, x.is_override
    from jsonb_to_recordset(p_lines)
      as x(envelope_id uuid, pct numeric, assigned_amount bigint, is_override boolean)
  on conflict (budget_month_id, envelope_id) do update
    set pct = excluded.pct, assigned_amount = excluded.assigned_amount, is_override = excluded.is_override;
end;
$$;

revoke all on function public.fn_create_month(date) from public, anon;
revoke all on function public.fn_save_budget(date, bigint, jsonb) from public, anon;
grant execute on function public.fn_create_month(date) to authenticated;
grant execute on function public.fn_save_budget(date, bigint, jsonb) to authenticated;

commit;
