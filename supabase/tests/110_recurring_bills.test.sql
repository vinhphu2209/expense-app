-- Recurring bills and their payments (#36): isolation, constraints, one payment per month, undo.
begin;

select plan(41);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

-- Clients cannot run functions of the owner, so the helpers belong to the client role.
set local role authenticated;
create function pg_temp.act_as(p_user text) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true) $$;
create function pg_temp.env(p_name text) returns uuid language sql as
  $$ select id from public.envelopes where name = p_name $$;
create function pg_temp.acc(p_name text) returns uuid language sql as
  $$ select id from public.accounts where name = p_name $$;
create function pg_temp.balance(p_name text) returns bigint language sql as
  $$ select balance::bigint from public.v_account_balance where account_id = pg_temp.acc(p_name) $$;
create function pg_temp.pay(p_bill uuid, p_month date, p_at timestamptz, p_amount bigint) returns void language sql as
  $$ insert into public.transactions (type, amount, account_id, to_account_id, envelope_id, occurred_at, source, client_id, bill_id, bill_month)
     select case when b.to_account_id is null then 'expense' else 'transfer' end::public.txn_type, p_amount, b.account_id,
            b.to_account_id, b.envelope_id, p_at, 'manual', gen_random_uuid(), b.id, p_month
       from public.recurring_bills b where b.id = p_bill $$;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.fn_initialize_user();
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.fn_initialize_user();

-- Months 2026-10 and 2026-11 only, so that the test does not depend on today.
reset role;
delete from public.budget_months where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select public.fn_create_month('2026-10-01');

select lives_ok($$ insert into public.recurring_bills (id, name, account_id, envelope_id, expected_amount, due_day, first_month)
  values ('a0000000-0000-0000-0000-000000000001', 'Internet', pg_temp.acc('MoMo'), pg_temp.env('Bills'), 200000, 10, '2026-10-01') $$, 'adds a bill');
select lives_ok($$ insert into public.recurring_bills (id, name, account_id, to_account_id, due_day, first_month, last_month)
  values ('a0000000-0000-0000-0000-000000000002', 'Installment', pg_temp.acc('MoMo'), pg_temp.acc('Shopee Later'), 31, '2026-10-01', '2026-10-01') $$, 'adds a debt due once');

-- Constraints
create function pg_temp.bad(p_columns text) returns text language sql as
  $$ select format('insert into public.recurring_bills (name, account_id, envelope_id, to_account_id, expected_amount, due_day, first_month, last_month) values (%s)', p_columns) $$;
select throws_ok(pg_temp.bad($$'  ', pg_temp.acc('MoMo'), pg_temp.env('Bills'), null, 1, 1, '2026-10-01', null$$), '23514', null, 'rejects an empty name');
select throws_ok(pg_temp.bad($$'x', pg_temp.acc('MoMo'), null, null, 1, 1, '2026-10-01', null$$), '23514', null, 'rejects a bill without envelope or debt');
select throws_ok(pg_temp.bad($$'x', pg_temp.acc('MoMo'), pg_temp.env('Bills'), pg_temp.acc('Shopee Later'), 1, 1, '2026-10-01', null$$), '23514', null, 'rejects both an envelope and a debt');
select throws_ok(pg_temp.bad($$'x', pg_temp.acc('MoMo'), null, pg_temp.acc('MoMo'), 1, 1, '2026-10-01', null$$), '23514', null, 'rejects a debt paid from itself');
select throws_ok(pg_temp.bad($$'x', pg_temp.acc('MoMo'), pg_temp.env('Bills'), null, 0, 1, '2026-10-01', null$$), '23514', null, 'rejects an amount of zero');
select throws_ok(pg_temp.bad($$'x', pg_temp.acc('MoMo'), pg_temp.env('Bills'), null, 1, 32, '2026-10-01', null$$), '23514', null, 'rejects day 32');
select throws_ok(pg_temp.bad($$'x', pg_temp.acc('MoMo'), pg_temp.env('Bills'), null, 1, 1, '2026-10-02', null$$), '23514', null, 'rejects a month that is not the first day');
select throws_ok(pg_temp.bad($$'x', pg_temp.acc('MoMo'), pg_temp.env('Bills'), null, 1, 1, '2026-10-01', '2026-09-01'$$), '23514', null, 'rejects an end before the start');
select throws_ok($$ insert into public.transactions (type, amount, account_id, client_id, bill_month)
  values ('income', 1, pg_temp.acc('MoMo'), gen_random_uuid(), '2026-10-01') $$, '23514', null, 'rejects a bill month without a bill');

select throws_ok($$ insert into public.transactions (type, amount, account_id, envelope_id, client_id, bill_id)
  values ('expense', 1, pg_temp.acc('MoMo'), pg_temp.env('Bills'), gen_random_uuid(), 'a0000000-0000-0000-0000-000000000001') $$, '23514', null, 'rejects a bill without a month');
select throws_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000001', '2026-10-02', '2026-10-09T12:00:00+07', 1) $$, '23514', null, 'rejects a payment month that is not the first day');
select throws_ok($$ insert into public.transactions (type, amount, account_id, client_id, bill_id, bill_month)
  values ('income', 1, pg_temp.acc('MoMo'), gen_random_uuid(), 'a0000000-0000-0000-0000-000000000001', '2026-10-01') $$, '23514', null, 'income cannot pay a bill');

-- Paying
select lives_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000001', '2026-10-01', '2026-10-09T12:00:00+07', 210000) $$, 'pays a bill');
select is((select spent::bigint from public.v_envelope_month where month = '2026-10-01' and envelope_id = pg_temp.env('Bills')), 210000::bigint, 'the payment is spending of its envelope');
select throws_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000001', '2026-10-01', '2026-10-10T12:00:00+07', 210000) $$, '23505', null, 'rejects a second payment for the same month');
select lives_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000001', '2026-11-01', '2026-10-31T12:00:00+07', 200000) $$, 'pays another month');
select lives_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000002', '2026-10-01', '2026-10-31T12:00:00+07', 500000) $$, 'pays a debt');
select is(pg_temp.balance('Shopee Later'), 500000::bigint, 'the debt account went up by the payment');
select is(pg_temp.balance('MoMo'), -910000::bigint, 'the paying account went down by all payments');
select is((select sum(spent)::bigint from public.v_envelope_month where month = '2026-10-01'), 410000::bigint, 'paying a debt is not spending');

-- Undo and pay again
update public.transactions set deleted_at = now() where bill_id = 'a0000000-0000-0000-0000-000000000001' and bill_month = '2026-11-01';
select lives_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000001', '2026-11-01', '2026-10-31T13:00:00+07', 190000) $$, 'a deleted payment can be made again');
select throws_ok($$ update public.transactions set deleted_at = null where bill_month = '2026-11-01' and deleted_at is not null $$, '23505', null, 'the deleted payment cannot come back next to the new one');

-- Editing a payment
create function pg_temp.is_paid(p_bill uuid, p_month date) returns boolean language sql as
  $$ select exists (select 1 from public.transactions where bill_id = p_bill and bill_month = p_month and deleted_at is null) $$;
update public.transactions set amount = 195000, envelope_id = pg_temp.env('Home'), account_id = pg_temp.acc('Cash'), note = 'edited'
 where bill_id = 'a0000000-0000-0000-0000-000000000001' and bill_month = '2026-11-01' and deleted_at is null;
select ok(pg_temp.is_paid('a0000000-0000-0000-0000-000000000001', '2026-11-01'), 'still paid after a new amount, envelope, account and note');
select lives_ok($$ update public.transactions set type = 'income', envelope_id = null where note = 'edited' and deleted_at is null $$, 'a payment can be turned into income');
select ok(not pg_temp.is_paid('a0000000-0000-0000-0000-000000000001', '2026-11-01'), 'then the bill is unpaid again');
select lives_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000001', '2026-11-01', '2026-10-31T13:30:00+07', 190000) $$, 'and can be paid');
select lives_ok($$ update public.transactions set to_account_id = pg_temp.acc('Cash') where bill_id = 'a0000000-0000-0000-0000-000000000002' $$, 'a debt payment can be sent to another account');
select ok(not pg_temp.is_paid('a0000000-0000-0000-0000-000000000002', '2026-10-01'), 'then the debt is unpaid again');

-- A closed month is frozen for bills too
reset role;
update public.budget_months set closed_at = now(), closed_net = 0, closed_uncovered = 0, closed_unassigned = 0
 where user_id = '11111111-1111-1111-1111-111111111111' and month = '2026-10-01';
set local role authenticated;
select throws_ok($$ select pg_temp.pay('a0000000-0000-0000-0000-000000000001', '2026-12-01', '2026-10-31T14:00:00+07', 1000) $$, 'month_already_closed', 'rejects a payment inside a closed month');
select throws_ok($$ update public.transactions set deleted_at = now() where bill_id = 'a0000000-0000-0000-0000-000000000001' and deleted_at is null $$, 'month_already_closed', 'a payment in a closed month cannot be undone');
select ok(pg_temp.is_paid('a0000000-0000-0000-0000-000000000001', '2026-10-01'), 'and stays paid');

select throws_ok($$ delete from public.recurring_bills $$, '42501', null, 'bills cannot be deleted, only stopped');

-- Another user
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ select 1 from public.recurring_bills $$, 'B cannot read A''s bills');
select is_empty($$ update public.recurring_bills set name = 'hacked' returning 1 $$, 'B cannot change A''s bills');
select throws_ok($$ insert into public.recurring_bills (user_id, name, account_id, envelope_id, due_day, first_month)
  values ('11111111-1111-1111-1111-111111111111', 'x', pg_temp.acc('MoMo'), pg_temp.env('Bills'), 1, '2026-10-01') $$, '42501', null, 'B cannot add a bill for A');
select throws_ok($$ insert into public.transactions (type, amount, account_id, envelope_id, client_id, bill_id, bill_month)
  values ('expense', 1000, pg_temp.acc('MoMo'), pg_temp.env('Bills'), gen_random_uuid(), 'a0000000-0000-0000-0000-000000000001', '2027-01-01') $$, '23503', null, 'B cannot pay A''s bill');

reset role;
set local role anon;
select throws_ok($$ select * from public.recurring_bills $$, '42501', null, 'anon cannot read bills');
reset role;

select is((select name from public.recurring_bills where id = 'a0000000-0000-0000-0000-000000000001'), 'Internet', 'A''s bill was not changed by B');
select lives_ok($$ delete from auth.users where id = '11111111-1111-1111-1111-111111111111' $$, 'a user with bills and payments can be deleted');

select * from finish();

rollback;
