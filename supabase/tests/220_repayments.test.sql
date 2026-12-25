-- Paying a shortfall back in monthly installments (#94).
begin;

select plan(58);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

set local role authenticated;
create function pg_temp.act_as(p_user uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true) $$;
create function pg_temp.env(p_name text) returns uuid language sql as
  $$ select id from public.envelopes where name = p_name $$;
create function pg_temp.fund(p_name text, p_month date) returns bigint language sql as
  $$ select balance from public.fn_fund_balances(p_month) where envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.moved(p_name text, p_month date) returns bigint language sql as
  $$ select coalesce(sum(moved), 0)::bigint from public.v_envelope_month where month = p_month and envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.plan_id(p_n integer) returns uuid language sql as
  $$ select format('a0000000-0000-4000-8000-%s', lpad(p_n::text, 12, '0'))::uuid $$;
create function pg_temp.start(p_n integer, p_payer text, p_fund text, p_covered text, p_total bigint, p_monthly bigint) returns void language sql as
  $$ select public.fn_start_repayment(pg_temp.plan_id(p_n), '2026-10-01', pg_temp.env(p_payer), pg_temp.env(p_fund), pg_temp.env(p_covered), p_total, p_monthly) $$;
create function pg_temp.paid(p_n integer) returns bigint language sql as
  $$ select paid from public.fn_repayments('2026-10-01') where id = pg_temp.plan_id(p_n) $$;
-- Closes a month whose net is left as it is.
create function pg_temp.close(p_month date) returns void language sql as
  $$ select public.fn_close_month(p_month, public.fn_month_net(p_month),
       (select jsonb_agg(jsonb_build_object('envelope_id', envelope_id, 'before', balance, 'change', 0)) from public.fn_fund_balances(p_month)),
       greatest(public.fn_month_net(p_month), 0), greatest(-public.fn_month_net(p_month), 0), 0, 'keep_pouring', 'leave', null) $$;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.fn_initialize_user();
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.fn_initialize_user();
reset role;
delete from public.budget_months where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;

-- Shopping −300,000, covered by Emergency; Sinking −250,000
select public.fn_save_budget('2026-10-01', 5000000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'pct', 0, 'assigned_amount', 1000000, 'is_override', true)));
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', x.amount, a.id, pg_temp.env(x.name), '2026-10-10T12:00:00+07', gen_random_uuid()
    from public.accounts a, (values ('Shopping & Beauty', 300000), ('Sinking', 250000)) x(name, amount) where a.is_default;
select public.fn_cover_envelope('2026-10-01', pg_temp.env('Shopping & Beauty'), 300000,
  jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 300000)));

-- Rejected
select throws_ok($$ select pg_temp.start(1, 'Shopping & Beauty', 'Emergency', 'Shopping & Beauty', 300001, 1000) $$, 'month_changed', 'rejects more than was borrowed');
select throws_ok($$ select pg_temp.start(1, 'Bills', 'Sinking', null, 250001, 1000) $$, 'month_changed', 'rejects more than the fund is short');
select throws_ok($$ select pg_temp.start(1, 'Bills', 'Emergency', null, 1000, 1000) $$, 'month_changed', 'rejects a fund that is not below zero');
select throws_ok($$ select pg_temp.start(1, 'Bills', 'Sinking', null, 1000, 1001) $$, '23514', null, 'rejects an installment above the total');
select throws_ok($$ select pg_temp.start(1, 'Bills', 'Sinking', null, 1000, 0) $$, '23514', null, 'rejects a zero installment');
select throws_ok($$ select pg_temp.start(1, 'Sinking', 'Sinking', null, 1000, 100) $$, 'invalid_input', 'rejects a fund that pays itself');
select throws_ok($$ select pg_temp.start(1, 'Bills', 'Shopping & Beauty', null, 1000, 100) $$, 'invalid_input', 'pays back only funds');

-- A loan of 300,000 at 120,000 a month
select lives_ok($$ select pg_temp.start(1, 'Shopping & Beauty', 'Emergency', 'Shopping & Beauty', 300000, 120000) $$, 'starts a plan for a cover');
select lives_ok($$ select pg_temp.start(1, 'Shopping & Beauty', 'Emergency', 'Shopping & Beauty', 300000, 120000) $$, 'a repeated request is accepted');
select is((select count(*) from public.repayments), 1::bigint, 'but does not start a second plan');
select throws_ok($$ select pg_temp.start(2, 'Bills', 'Emergency', 'Shopping & Beauty', 1000, 1000) $$, 'month_changed', 'one plan per cover');
select lives_ok($$ select pg_temp.start(3, 'Bills', 'Sinking', null, 250000, 100000) $$, 'starts a plan for a fund below zero');
select throws_ok($$ select pg_temp.start(4, 'Bills', 'Sinking', null, 1000, 1000) $$, 'month_changed', 'one running plan per fund below zero');
select results_eq($$ select pg_temp.paid(1), pg_temp.paid(3) $$, $$ values (0::bigint, 0::bigint) $$, 'nothing is paid in the month itself');
select is((select count(*) from public.envelope_movements where repayment_id is not null), 0::bigint, 'no installment yet');

select throws_ok($$ select public.fn_cover_envelope('2026-10-01', pg_temp.env('Sinking'), 250000,
  jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 1))) $$, 'month_changed', 'a fund with a running plan is not covered as well');

-- Closing creates November with its installments
select lives_ok($$ select pg_temp.close('2026-10-01') $$, 'closes October');
select results_eq($$ select pg_temp.paid(1), pg_temp.paid(3) $$, $$ values (120000::bigint, 100000::bigint) $$, 'November pays the first installments');
select is(pg_temp.moved('Shopping & Beauty', '2026-11-01'), -120000::bigint, 'the payer has that much less to spend');
select is(pg_temp.fund('Emergency', '2026-11-01'), 820000::bigint, 'and the fund gets it back');
select is(pg_temp.fund('Sinking', '2026-11-01'), -150000::bigint, 'the fund below zero moves towards zero');
select is(public.fn_month_net('2026-11-01'), -220000::bigint, 'installments count in the net of the regular envelopes');
select lives_ok($$ select public.fn_create_month('2026-11-01') $$, 'creating a month twice does nothing');
select lives_ok($$ select public.fn_pay_installments('2026-11-01') $$, 'paying a month twice does nothing');
select is(pg_temp.paid(1), 120000::bigint, 'and pays only once');

-- The same pair covered again in November has its own plan; an archived payer pays nothing
select public.fn_cover_envelope('2026-11-01', pg_temp.env('Shopping & Beauty'), 120000,
  jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 50000)));
select lives_ok($$ select public.fn_start_repayment(pg_temp.plan_id(6), '2026-11-01', pg_temp.env('Entertainment'), pg_temp.env('Emergency'),
  pg_temp.env('Shopping & Beauty'), 50000, 25000) $$, 'a cover of another month gets its own plan');
update public.envelopes set archived_at = now() where name = 'Entertainment';

-- A skipped month delays the plan; the last installment is only what is left
select public.fn_create_month('2027-01-01');
select public.fn_create_month('2027-02-01');
select results_eq($$ select amount from public.envelope_movements where repayment_id = pg_temp.plan_id(1) order by month $$,
  $$ values (120000::bigint), (120000::bigint), (60000::bigint) $$, 'the last installment is the rest');
select is(pg_temp.fund('Sinking', '2027-02-01'), 0::bigint, 'the fund ends exactly at zero');
select public.fn_create_month('2027-03-01');
select is(pg_temp.moved('Bills', '2027-03-01'), 0::bigint, 'a finished plan pays nothing more');

select is(pg_temp.paid(6), 0::bigint, 'an archived envelope does not pay');
select results_eq($$ select paid, paid_later from public.fn_repayments('2027-01-01') where id = pg_temp.plan_id(1) $$,
  $$ values (300000::bigint, 60000::bigint) $$, 'tells what was paid after a month');

-- Stopping keeps what was paid and takes back later months
select lives_ok($$ select public.fn_stop_repayment(pg_temp.plan_id(1), '2027-01-01') $$, 'stops a plan');
select is(pg_temp.paid(1), 240000::bigint, 'months up to then stay, February is taken back');
select throws_ok($$ select public.fn_stop_repayment(pg_temp.plan_id(1), '2027-01-01') $$, 'not_found', 'a stopped plan cannot be stopped again');
select public.fn_create_month('2027-04-01');
select is(pg_temp.paid(1), 240000::bigint, 'a stopped plan pays nothing more');

-- Undoing the cover ends its plan, also in months planned ahead
select lives_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'reopens October');
select throws_ok($$ select pg_temp.start(4, 'Bills', 'Sinking', null, 1000, 1000) $$, 'month_changed', 'a fund that later months paid back is not paid twice');
select throws_ok($$ select public.fn_cover_envelope('2026-10-01', pg_temp.env('Sinking'), 250000,
  jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 1))) $$, 'month_changed', 'and not covered either');
select throws_ok($$ select pg_temp.start(5, 'Shopping & Beauty', 'Emergency', 'Shopping & Beauty', 60001, 60001) $$, 'month_changed', 'what a stopped plan paid is no longer owed');
select lives_ok($$ select pg_temp.start(5, 'Shopping & Beauty', 'Emergency', 'Shopping & Beauty', 60000, 60000) $$, 'the rest can be paid; planned months pay at once');
select is(pg_temp.paid(5), 60000::bigint, 'the first planned month pays');
select throws_ok($$ select pg_temp.start(7, 'Shopping & Beauty', 'Emergency', 'Shopping & Beauty', 1, 1) $$, 'month_changed', 'a cover that was paid back in full gets no other plan');
select lives_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Shopping & Beauty'), 300000) $$, 'the cover is undone, installments do not count');
select results_eq($$ select pg_temp.paid(1), pg_temp.paid(5) $$, $$ values (0::bigint, 0::bigint) $$, 'all installments are taken back, those of the stopped plan too');
select is(pg_temp.moved('Shopping & Beauty', '2027-01-01'), 0::bigint, 'the payer has its budget back');
select isnt((select stopped_at from public.repayments where id = pg_temp.plan_id(5)), null, 'and the plan is stopped');
select is((select count(*) from public.transactions), 2::bigint, 'no money transactions were created');

-- A stopped plan leaves the rest open for a cover
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', 100000, a.id, pg_temp.env('Sinking'), '2026-10-11T12:00:00+07', gen_random_uuid() from public.accounts a where a.is_default;
select throws_ok($$ select public.fn_cover_envelope('2026-10-01', pg_temp.env('Sinking'), 350000,
  jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 100001))) $$, 'month_changed', 'a cover is limited to what is still open');
select lives_ok($$ select public.fn_cover_envelope('2026-10-01', pg_temp.env('Sinking'), 350000,
  jsonb_build_array(jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 100000))) $$, 'and can take exactly that');

select throws_ok($$ delete from public.repayments $$, '42501', null, 'plans cannot be deleted, only stopped');
select throws_ok($$ update public.repayments set total = 1 $$, '42501', null, 'the amounts of a plan cannot be changed');

-- Another user
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ select 1 from public.repayments $$, 'B cannot read A''s plans');
select is_empty($$ select 1 from public.fn_repayments('2026-10-01') $$, 'also not through the function');
select is_empty($$ update public.repayments set stopped_at = now() returning 1 $$, 'B cannot stop A''s plans directly');
select throws_ok($$ select public.fn_stop_repayment(pg_temp.plan_id(3), '2026-10-01') $$, 'not_found', 'B cannot stop A''s plan');
select throws_ok($$ insert into public.repayments (user_id, payer_envelope_id, fund_id, total, monthly, first_month)
  values ('11111111-1111-1111-1111-111111111111', pg_temp.env('Bills'), pg_temp.env('Sinking'), 1, 1, '2026-11-01') $$, '42501', null, 'B cannot add a plan for A');

reset role;
set local role anon;
select throws_ok($$ select * from public.repayments $$, '42501', null, 'anon cannot read plans');
reset role;
select lives_ok($$ delete from auth.users where id = '11111111-1111-1111-1111-111111111111' $$, 'a user with plans can be deleted');

select * from finish();

rollback;
