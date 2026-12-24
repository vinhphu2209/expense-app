-- First sign-in, budget saving, closing and reopening a month (#14, #27, #28, #32).
begin;

select plan(33);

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

-- Close with a surplus
create function pg_temp.close(p_month date, p_net bigint, p_fund text, p_change bigint, p_unassigned bigint, p_uncovered bigint, p_carried bigint)
returns void language sql as
  $$ select public.fn_close_month(p_month, p_net, jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env(p_fund), 'change', p_change)),
     p_unassigned, p_uncovered, p_carried, 'keep_pouring', 'one_fund', pg_temp.env('Emergency')) $$;

select throws_ok($$ select pg_temp.close('2026-10-01', 400000, 'Emergency', 400000, 0, 0, 0) $$, 'month_changed', 'rejects numbers that changed since the preview');
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, 'Emergency', 600000, 0, 0, 0) $$, 'invalid_input', 'rejects a close that creates money');
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, 'Bills', 500000, 0, 0, 0) $$, 'invalid_input', 'pours only into funds');
select throws_ok($$ select pg_temp.close('2026-09-01', 0, 'Emergency', 0, 0, 0, 0) $$, 'not_found', 'rejects a month without a budget');
select lives_ok($$ select pg_temp.close('2026-10-01', 500000, 'Emergency', 500000, 0, 0, 0) $$, 'closes the month');
select is(pg_temp.fund('Emergency', '2026-10-01'), 1500000::bigint, 'the fund received the surplus');
select throws_ok($$ select pg_temp.close('2026-10-01', 500000, 'Emergency', 500000, 0, 0, 0) $$, 'month_already_closed', 'rejects a second close');
select is((select close_overspend::text from public.settings), 'one_fund', 'remembers the last choice');

-- Next month was created from the closed one
select is((select income_planned from public.budget_months where month = '2026-11-01'), 10000000::bigint, 'next month copies the income');
select is((select assigned_amount from public.budget_lines l join public.budget_months m on m.id = l.budget_month_id
            where m.month = '2026-11-01' and l.envelope_id = pg_temp.env('Food & Groceries')), 2000000::bigint, 'next month uses the percentage, not the override');

-- Closed months are frozen for spending
select throws_ok($$ select pg_temp.spend('Bills', '2026-10-31T23:59:00+07', 1000) $$, 'month_already_closed', 'no new expense in a closed month');
select throws_ok($$ update public.transactions set occurred_at = '2026-11-02T12:00:00+07' where amount = 1200000 $$, 'month_already_closed', 'no moving an expense out of a closed month');
select throws_ok($$ update public.transactions set deleted_at = now() where amount = 1200000 $$, 'month_already_closed', 'no deleting an expense in a closed month');
select throws_ok($$ select public.fn_save_budget('2026-10-01', 1, '[]') $$, 'month_already_closed', 'no budget change in a closed month');

-- Reopen, change, close again with an overspend carried to the next month
select lives_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'reopens the month');
select is(pg_temp.fund('Emergency', '2026-10-01'), 1000000::bigint, 'reopening takes the surplus back');
select pg_temp.spend('Bills', '2026-10-20T12:00:00+07', 700000);
select throws_ok($$ select public.fn_close_month('2026-11-01', 3000000, '[]', 3000000, 0, 0, 'keep_pouring', null, null) $$, 'previous_month_open', 'closes months in order');
select lives_ok($$ select public.fn_close_month('2026-10-01', -200000, '[]', 0, 0, 200000, 'keep_pouring', 'next_month', null) $$, 'closes again with the overspend carried');
select is(public.fn_month_net('2026-11-01'), 2800000::bigint, 'next month starts with the carried overspend');
select lives_ok($$ select public.fn_close_month('2026-11-01', 2800000, '[]', 2800000, 0, 0, 'keep_pouring', null, null) $$, 'closes the next month');
select throws_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'next_month_closed', 'reopens only the latest closed month');

-- Another user
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select throws_ok($$ select public.fn_reopen_month('2026-11-01') $$, 'not_found', 'B cannot reopen A''s month');
select is(public.fn_month_net('2026-11-01'), 0::bigint, 'B sees nothing of A''s month');

select * from finish();
rollback;
