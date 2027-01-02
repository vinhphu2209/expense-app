-- Closing a month with a surplus while funds are below zero (#147).
begin;

select plan(15);

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111', 'a@example.test');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select public.fn_initialize_user();
create function pg_temp.env(p_name text) returns uuid language sql as
  $$ select id from public.envelopes where name = p_name $$;
create function pg_temp.fund(p_name text) returns bigint language sql as
  $$ select balance from public.fn_fund_balances('2026-10-01') where envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.remembered() returns text language sql as
  $$ select close_surplus || ' ' || close_shortfall from public.settings $$;
-- p_moves: fund name → change; every other fund is sent unchanged, as the app does.
create function pg_temp.changes(p_moves jsonb) returns jsonb language sql as
  $$ select jsonb_agg(jsonb_build_object('envelope_id', b.envelope_id, 'before', b.balance, 'change', coalesce((p_moves->>e.name)::bigint, 0)))
       from public.fn_fund_balances('2026-10-01') b join public.envelopes e on e.id = b.envelope_id $$;

-- Fictional: a surplus of 1,000,000 with Health at -300,000 and Study at -100,000.
reset role;
delete from public.budget_months where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select public.fn_save_budget('2026-10-01', 10000000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Bills'), 'pct', 10, 'assigned_amount', 1000000, 'is_override', false)));
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', x.amount, a.id, pg_temp.env(x.name), '2026-10-10T12:00:00+07', gen_random_uuid()
    from public.accounts a, (values ('Health', 300000), ('Study', 100000)) as x(name, amount) where a.is_default;

select is((select column_default from information_schema.columns
            where table_schema = 'public' and table_name = 'settings' and column_name = 'close_shortfall'),
  '''by_percentage''::shortfall_option', 'pouring by percentage is the default');
select throws_ok($$ select public.fn_close_month('2026-10-01', 1000000, pg_temp.changes('{"Health": 300000, "Study": 100000, "Emergency": 600001}'),
  0, 0, 0, 'keep_pouring', null, null, 'refill_first') $$, 'invalid_input', 'refilling creates no money');
select throws_ok($$ select public.fn_close_month('2026-10-01', 1000000, pg_temp.changes('{"Health": 300000, "Study": 800000, "Emergency": -100000}'),
  0, 0, 0, 'keep_pouring', null, null, 'refill_first') $$, 'invalid_input', 'a surplus never takes from another fund');

select lives_ok($$ select public.fn_close_month('2026-10-01', 1000000, pg_temp.changes('{"Health": 370000, "Study": 160000, "Emergency": 470000}'),
  0, 0, 0, 'redistribute', null, null, 'refill_first') $$, 'refills funds below zero and pours the rest');
select is(pg_temp.fund('Health'), 70000::bigint, 'the first fund is above zero');
select is(pg_temp.fund('Study'), 60000::bigint, 'the second fund is above zero');
select is(pg_temp.remembered(), 'redistribute refill_first', 'remembers both choices');
select public.fn_reopen_month('2026-10-01');
select is(pg_temp.fund('Health'), -300000::bigint, 'reopening brings the shortfall back');

-- The app before this migration does not send the choice.
select lives_ok($$ select public.fn_close_month(p_month => '2026-10-01', p_expected_net => 1000000,
  p_changes => pg_temp.changes('{"Emergency": 1000000}'), p_unassigned => 0, p_uncovered => 0, p_carried_out => 0,
  p_surplus => 'keep_pouring', p_overspend => null, p_overspend_fund_id => null) $$, 'closes without the choice');
select is(pg_temp.remembered(), 'keep_pouring refill_first', 'the remembered choice stays');
select public.fn_reopen_month('2026-10-01');

-- Nor does a close with overspending: 200,000 after another 1,200,000 from Bills.
insert into public.transactions (id, type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'a0000000-0000-0000-0000-000000000001', 'expense', 1200000, id, pg_temp.env('Bills'), '2026-10-11T12:00:00+07', gen_random_uuid()
    from public.accounts where is_default;
select lives_ok($$ select public.fn_close_month_with_parts('2026-10-01', -200000, pg_temp.changes('{}'), 200000,
  'keep_pouring', 'next_month', null, '[]', '[]') $$, 'closes a month with overspending');
select is(pg_temp.remembered(), 'keep_pouring refill_first', 'overspending does not change the remembered choice');
select public.fn_reopen_month('2026-10-01');
update public.transactions set deleted_at = now() where id = 'a0000000-0000-0000-0000-000000000001';

select lives_ok($$ select public.fn_close_month('2026-10-01', 1000000, pg_temp.changes('{"Emergency": 1000000}'),
  0, 0, 0, 'keep_pouring', null, null, 'by_percentage') $$, 'closes by percentage');
select is(pg_temp.remembered(), 'keep_pouring by_percentage', 'the choice can be changed back');
select is((select count(*) from pg_proc where proname = 'fn_close_month'), 1::bigint, 'there is one fn_close_month');

select * from finish();
rollback;
