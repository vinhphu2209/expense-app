-- Closing a month with overspending that is covered in several ways (#113).
begin;

select plan(57);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
set local role authenticated;
create function pg_temp.act_as(p_user uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', jsonb_build_object('sub', p_user, 'role', 'authenticated')::text, true) $$;
create function pg_temp.env(p_name text) returns uuid language sql as
  $$ select id from public.envelopes where name = p_name $$;
create function pg_temp.fund(p_name text, p_month date) returns bigint language sql as
  $$ select balance from public.fn_fund_balances(p_month) where envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.moved(p_name text, p_month date) returns bigint language sql as
  $$ select coalesce(sum(moved), 0)::bigint from public.v_envelope_month where month = p_month and envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.cut(p_name text, p_amount bigint) returns jsonb language sql as
  $$ select jsonb_build_object('envelope_id', pg_temp.env(p_name), 'amount', p_amount) $$;
create function pg_temp.loan(p_fund text, p_payer text, p_amount bigint, p_monthly bigint) returns jsonb language sql as
  $$ select jsonb_build_object('fund_id', pg_temp.env(p_fund), 'payer_id', pg_temp.env(p_payer), 'amount', p_amount, 'monthly', p_monthly) $$;
-- p_moves: fund name → change; every other fund is sent unchanged, as the app does.
create function pg_temp.close(p_month date, p_net bigint, p_moves jsonb, p_carried bigint, p_cuts jsonb, p_loans jsonb) returns void language sql as
  $$ select public.fn_close_month_with_parts(p_month, p_net,
       (select jsonb_agg(jsonb_build_object('envelope_id', b.envelope_id, 'before', b.balance, 'change', coalesce((p_moves->>e.name)::bigint, 0)))
          from public.fn_fund_balances(p_month) b join public.envelopes e on e.id = b.envelope_id),
       p_carried, 'keep_pouring', 'combined', null, p_cuts, p_loans) $$;
-- What the app says is left: every fund, and the result of the regular envelopes in the open month.
create function pg_temp.promised(p_month date) returns bigint language sql as
  $$ select (sum(balance) + public.fn_month_net(p_month))::bigint from public.fn_fund_balances(p_month) $$;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.fn_initialize_user();
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.fn_initialize_user();
reset role;
delete from public.budget_months where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;

-- October: Shopping −1,000,000, Emergency 600,000, Study 200,000. Shopping gets 5% of 10,000,000 in November.
select public.fn_save_budget('2026-10-01', 10000000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Shopping & Beauty'), 'pct', 5, 'assigned_amount', 0, 'is_override', true),
  jsonb_build_object('envelope_id', pg_temp.env('Bills'), 'pct', 10, 'assigned_amount', 0, 'is_override', true),
  jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'pct', 0, 'assigned_amount', 600000, 'is_override', true),
  jsonb_build_object('envelope_id', pg_temp.env('Study'), 'pct', 0, 'assigned_amount', 200000, 'is_override', true)));
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', 1000000, a.id, pg_temp.env('Shopping & Beauty'), '2026-10-10T12:00:00+07', gen_random_uuid()
    from public.accounts a where a.is_default;
select is(public.fn_month_net('2026-10-01'), -1000000::bigint, 'October overspends 1,000,000');

-- Rejected
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -500000}', 100000, jsonb_build_array(pg_temp.cut('Bills', 300000)), '[]') $$, 'invalid_input', 'rejects parts that cover too little');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -500000}', 300000, jsonb_build_array(pg_temp.cut('Bills', 300000)), '[]') $$, 'invalid_input', 'rejects parts that cover too much');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -700000}', 300000, '[]', '[]') $$, 'invalid_input', 'a fund never gives more than it has');
select throws_ok($$ select pg_temp.close('2026-10-01', -900000, '{}', 900000, '[]', '[]') $$, 'month_changed', 'rejects a net that changed since the preview');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{}', 900000, jsonb_build_array(pg_temp.cut('Study', 100000)), '[]') $$, 'invalid_input', 'cuts only regular envelopes');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{}', 800000, jsonb_build_array(pg_temp.cut('Bills', 100000), pg_temp.cut('Bills', 100000)), '[]') $$, 'invalid_input', 'rejects the same envelope twice');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{}', 1100000, jsonb_build_array(pg_temp.cut('Bills', -100000)), '[]') $$, 'invalid_input', 'rejects a negative cut');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{}', 499999, jsonb_build_array(pg_temp.cut('Shopping & Beauty', 500001)), '[]') $$, 'month_changed', 'never cuts more than the budget of next month');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -500000}', 500000, '[]', jsonb_build_array(pg_temp.loan('Emergency', 'Bills', 500001, 1000))) $$, 'invalid_input', 'a fund lends only what it gives');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -500000}', 500000, '[]', jsonb_build_array(pg_temp.loan('Emergency', 'Bills', 300000, 1000), pg_temp.loan('Emergency', 'Shopping & Beauty', 300000, 1000))) $$, 'invalid_input', 'also over several loans');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -500000}', 500000, '[]', jsonb_build_array(pg_temp.loan('Emergency', 'Emergency', 500000, 1000))) $$, 'invalid_input', 'a fund cannot pay itself back');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -500000}', 500000, '[]', jsonb_build_array(pg_temp.loan('Emergency', 'Bills', 500000, 500001))) $$, 'invalid_input', 'rejects an installment above the loan');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -200000}', 800000, '[]', jsonb_build_array(pg_temp.loan('Emergency', 'Study', 200000, 1000))) $$, 'invalid_input', 'only a regular envelope pays a loan back');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{}', 1000000, null, '[]') $$, 'invalid_input', 'rejects missing parts');
select is((select count(*) from public.budget_months where closed_at is not null), 0::bigint, 'nothing was closed');
select is((select count(*) from public.repayments), 0::bigint, 'and nothing was borrowed');

-- Everything at once: 100,000 for good and 400,000 on loan from Emergency, 200,000 and 50,000 less budget, 250,000 carried
select lives_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -500000}', 250000,
  jsonb_build_array(pg_temp.cut('Shopping & Beauty', 200000), pg_temp.cut('Bills', 50000)),
  jsonb_build_array(pg_temp.loan('Emergency', 'Shopping & Beauty', 400000, 150000))) $$, 'combines every way');
select is(pg_temp.fund('Emergency', '2026-10-01'), 100000::bigint, 'the fund paid its part');
select is((select carried_in from public.budget_months where month = '2026-11-01'), 250000::bigint, 'only the carried part is carried');
select is(pg_temp.moved('Shopping & Beauty', '2026-11-01'), -350000::bigint, 'the payer loses the cut and the first installment');
select is(pg_temp.moved('Bills', '2026-11-01'), -50000::bigint, 'the other budget is cut too');
select is(pg_temp.fund('Emergency', '2026-11-01'), 250000::bigint, 'the fund gets the first installment');
select is(public.fn_month_net('2026-11-01'), 850000::bigint, 'November: 1,500,000 of budget − 250,000 cut − 150,000 installment − 250,000 carried');
-- 800,000 planned − 1,000,000 spent in October + 1,500,000 planned in November
select is(pg_temp.promised('2026-11-01'), 1300000::bigint, 'the app shows exactly the money that is left');
select is((select close_overspend::text from public.settings), 'combined', 'remembers that it was a combination');
select results_eq($$ select paid, total, closed_month from public.fn_repayments('2026-11-01') $$, $$ values (150000::bigint, 400000::bigint, '2026-10-01'::date) $$, 'the loan runs');
select is(public.fn_open_debt('2026-11-01', pg_temp.env('Emergency'), null, 70000), 70000::bigint, 'a loan does not block covering the fund when it is below zero');
select throws_ok($$ insert into public.envelope_movements (month, from_envelope_id, amount, reason) values ('2026-11-01', pg_temp.env('Bills'), 1, 'budget_cut') $$, '42501', null, 'clients cannot write budget cuts');

select throws_ok($$ insert into public.repayments (payer_envelope_id, fund_id, total, monthly, first_month, closed_month) values (pg_temp.env('Bills'), pg_temp.env('Emergency'), 1, 1, '2026-11-01', '2026-10-01') $$, '42501', null, 'clients cannot write loans');

-- Saving the budget again keeps the cut, and later months pay the rest of the loan
select public.fn_create_month('2026-12-01');
select public.fn_create_month('2027-01-01');
select is(pg_temp.moved('Shopping & Beauty', '2026-12-01'), -150000::bigint, 'only the installment in December');
select is(pg_temp.moved('Shopping & Beauty', '2027-01-01'), -100000::bigint, 'the last installment is what is left');
select is(pg_temp.fund('Emergency', '2027-01-01'), 500000::bigint, 'the fund has back what it lent, without what it gave');

-- Reopening undoes everything exactly, in every month
select lives_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'reopens the month');
select is(pg_temp.fund('Emergency', '2027-01-01'), 600000::bigint, 'the fund is as before the close');
select is((select sum(abs(moved)) from public.v_envelope_month), 0::numeric, 'no envelope keeps a movement');
select is((select sum(carried_in) from public.budget_months), 0::numeric, 'nothing is carried');
select is((select count(*) from public.fn_repayments('2026-10-01') where stopped_at is null), 0::bigint, 'the loan is stopped');

-- Closing again after a reopen counts only the new parts; the next month is already planned
select lives_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -400000, "Study": -200000}', 0,
  jsonb_build_array(pg_temp.cut('Shopping & Beauty', 400000)), jsonb_build_array(pg_temp.loan('Emergency', 'Bills', 400000, 100000))) $$, 'closes again in another way');
select is(pg_temp.moved('Shopping & Beauty', '2026-11-01'), -400000::bigint, 'only the new cut counts');
select is(pg_temp.moved('Bills', '2027-01-01'), -100000::bigint, 'months planned ahead pay their installments');
-- The user stops the loan, then reopens
select public.fn_stop_repayment((select id from public.repayments where stopped_at is null), '2026-11-01');
select public.fn_reopen_month('2026-10-01');
select is((select sum(abs(moved)) from public.v_envelope_month), 0::numeric, 'a stopped loan is taken back as well');

-- An archived envelope takes no part
update public.envelopes set archived_at = now() where name in ('Bills', 'Study');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{}', 900000, jsonb_build_array(pg_temp.cut('Bills', 100000)), '[]') $$, 'invalid_input', 'an archived envelope is not cut');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -100000}', 900000, '[]', jsonb_build_array(pg_temp.loan('Emergency', 'Bills', 100000, 1000))) $$, 'invalid_input', 'nor does it pay a loan back');
select throws_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Study": -100000}', 900000, '[]', jsonb_build_array(pg_temp.loan('Study', 'Shopping & Beauty', 100000, 1000))) $$, 'invalid_input', 'an archived fund does not lend');
update public.envelopes set archived_at = null where name in ('Bills', 'Study');

-- Two closes in a row, each with a cut and a loan, reopened newest first
select lives_ok($$ select pg_temp.close('2026-10-01', -1000000, '{"Emergency": -300000}', 600000,
  jsonb_build_array(pg_temp.cut('Bills', 100000)), jsonb_build_array(pg_temp.loan('Emergency', 'Shopping & Beauty', 300000, 100000))) $$, 'closes October');
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', public.fn_month_net('2026-11-01') + 500000, a.id, pg_temp.env('Bills'), '2026-11-30T23:30:00+07', gen_random_uuid()
    from public.accounts a where a.is_default;
create temporary table before_november on commit drop as
  select month, envelope_id, moved from public.v_envelope_month;
select lives_ok($$ select pg_temp.close('2026-11-01', -500000, '{"Emergency": -200000}', 100000,
  jsonb_build_array(pg_temp.cut('Bills', 200000)), jsonb_build_array(pg_temp.loan('Emergency', 'Bills', 200000, 200000))) $$, 'closes November');
select is(pg_temp.moved('Bills', '2026-12-01'), -400000::bigint, 'its cut and installment');
select throws_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'next_month_closed', 'October stays closed while a loan of it runs');
select public.fn_reopen_month('2026-11-01');
select is_empty($$ select month, envelope_id, moved from public.v_envelope_month except select month, envelope_id, moved from before_november $$, 'reopening November restores every month');
select is((select count(*) from public.fn_repayments('2026-10-01') where stopped_at is null), 1::bigint, 'the loan of October still runs');
select public.fn_reopen_month('2026-10-01');
select is((select sum(abs(moved)) from public.v_envelope_month), 0::numeric, 'reopening October leaves nothing');
select is((select sum(carried_in) from public.budget_months), 0::numeric, 'and carries nothing');

-- Not for a surplus, and not for another user
insert into public.envelope_movements (month, to_envelope_id, amount, reason) values ('2026-10-01', pg_temp.env('Bills'), 1000001, 'manual');
select throws_ok($$ select pg_temp.close('2026-10-01', 1, '{"Emergency": 1}', 0, '[]', '[]') $$, 'invalid_input', 'only for overspending');
create temporary table a_ids on commit drop as select pg_temp.env('Bills') as bills;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', 100000, a.id, pg_temp.env('Bills'), (select month from public.budget_months) + interval '12 hours', gen_random_uuid()
    from public.accounts a where a.is_default;
select throws_ok($$ select pg_temp.close((select month from public.budget_months), -100000, '{}', 0,
  (select jsonb_build_array(jsonb_build_object('envelope_id', bills, 'amount', 100000)) from a_ids), '[]') $$, 'invalid_input', 'B cannot cut the budget of A');
select is((select count(*) from public.fn_repayments('2026-10-01')), 0::bigint, 'B sees no loan of A');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select public.fn_close_month_with_parts('2026-10-01', -1, '[]', 1, 'keep_pouring', 'combined', null, '[]', '[]') $$, 'unauthenticated', 'needs a user');

select * from finish();
rollback;
