-- Splitting one bill across envelopes (#38): all parts or none, and a retry saves nothing twice.
begin;

select plan(8);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
insert into public.accounts (id, user_id, name) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'MoMo');
insert into public.envelope_groups (id, user_id, name) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Living Expenses');
insert into public.envelopes (id, user_id, group_id, name) values
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   'a0000000-0000-0000-0000-000000000002', 'Food'),
  ('a0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
   'a0000000-0000-0000-0000-000000000002', 'Home');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

prepare save_bill as
  insert into public.transactions (occurred_at, type, amount, account_id, envelope_id, client_id, split_id)
  values
    ('2026-12-10T12:00:00+07:00', 'expense', 300000, 'a0000000-0000-0000-0000-000000000001',
     'a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001'),
    ('2026-12-10T12:00:00+07:00', 'expense', 150000, 'a0000000-0000-0000-0000-000000000001',
     'a0000000-0000-0000-0000-000000000004', gen_random_uuid(), 'c0000000-0000-0000-0000-000000000001');

select lives_ok('save_bill', 'a bill is saved as one expense per envelope');
select results_eq(
  $$ select e.name, v.spent from public.v_envelope_month v join public.envelopes e on e.id = v.envelope_id
      where v.month = '2026-12-01' order by e.name $$,
  $$ values ('Food', 300000::bigint), ('Home', 150000::bigint) $$,
  'every part counts in its own envelope'
);
select throws_ok('save_bill', '23505', null, 'the same bill sent again is refused as a whole');
select is(
  (select sum(amount) from public.transactions where split_id = 'c0000000-0000-0000-0000-000000000001'),
  450000::numeric, 'the refused retry left no extra part'
);

select throws_like(
  $$ insert into public.transactions (occurred_at, type, amount, account_id, envelope_id, client_id, split_id)
     values
       ('2026-12-10T12:00:00+07:00', 'expense', 1000, 'a0000000-0000-0000-0000-000000000001',
        'a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002'),
       ('2026-12-10T12:00:00+07:00', 'expense', 0, 'a0000000-0000-0000-0000-000000000001',
        'a0000000-0000-0000-0000-000000000004', gen_random_uuid(), 'c0000000-0000-0000-0000-000000000002') $$,
  '%ck_transactions_amount_positive%', 'a bill with a wrong part is refused'
);
select is_empty(
  $$ select 1 from public.transactions where split_id = 'c0000000-0000-0000-0000-000000000002' $$,
  'and none of its parts is saved'
);

-- A retry whose first answer was lost, sent after the month was closed.
reset role;
insert into public.budget_months (user_id, month, closed_at, closed_net, closed_uncovered, closed_unassigned)
  values ('11111111-1111-1111-1111-111111111111', '2026-12-01', now(), 0, 0, 0);
set local role authenticated;
select throws_ok('save_bill', '23505', null, 'in a closed month a retry is still recognised as saved');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is_empty(
  $$ select 1 from public.transactions where split_id = 'c0000000-0000-0000-0000-000000000001' $$,
  'another user does not see the parts'
);

select * from finish();
rollback;
