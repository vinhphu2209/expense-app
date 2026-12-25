-- Quick templates (#38): constraints and access.
begin;

select plan(14);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
insert into public.accounts (id, user_id, name) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'MoMo'),
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'MoMo');
insert into public.envelope_groups (id, user_id, name) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Living Expenses'),
  ('b0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'Living Expenses');
insert into public.envelopes (id, user_id, group_id, name) values
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   'a0000000-0000-0000-0000-000000000002', 'Food'),
  ('b0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222',
   'b0000000-0000-0000-0000-000000000002', 'Food');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);

select lives_ok(
  $$ insert into public.quick_templates (id, label, amount, envelope_id, account_id) values
     ('a0000000-0000-0000-0000-000000000009', 'Coffee', 25000,
      'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001'),
     (gen_random_uuid(), 'Parking', null,
      'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001') $$,
  'a template may leave the amount open'
);
select throws_like(
  $$ insert into public.quick_templates (label, envelope_id, account_id) values
     ('  ', 'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001') $$,
  '%ck_quick_templates_label_length%', 'a template needs a label'
);
select throws_like(
  $$ insert into public.quick_templates (label, envelope_id, account_id) values
     ('1234567890123456789012345678901', 'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001') $$,
  '%ck_quick_templates_label_length%', 'a label has at most 30 characters'
);
select throws_like(
  $$ insert into public.quick_templates (label, amount, envelope_id, account_id) values
     ('Free', 0, 'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001') $$,
  '%ck_quick_templates_amount_positive%', 'an amount is positive'
);

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is_empty($$ select 1 from public.quick_templates $$, 'B cannot read A''s templates');
select throws_ok(
  $$ insert into public.quick_templates (label, envelope_id, account_id) values
     ('Steal', 'a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001') $$,
  '23503', null, 'B cannot use A''s envelope'
);
select throws_ok(
  $$ insert into public.quick_templates (label, envelope_id, account_id) values
     ('Steal', 'b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001') $$,
  '23503', null, 'B cannot use A''s account'
);
select throws_ok(
  $$ insert into public.quick_templates (user_id, label, envelope_id, account_id) values
     ('11111111-1111-1111-1111-111111111111', 'Steal',
      'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'B cannot write a template for A'
);
delete from public.quick_templates;
update public.quick_templates set label = 'Changed';

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select results_eq(
  $$ select label from public.quick_templates order by label $$,
  $$ values ('Coffee'), ('Parking') $$, 'A''s templates were not changed or deleted by B'
);
update public.quick_templates set amount = 30000 where id = 'a0000000-0000-0000-0000-000000000009';
select is(
  (select amount from public.quick_templates where id = 'a0000000-0000-0000-0000-000000000009'),
  30000::bigint, 'A can change a template'
);
delete from public.quick_templates where id = 'a0000000-0000-0000-0000-000000000009';
select is((select count(*) from public.quick_templates), 1::bigint, 'A can delete a template');

reset role;
set local role anon;
select throws_ok($$ select * from public.quick_templates $$, '42501', null, 'anon cannot read templates');

reset role;
delete from public.envelopes where id = 'a0000000-0000-0000-0000-000000000003';
select is_empty(
  $$ select 1 from public.quick_templates where user_id = '11111111-1111-1111-1111-111111111111' $$,
  'deleting an unused envelope removes its templates'
);
insert into public.quick_templates (user_id, label, envelope_id, account_id) values
  ('22222222-2222-2222-2222-222222222222', 'Coffee',
   'b0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001');
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
select is_empty(
  $$ select 1 from public.quick_templates where user_id = '22222222-2222-2222-2222-222222222222' $$,
  'deleting a user removes the templates'
);

select * from finish();
rollback;
