-- First sign-in, budget saving, closing and reopening a month (#14, #27, #28, #32).
begin;

select plan(71);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- First sign-in
select lives_ok($$ select public.fn_initialize_user() $$, 'initializes a new user');
select lives_ok($$ select public.fn_initialize_user() $$, 'a second call does nothing');
select is((select count(*) from public.envelopes where archived_at is null), 14::bigint, '14 active envelopes');
select is((select count(*) from public.envelopes where rollover), 8::bigint, '8 funds');
select is((select sum(pour_pct) from public.envelopes), 100.00, 'pour percentages add up to 100');
select is((select sum(pct) from public.budget_lines), 100.00, 'budget percentages add up to 100');
select is((select count(*) from public.accounts), 3::bigint, 'three accounts');

create function pg_temp.env(p_name text) returns uuid language sql as
  $$ select id from public.envelopes where name = p_name $$;
create function pg_temp.fund(p_name text, p_month date) returns bigint language sql as
  $$ select balance from public.fn_fund_balances(p_month) where envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.spend(p_name text, p_at timestamptz, p_amount bigint) returns void language sql as
  $$ insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
     select 'expense', p_amount, a.id, pg_temp.env(p_name), p_at, gen_random_uuid() from public.accounts a where a.is_default $$;

-- Budget for a past month; remove the current one so months stay in order.
reset role;
delete from public.budget_months where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select lives_ok($$ select public.fn_save_budget('2026-10-01', 10000000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Bills'), 'pct', 10, 'assigned_amount', 1000000, 'is_override', false),
  jsonb_build_object('envelope_id', pg_temp.env('Food & Groceries'), 'pct', 20, 'assigned_amount', 2500000, 'is_override', true),
  jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'pct', 10, 'assigned_amount', 1000000, 'is_override', false))) $$, 'saves a budget');
select is((select income_planned from public.budget_months where month = '2026-10-01'), 10000000::bigint, 'income saved');

select pg_temp.spend('Bills', '2026-10-10T12:00:00+07', 1200000);
select pg_temp.spend('Food & Groceries', '2026-10-31T23:30:00+07', 1800000);
select is(public.fn_month_net('2026-10-01'), 500000::bigint, 'regular envelopes offset each other');

-- p_moves: fund name → change; every other fund is sent unchanged, as the app does.
create function pg_temp.close(p_month date, p_net bigint, p_moves jsonb, p_unassigned bigint, p_uncovered bigint, p_carried bigint,
  p_overspend public.overspend_option default null) returns void language sql as
  $$ select public.fn_close_month(p_month, p_net,
       (select jsonb_agg(jsonb_build_object('envelope_id', b.envelope_id, 'before', b.balance, 'change', coalesce((p_moves->>e.name)::bigint, 0)))
          from public.fn_fund_balances(p_month) b join public.envelopes e on e.id = b.envelope_id),
       p_unassigned, p_uncovered, p_carried, 'keep_pouring', p_overspend, null) $$;

-- Rejected closes
select throws_ok($$ select pg_temp.close('2026-10-01', 400000, '{"Emergency": 400000}', 0, 0, 0) $$, 'month_changed', 'rejects a net that changed since the preview');
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, '{"Emergency": 600000}', 0, 0, 0) $$, 'invalid_input', 'rejects a close that creates money');
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, '{"Emergency": 600000}', 0, 100000, 0) $$, 'invalid_input', 'rejects a surplus with an uncovered part');
select throws_ok($$ select public.fn_close_month('2026-10-01', 500000, jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Bills'), 'before', 0, 'change', 500000)),
  0, 0, 0, 'keep_pouring', null, null) $$, 'invalid_input', 'pours only into funds');
select throws_ok($$ select public.fn_close_month('2026-10-01', 500000, jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'before', 0, 'change', 500000)),
  0, 0, 0, 'keep_pouring', null, null) $$, 'month_changed', 'rejects fund balances that changed since the preview');
select throws_ok($$ select pg_temp.close('2026-09-01', 0, '{}', 0, 0, 0) $$, 'not_found', 'rejects a month without a budget');
insert into public.transactions (id, type, amount, account_id, occurred_at, status, client_id)
  select 'a0000000-0000-0000-0000-000000000099', 'expense', 1000, id, '2026-10-05T12:00:00+07', 'pending', gen_random_uuid() from public.accounts where is_default;
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, '{"Emergency": 500000}', 0, 0, 0) $$, 'pending_transactions', 'rejects a month with expenses that have no envelope');
update public.transactions set occurred_at = '2026-08-05T12:00:00+07' where id = 'a0000000-0000-0000-0000-000000000099';
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, '{"Emergency": 500000}', 0, 0, 0) $$, 'pending_transactions', 'also when it is from before the first budget month');
update public.transactions set deleted_at = now() where id = 'a0000000-0000-0000-0000-000000000099';

-- Close with a surplus over two funds
select lives_ok($$ select pg_temp.close('2026-10-01', 500000, '{"Emergency": 300000, "Study": 200000}', 0, 0, 0) $$, 'closes the month');
select is(pg_temp.fund('Emergency', '2026-10-01'), 1300000::bigint, 'the first fund received its share');
select is(pg_temp.fund('Study', '2026-10-01'), 200000::bigint, 'the second fund received its share');
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, '{}', 500000, 0, 0) $$, 'month_already_closed', 'rejects a second close');

-- Next month was created from the closed one
select is((select income_planned from public.budget_months where month = '2026-11-01'), 10000000::bigint, 'next month copies the income');
select is((select assigned_amount from public.budget_lines l join public.budget_months m on m.id = l.budget_month_id
            where m.month = '2026-11-01' and l.envelope_id = pg_temp.env('Food & Groceries')), 2000000::bigint, 'next month uses the percentage, not the override');

-- A closed month is frozen
select throws_ok($$ select pg_temp.spend('Bills', '2026-10-31T23:59:00+07', 1000) $$, 'month_already_closed', 'no new expense in a closed month');
select lives_ok($$ select pg_temp.spend('Transport', '2026-11-01T00:00:00+07', 1000) $$, 'midnight on the first belongs to the open month');
select throws_ok($$ update public.transactions set occurred_at = '2026-11-02T12:00:00+07' where amount = 1200000 $$, 'month_already_closed', 'no moving an expense out of a closed month');
select throws_ok($$ update public.transactions set deleted_at = now() where amount = 1200000 $$, 'month_already_closed', 'no deleting an expense in a closed month');
select lives_ok($$ insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select type, amount, account_id, envelope_id, occurred_at, client_id from public.transactions where amount = 1200000
  on conflict (user_id, client_id) do nothing $$, 'a retry of a saved expense does nothing instead of failing');
select throws_ok($$ select public.fn_save_budget('2026-10-01', 1, '[]') $$, 'month_already_closed', 'no budget change in a closed month');
select throws_ok($$ update public.budget_lines set assigned_amount = 1 where budget_month_id = (select id from public.budget_months where month = '2026-10-01') $$, 'month_already_closed', 'no direct change of a closed budget line');
select throws_ok($$ update public.budget_months set income_planned = 1 where month = '2026-10-01' $$, 'month_already_closed', 'no direct change of a closed income');
select throws_ok($$ update public.budget_months set closed_at = null where month = '2026-10-01' $$, '42501', null, 'clients cannot write close results');
select throws_ok($$ insert into public.envelope_movements (month, to_envelope_id, amount, reason) values ('2026-10-01', pg_temp.env('Study'), 1, 'month_close') $$, '42501', null, 'clients cannot write month-close movements');
select throws_ok($$ insert into public.envelope_movements (month, to_envelope_id, amount, reason) values ('2026-10-01', pg_temp.env('Study'), 1, 'manual') $$, 'month_already_closed', 'no manual movement in a closed month');
select throws_ok($$ select public.fn_create_month('2026-09-01') $$, 'next_month_closed', 'no new month before a closed one');
select throws_ok($$ select public.fn_save_budget('2026-09-01', 1, '[]') $$, 'next_month_closed', 'no new budget before a closed month');
select throws_ok($$ insert into public.budget_months (month) values ('2026-09-01') $$, 'next_month_closed', 'no direct month before a closed one');
select throws_ok($$ update public.budget_months set month = '2026-08-01' where month = '2026-11-01' $$, '42501', null, 'a month cannot be moved');
select throws_ok($$ select pg_temp.spend('Bills', '2026-09-15T12:00:00+07', 1000) $$, 'month_already_closed', 'no expense before a closed month, even without a budget');
select throws_ok($$ insert into public.envelope_movements (month, from_envelope_id, amount, reason) values ('2026-09-01', pg_temp.env('Emergency'), 1, 'manual') $$, 'month_already_closed', 'no manual movement before a closed month');
select throws_ok($$ update public.envelopes set rollover = true where name = 'Bills' $$, 'invalid_input', 'a used envelope cannot become a fund');

-- Reopen: balances return exactly, also after a second round
select lives_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'reopens the month');
select is(pg_temp.fund('Emergency', '2026-10-01'), 1000000::bigint, 'reopening takes the surplus back');
select pg_temp.close('2026-10-01', 500000, '{"Emergency": 500000}', 0, 0, 0);
select public.fn_reopen_month('2026-10-01');
select is(pg_temp.fund('Emergency', '2026-10-01'), 1000000::bigint, 'a second reopen returns to the same balance');

-- Overspend: October's net becomes -200,000. November is 1,000,000 + 2,000,000 planned - 1,000 spent.
select pg_temp.spend('Bills', '2026-10-20T12:00:00+07', 700000);
select throws_ok($$ select pg_temp.close('2026-11-01', 0, '{}', 0, 0, 0) $$, 'previous_month_open', 'closes months in order');
select throws_ok($$ select pg_temp.close('2026-10-01', -200000, '{"Study": -200000}', 0, 0, 0, 'one_fund') $$, 'invalid_input', 'a fund never gives more than it has');
select throws_ok($$ select public.fn_close_month('2026-10-01', -200000,
  (select jsonb_agg(jsonb_build_object('envelope_id', b.envelope_id, 'before', b.balance, 'change', case when b.envelope_id = pg_temp.env('Emergency') then -100000 else 0 end))
     from public.fn_fund_balances('2026-10-01') b, generate_series(1, 2)),
  0, 0, 0, 'keep_pouring', 'split_funds', null) $$, 'invalid_input', 'rejects the same fund twice');
update public.budget_months set income_planned = 12000000 where month = '2026-11-01';
select lives_ok($$ select pg_temp.close('2026-10-01', -200000, '{"Emergency": -200000}', 0, 0, 0, 'one_fund') $$, 'takes the overspend from a fund');
select is((select income_planned from public.budget_months where month = '2026-11-01'), 12000000::bigint, 'closing keeps a next month that was budgeted ahead');
select is(pg_temp.fund('Emergency', '2026-10-01'), 800000::bigint, 'the fund paid the overspend');
select is((select close_overspend::text from public.settings), 'one_fund', 'remembers the last choice');
select public.fn_reopen_month('2026-10-01');
select is(pg_temp.fund('Emergency', '2026-10-01'), 1000000::bigint, 'reopening gives the money back');
select throws_ok($$ select pg_temp.close('2026-10-01', -200000, '{}', 0, 200000, 0, 'leave') $$, 'invalid_input', 'overspending cannot be left as it is');
select throws_ok($$ select pg_temp.close('2026-10-01', -200000, '{}', 0, 0, 200000, 'leave') $$, 'invalid_input', 'the old option is refused, whatever the amounts');
select throws_ok($$ select pg_temp.close('2026-10-01', -200000, '{"Emergency": -200000}', 0, 0, 0) $$, 'invalid_input', 'overspending needs a choice');
select throws_ok($$ select pg_temp.close('2026-10-01', -200000, '{"Emergency": -150000}', 0, 50000, 0, 'one_fund') $$, 'invalid_input', 'a fund that covers a part only is not enough');
select throws_ok($$ select pg_temp.close('2026-10-01', -200000, '{"Emergency": -150000}', 0, 50000, 0, 'split_funds') $$, 'invalid_input', 'nor are all funds together');
select throws_ok($$ select pg_temp.close('2026-10-01', -200000, '{}', 0, 50000, 150000, 'next_month') $$, 'invalid_input', 'nor is carrying a part');
-- A month that was closed with 'leave' before ADR-0025
reset role;
update public.budget_months set closed_at = now(), closed_net = -200000, closed_uncovered = 200000, closed_unassigned = 0
 where user_id = '11111111-1111-1111-1111-111111111111' and month = '2026-10-01';
set local role authenticated;
select lives_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'a month that was left uncovered earlier can be reopened');
select lives_ok($$ select pg_temp.close('2026-10-01', -200000, '{}', 0, 0, 200000, 'next_month') $$, 'carries the overspend');
select is(public.fn_month_net('2026-11-01'), 2799000::bigint, 'next month starts with the carried overspend');
select public.fn_reopen_month('2026-10-01');
select is((select carried_in from public.budget_months where month = '2026-11-01'), 0::bigint, 'reopening removes the carried overspend');

-- Moving money by hand out of a regular envelope lowers the result
insert into public.envelope_movements (month, from_envelope_id, to_envelope_id, amount, reason)
  values ('2026-11-01', pg_temp.env('Bills'), pg_temp.env('Study'), 499000, 'manual');
select is(public.fn_month_net('2026-11-01'), 2500000::bigint, 'a manual move is not counted twice');

select pg_temp.close('2026-10-01', -200000, '{"Emergency": -200000}', 0, 0, 0, 'one_fund');
select lives_ok($$ select pg_temp.close('2026-11-01', 2500000, '{}', 2500000, 0, 0) $$, 'closes the next month');
select throws_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'next_month_closed', 'reopens only the latest closed month');

-- Another user
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select throws_ok($$ select public.fn_reopen_month('2026-11-01') $$, 'not_found', 'B cannot reopen A''s month');
select throws_ok($$ select public.fn_close_month('2026-12-01', 0, '[]', 0, 0, 0, 'keep_pouring', null, null) $$, 'not_found', 'B cannot close A''s month');
select throws_ok($$ insert into public.budget_lines (user_id, budget_month_id, envelope_id, pct, assigned_amount)
  select '11111111-1111-1111-1111-111111111111', gen_random_uuid(), gen_random_uuid(), 1, 1 $$, 'not_found', 'B learns nothing about A''s month');
select is(public.fn_month_net('2026-11-01'), 0::bigint, 'B sees nothing of A''s month');

-- Deleting an account still works with closed months.
reset role;
select lives_ok($$ delete from auth.users where id = '11111111-1111-1111-1111-111111111111' $$, 'a user with closed months can be deleted');

select * from finish();
rollback;
