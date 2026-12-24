-- Views and fund balances (#26, #31) against a hand-calculated month.
begin;

select plan(13);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

insert into public.accounts (id, name, type, opening_balance, is_default) values
  ('a0000000-0000-0000-0000-000000000001', 'MoMo', 'asset', 5000000, true),
  ('a0000000-0000-0000-0000-000000000002', 'Later', 'liability', 0, false);
insert into public.envelope_groups (id, name) values ('a0000000-0000-0000-0000-000000000010', 'G');
insert into public.envelopes (id, group_id, name, rollover) values
  ('a0000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000010', 'Food', false),
  ('a0000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000010', 'Study', true);
insert into public.budget_months (id, month, income_planned) values
  ('a0000000-0000-0000-0000-000000000020', '2026-10-01', 10000000),
  ('a0000000-0000-0000-0000-000000000021', '2026-11-01', 10000000);
insert into public.budget_lines (budget_month_id, envelope_id, pct, assigned_amount) values
  ('a0000000-0000-0000-0000-000000000020', 'a0000000-0000-0000-0000-000000000012', 10, 1000000),
  ('a0000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000011', 20, 2000000),
  ('a0000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000012', 10, 1000000);
insert into public.transactions (type, amount, account_id, to_account_id, envelope_id, occurred_at, status, deleted_at, client_id) values
  -- 23:30 on 31 October and 00:00 on 1 November in Vietnam fall in different months.
  ('expense', 10000, 'a0000000-0000-0000-0000-000000000001', null, 'a0000000-0000-0000-0000-000000000011', '2026-10-31T23:30:00+07', 'confirmed', null, gen_random_uuid()),
  ('expense', 20000, 'a0000000-0000-0000-0000-000000000001', null, 'a0000000-0000-0000-0000-000000000011', '2026-11-01T00:00:00+07', 'confirmed', null, gen_random_uuid()),
  ('expense', 300000, 'a0000000-0000-0000-0000-000000000002', null, 'a0000000-0000-0000-0000-000000000011', '2026-11-10T12:00:00+07', 'confirmed', null, gen_random_uuid()),
  ('expense', 1500000, 'a0000000-0000-0000-0000-000000000001', null, 'a0000000-0000-0000-0000-000000000012', '2026-11-10T12:00:00+07', 'confirmed', null, gen_random_uuid()),
  ('expense', 777, 'a0000000-0000-0000-0000-000000000001', null, 'a0000000-0000-0000-0000-000000000011', '2026-11-10T12:00:00+07', 'confirmed', now(), gen_random_uuid()),
  ('expense', 5000, 'a0000000-0000-0000-0000-000000000001', null, null, '2026-11-10T12:00:00+07', 'pending', null, gen_random_uuid()),
  ('income', 900000, 'a0000000-0000-0000-0000-000000000001', null, null, '2026-11-05T12:00:00+07', 'confirmed', null, gen_random_uuid()),
  ('transfer', 100000, 'a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', null, '2026-11-20T12:00:00+07', 'confirmed', null, gen_random_uuid());
insert into public.envelope_movements (month, to_envelope_id, amount, reason) values
  ('2026-10-01', 'a0000000-0000-0000-0000-000000000012', 50000, 'manual');

select is((select spent from public.v_envelope_month where envelope_id = 'a0000000-0000-0000-0000-000000000011' and month = '2026-10-01'), 10000::bigint, '23:30 on the last day stays in the old month');
select is((select spent from public.v_envelope_month where envelope_id = 'a0000000-0000-0000-0000-000000000011' and month = '2026-11-01'), 320000::bigint, 'spending counts BNPL purchases but not deleted, pending or transfer rows');
select is((select assigned from public.v_envelope_month where envelope_id = 'a0000000-0000-0000-0000-000000000011' and month = '2026-11-01'), 2000000::bigint, 'assigned comes from the budget line');
select is((select spent from public.v_month_summary where month = '2026-11-01'), 1820000::bigint, 'month summary adds up spending');
select is((select assigned from public.v_month_summary where month = '2026-11-01'), 3000000::bigint, 'month summary adds up the plan');
select is((select balance from public.v_account_balance where account_id = 'a0000000-0000-0000-0000-000000000001'), 4265000::bigint, 'MoMo balance: opening + income - expenses - transfer out');
select is((select balance from public.v_account_balance where account_id = 'a0000000-0000-0000-0000-000000000002'), -200000::bigint, 'BNPL debt shrinks by the repayment');
select results_eq(
  $$ select opening, assigned, spent, moved, balance from public.fn_fund_balances('2026-11-01') $$,
  $$ values (1050000::bigint, 1000000::bigint, 1500000::bigint, 0::bigint, 550000::bigint) $$,
  'fund balance carries over plan, movements and spending');
select is((select balance from public.fn_fund_balances('2026-10-01')), 1050000::bigint, 'an earlier month ignores later events');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is_empty($$ select 1 from public.v_envelope_month $$, 'B cannot read A''s envelope months');
select is_empty($$ select 1 from public.v_month_summary $$, 'B cannot read A''s summary');
select is_empty($$ select 1 from public.v_account_balance $$, 'B cannot read A''s balances');
select is_empty($$ select 1 from public.fn_fund_balances('2026-11-01') $$, 'B cannot read A''s fund balances');

select * from finish();
rollback;
