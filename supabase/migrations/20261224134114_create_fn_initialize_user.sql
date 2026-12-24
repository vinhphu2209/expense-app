-- Migration: create_fn_initialize_user
-- Issue: #14 (P0-05)
-- Backward compatible: yes (new function)
-- Rollback: forward-only; to undo, create a new migration dropping it.

begin;

-- First sign-in: creates the envelopes, accounts and current month of plan §3.1–3.2 with sample
-- percentages that the user then edits. Does nothing when the user already has envelopes.
create function public.fn_initialize_user()
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_month date := date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if v_user is null then
    raise exception 'unauthenticated';
  end if;
  -- Two first requests at once must not create everything twice.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  if exists (select 1 from public.envelope_groups where user_id = v_user) then
    return;
  end if;

  insert into public.envelope_groups (name, sort_order) values
    ('Fixed Expenses', 1), ('Living Expenses', 2), ('Incidental Expenses', 3), ('Investment - Saving', 4);

  insert into public.envelopes (group_id, name, rollover, pour_pct, icon, sort_order, archived_at)
  select g.id, x.name, x.fund, x.pour_pct, x.icon, x.sort_order, case when x.archived then now() end
    from (values
      ('Fixed Expenses', 'Home', false, 0, 'house', 1, false),
      ('Fixed Expenses', 'Bills', false, 0, 'receipt', 2, false),
      ('Fixed Expenses', 'Family', true, 10, 'users', 3, false),
      ('Living Expenses', 'Food & Groceries', false, 0, 'utensils', 4, false),
      ('Living Expenses', 'Transport', false, 0, 'fuel', 5, false),
      ('Incidental Expenses', 'Entertainment', false, 0, 'clapperboard', 6, false),
      ('Incidental Expenses', 'Shopping & Beauty', false, 0, 'shopping-bag', 7, false),
      ('Incidental Expenses', 'Health', true, 10, 'heart-pulse', 8, false),
      ('Investment - Saving', 'Sinking', true, 10, 'calendar-clock', 9, false),
      ('Investment - Saving', 'Emergency', true, 20, 'shield', 10, false),
      ('Investment - Saving', 'Investment', true, 20, 'trending-up', 11, false),
      ('Investment - Saving', 'Wedding', true, 10, 'gem', 12, false),
      ('Investment - Saving', 'Dating', true, 10, 'heart', 13, false),
      ('Investment - Saving', 'Study', true, 10, 'book-open', 14, false),
      ('Incidental Expenses', 'Miscellaneous', false, 0, 'circle-ellipsis', 15, true)
    ) as x(group_name, name, fund, pour_pct, icon, sort_order, archived)
    join public.envelope_groups g on g.user_id = v_user and g.name = x.group_name;

  -- Names used in the old sheets (plan §7).
  insert into public.envelope_aliases (envelope_id, alias)
  select e.id, x.alias
    from (values
      ('Family', 'FamilyFund'), ('Food & Groceries', 'Food'), ('Food & Groceries', 'Groceries'),
      ('Shopping & Beauty', 'Shopping'), ('Shopping & Beauty', 'Beauty'), ('Health', 'HealthFund'),
      ('Sinking', 'Sinking Fund'), ('Sinking', 'SinkingFund'), ('Emergency', 'Emergency Fund'),
      ('Emergency', 'EmergencyFund'), ('Investment', 'InvestmentFund'), ('Wedding', 'WeddingFund'),
      ('Dating', 'DatingFund'), ('Dating', 'ML'), ('Study', 'StudyFund')
    ) as x(name, alias)
    join public.envelopes e on e.user_id = v_user and e.name = x.name;

  insert into public.accounts (name, type, is_default) values
    ('MoMo', 'asset', true), ('Cash', 'asset', false), ('Shopee Later', 'liability', false);

  insert into public.settings (default_account_id)
  select id from public.accounts where user_id = v_user and is_default
  on conflict (user_id) do nothing;

  perform public.fn_create_month(v_month);
  update public.budget_lines l set pct = x.pct
    from (values
      ('Bills', 10), ('Family', 5), ('Food & Groceries', 20), ('Transport', 5), ('Entertainment', 5),
      ('Shopping & Beauty', 5), ('Health', 5), ('Sinking', 10), ('Emergency', 10), ('Investment', 10),
      ('Wedding', 5), ('Dating', 5), ('Study', 5)
    ) as x(name, pct)
    join public.envelopes e on e.user_id = v_user and e.name = x.name
   where l.user_id = v_user and l.envelope_id = e.id;
end;
$$;

revoke all on function public.fn_initialize_user() from public, anon;
grant execute on function public.fn_initialize_user() to authenticated;

commit;
