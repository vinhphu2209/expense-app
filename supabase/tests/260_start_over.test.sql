-- Starting a month over (#149).
begin;

select plan(21);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select public.fn_initialize_user();
select set_config('test.other_account', (select id::text from public.accounts where is_default), true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select public.fn_initialize_user();
create function pg_temp.env(p_name text) returns uuid language sql as
  $$ select id from public.envelopes where name = p_name $$;
create function pg_temp.fund(p_name text) returns bigint language sql as
  $$ select balance from public.fn_fund_balances('2026-10-01') where envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.account(p_name text) returns bigint language sql as
  $$ select v.balance from public.v_account_balance v join public.accounts a on a.id = v.account_id where a.name = p_name $$;
-- Fund or account name → new balance; the rest is set to zero. `before` is the current balance.
create function pg_temp.funds(p_saved jsonb) returns jsonb language sql as
  $$ select jsonb_agg(jsonb_build_object('envelope_id', b.envelope_id, 'before', b.balance - b.assigned, 'saved', coalesce((p_saved->>e.name)::bigint, 0)))
       from public.fn_fund_balances('2026-10-01') b join public.envelopes e on e.id = b.envelope_id $$;
create function pg_temp.accounts(p_balances jsonb) returns jsonb language sql as
  $$ select jsonb_agg(jsonb_build_object('account_id', a.id, 'before', v.balance, 'balance', coalesce((p_balances->>a.name)::bigint, 0)))
       from public.accounts a join public.v_account_balance v on v.account_id = a.id $$;
create function pg_temp.start(p_net bigint, p_funds jsonb, p_accounts jsonb) returns void language sql as
  $$ select public.fn_start_over('2026-10-01', p_net, 5000000, jsonb_build_array(
       jsonb_build_object('envelope_id', pg_temp.env('Bills'), 'pct', 20, 'assigned_amount', 1000000, 'is_override', false),
       jsonb_build_object('envelope_id', pg_temp.env('Sinking'), 'pct', 10, 'assigned_amount', 500000, 'is_override', false)),
       p_funds, p_accounts) $$;

-- Fictional: 1,500,000 left in Bills; Sinking got 200,000 and spent 900,000.
reset role;
delete from public.budget_months where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select public.fn_save_budget('2026-10-01', 2000000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Bills'), 'pct', 75, 'assigned_amount', 1500000, 'is_override', false),
  jsonb_build_object('envelope_id', pg_temp.env('Sinking'), 'pct', 10, 'assigned_amount', 200000, 'is_override', false)));
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', 900000, id, pg_temp.env('Sinking'), '2026-10-10T12:00:00+07', gen_random_uuid()
    from public.accounts where is_default;

select throws_ok($$ select pg_temp.start(1499999, pg_temp.funds('{}'), pg_temp.accounts('{}')) $$,
  'month_changed', 'refuses when the result of the month changed');
select throws_ok($$ select pg_temp.start(1500000, jsonb_set(pg_temp.funds('{}'), '{0,before}', '12345'), pg_temp.accounts('{}')) $$,
  'month_changed', 'refuses when a fund changed');
select throws_ok($$ select pg_temp.start(1500000, '[]', pg_temp.accounts('{}')) $$,
  'month_changed', 'refuses when a fund that is not empty is missing');
select throws_ok($$ select pg_temp.start(1500000, pg_temp.funds('{}') || pg_temp.funds('{}'), pg_temp.accounts('{}')) $$,
  'invalid_input', 'refuses a fund that is there twice');
select throws_ok($$ select pg_temp.start(1500000, pg_temp.funds('{"Emergency": -1}'), pg_temp.accounts('{}')) $$,
  'invalid_input', 'refuses a fund below zero');
select throws_ok($$ select pg_temp.start(1500000, pg_temp.funds('{}'), pg_temp.accounts('{}') - 0) $$,
  'month_changed', 'refuses when an account is missing');
select throws_ok($$ select pg_temp.start(1500000, pg_temp.funds('{}'), pg_temp.accounts('{"Shopee Later": 5}')) $$,
  'invalid_input', 'refuses a debt above zero');
select throws_ok($$ select pg_temp.start(1500000, pg_temp.funds('{}'), pg_temp.accounts('{}')
  || jsonb_build_array(jsonb_build_object('account_id', current_setting('test.other_account'), 'before', 0, 'balance', 5))) $$,
  'month_changed', 'refuses an account of someone else');

select throws_ok($$ select pg_temp.start(null, pg_temp.funds('{}'), pg_temp.accounts('{}')) $$,
  'month_changed', 'refuses without the result of the month');
select throws_ok($$ select pg_temp.start(1500000, pg_temp.funds('{}') #- '{0,before}', pg_temp.accounts('{}')) $$,
  'invalid_input', 'refuses a fund without the balance that was shown');

select set_config('test.funds', pg_temp.funds('{"Emergency": 3000000}')::text, true),
       set_config('test.accounts', pg_temp.accounts('{"MoMo": 8000000, "Shopee Later": -400000}')::text, true);
select lives_ok($$ select pg_temp.start(1500000, current_setting('test.funds')::jsonb, current_setting('test.accounts')::jsonb) $$,
  'starts the month over');
select is(pg_temp.fund('Emergency'), 3000000::bigint, 'a fund holds what was typed');
select is(pg_temp.fund('Sinking'), 500000::bigint, 'a fund below zero has the whole new plan');
select is(pg_temp.account('MoMo'), 8000000::bigint, 'an account holds what was typed');
select is(pg_temp.account('Shopee Later'), -400000::bigint, 'a debt is what was typed');
select is((select income_planned from public.budget_months where month = '2026-10-01'), 5000000::bigint, 'the income is set');
select is((select count(*) from public.transactions where deleted_at is null), 1::bigint, 'the transactions stay');
select throws_ok($$ select pg_temp.start(1000000, current_setting('test.funds')::jsonb, current_setting('test.accounts')::jsonb) $$,
  'month_changed', 'the same request again adds nothing');

select public.fn_save_budget('2026-09-01', 0, '[]');
select throws_ok($$ select pg_temp.start(1000000, pg_temp.funds('{}'), pg_temp.accounts('{}')) $$,
  'previous_month_open', 'refuses while an earlier month is open');
reset role;
delete from public.budget_months where month = '2026-09-01';
set local role authenticated;
insert into public.transactions (type, amount, account_id, occurred_at, client_id, status)
  select 'expense', 1, id, '2026-10-31T23:30:00+07', gen_random_uuid(), 'pending' from public.accounts where is_default;
select throws_ok($$ select pg_temp.start(1000000, pg_temp.funds('{}'), pg_temp.accounts('{}')) $$,
  'pending_transactions', 'refuses while an expense has no envelope');

set local role anon;
select throws_ok($$ select public.fn_start_over('2026-10-01', 0, 0, '[]', '[]', '[]') $$, '42501', null, 'anon cannot call it');

select * from finish();
rollback;
