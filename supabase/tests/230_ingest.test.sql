-- Tokens and the ingest functions (#42, ADR-0023).
begin;

select plan(37);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');
insert into public.accounts (id, user_id, name, is_default) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'MoMo', true),
  ('a0000000-0000-0000-0000-000000000011', '11111111-1111-1111-1111-111111111111', 'Cash', false),
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'B bank', true);
insert into public.envelope_groups (id, user_id, name) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Living Expenses'),
  ('b0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'Living Expenses');
insert into public.envelopes (id, user_id, group_id, name, sort_order, archived_at) values
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   'a0000000-0000-0000-0000-000000000002', 'Food & Groceries', 1, null),
  ('a0000000-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111',
   'a0000000-0000-0000-0000-000000000002', 'Old', 2, now()),
  ('b0000000-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222',
   'b0000000-0000-0000-0000-000000000002', 'B secret', 1, null);
insert into public.envelope_aliases (user_id, envelope_id, alias) values
  ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000003', 'Food');

-- Tokens: "token-a" and "token-b" stand in for random ones.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select lives_ok(
  $$ insert into public.api_tokens (label, token_hash) values ('iPhone', encode(sha256('token-a'), 'hex')) $$,
  'a user can create a token'
);
select throws_ok($$ select token_hash from public.api_tokens $$, '42501', null, 'clients cannot read a hash');
select throws_ok(
  $$ update public.api_tokens set token_hash = repeat('a', 64) $$, '42501', null, 'clients cannot change a hash'
);
select throws_ok($$ delete from public.api_tokens $$, '42501', null, 'tokens are revoked, not deleted');
select throws_like(
  $$ insert into public.api_tokens (label, token_hash) values ('iPhone', 'token-a') $$,
  '%ck_api_tokens_token_hash_format%', 'a plain token is refused'
);
select throws_like(
  $$ insert into public.api_tokens (label, token_hash) values (' ', repeat('b', 64)) $$,
  '%ck_api_tokens_label_length%', 'a token needs a label'
);
select throws_ok(
  $$ select * from public.fn_ingest_options('token-a') $$, '42501', null, 'signed-in users do not need the ingest'
);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
insert into public.api_tokens (label, token_hash) values ('B phone', encode(sha256('token-b'), 'hex'));
update public.api_tokens set revoked_at = now() where label = 'iPhone';
select throws_ok(
  $$ insert into public.api_tokens (user_id, label, token_hash)
       values ('11111111-1111-1111-1111-111111111111', 'x', repeat('c', 64)) $$,
  '42501', null, 'B cannot create a token for A'
);
select results_eq($$ select label from public.api_tokens $$, $$ values ('B phone') $$, 'B sees only own tokens');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select id from public.api_tokens $$, '42501', null, 'anon cannot read tokens');
select throws_ok($$ select public.fn_token_user('token-a') $$, '42501', null, 'anon cannot resolve a token');
select throws_ok($$ select public.fn_ingest_options('wrong') $$, 'P0001', 'unauthenticated', 'a wrong token is refused');
select throws_ok($$ select public.fn_ingest_options(null) $$, 'P0001', 'unauthenticated', 'a missing token is refused');
select is(
  public.fn_ingest_options('token-a'),
  '{"envelopes": ["Food & Groceries"], "accounts": ["MoMo", "Cash"]}'::jsonb,
  'the options are the names of the owner, without archived ones'
);

prepare lunch as select * from public.fn_ingest_expense(
  'token-a', 'c0000000-0000-0000-0000-000000000001', 45000, '2026-12-10T12:00:00+07:00', ' food ', null, 'lunch');
select results_eq('lunch', $$ values (45000::bigint, 'Food & Groceries', 'MoMo') $$,
  'an alias finds the envelope, and the default account is used');
select results_eq('lunch', $$ values (45000::bigint, 'Food & Groceries', 'MoMo') $$, 'a retry gives the same answer');
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000001', 50000, null, 'Food', null, null) $$,
  'P0001', 'already_saved', 'the same id with another amount changes nothing'
);
select results_eq(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000002', 20000, null, 'B secret', 'cash', null) $$,
  $$ values (20000::bigint, null::text, 'Cash') $$, 'an unknown envelope, also one of B, gives a pending expense'
);
select results_eq(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000003', 10000, null, 'Old', null, 'x') $$,
  $$ values (10000::bigint, null::text, 'MoMo') $$, 'an archived envelope is not used'
);
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000004', 10000, null, 'Food', 'B bank', null) $$,
  'P0001', 'not_found', 'an unknown account, also one of B, is refused'
);
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000004', 0, null, 'Food', null, null) $$,
  'P0001', 'invalid_input', 'an amount is positive'
);
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', null, 10000, null, 'Food', null, null) $$,
  'P0001', 'invalid_input', 'the idempotency key is required'
);

reset role;
select results_eq(
  $$ select amount, status::text, source::text, note from public.transactions
      where user_id = '11111111-1111-1111-1111-111111111111' order by amount $$,
  $$ values (10000::bigint, 'pending', 'shortcut', 'x'), (20000, 'pending', 'shortcut', 'B secret'),
            (45000, 'confirmed', 'shortcut', 'lunch') $$,
  'one row per id; the unknown name is kept as the note'
);
select is_empty(
  $$ select 1 from public.transactions where user_id = '22222222-2222-2222-2222-222222222222' $$,
  'nothing was written for B'
);
select isnt(
  (select last_used_at from public.api_tokens
    where label = 'iPhone' and user_id = '11111111-1111-1111-1111-111111111111'), null, 'the last use is remembered'
);

select is(
  (select revoked_at from public.api_tokens
    where label = 'iPhone' and user_id = '11111111-1111-1111-1111-111111111111'),
  null, 'B could not revoke the token of A'
);
select results_eq(
  $$ select spent::bigint from public.v_envelope_month
      where user_id = '11111111-1111-1111-1111-111111111111' and spent <> 0 $$,
  $$ values (45000::bigint) $$, 'pending expenses are in no budget'
);

-- What the user changes in the app survives a retry of the Shortcut.
update public.transactions set envelope_id = 'a0000000-0000-0000-0000-000000000003', status = 'confirmed',
    account_id = 'a0000000-0000-0000-0000-000000000001'
 where client_id = 'c0000000-0000-0000-0000-000000000002';
update public.transactions set deleted_at = now() where client_id = 'c0000000-0000-0000-0000-000000000003';
set local role anon;
select results_eq(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000002', 20000, null, 'B secret', 'cash', null) $$,
  $$ values (20000::bigint, 'Food & Groceries', 'MoMo') $$, 'a retry returns what the user chose'
);
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000003', 10000, null, 'Old', null, 'x') $$,
  'P0001', 'already_saved', 'a retry does not bring back a deleted expense'
);

-- Without a default account the money must not silently leave another one.
reset role;
update public.accounts set archived_at = now() where id = 'a0000000-0000-0000-0000-000000000001';
set local role anon;
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000006', 10000, null, 'Food', null, null) $$,
  'P0001', 'not_found', 'an archived default account is not replaced by another one'
);
reset role;
update public.accounts set archived_at = null where id = 'a0000000-0000-0000-0000-000000000001';

-- Months are in Vietnam time, also right before and after midnight. Months long past: the expenses
-- above without a date are in the current one.
set local role anon;
select lives_ok(
  $$ select public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000007', 11000, '2026-01-31T16:30:00Z', 'Food', null, null),
            public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000008', 22000, '2026-01-31T17:30:00Z', 'Food', null, null) $$,
  'expenses around the end of a month are saved'
);
reset role;
select results_eq(
  $$ select month, spent::bigint from public.v_envelope_month
      where user_id = '11111111-1111-1111-1111-111111111111' and month < '2026-03-01' order by month $$,
  $$ values ('2026-01-01'::date, 11000::bigint), ('2026-02-01'::date, 22000::bigint) $$,
  '23:30 is in the old month and 00:30 in the new one'
);

-- A closed month is frozen for the ingest too.
insert into public.budget_months (user_id, month, closed_at, closed_net, closed_uncovered, closed_unassigned)
  values ('11111111-1111-1111-1111-111111111111', '2026-11-01', now(), 0, 0, 0);
set local role anon;
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000005', 10000,
       '2026-11-10T12:00:00+07:00', 'Food', null, null) $$,
  'P0001', 'month_already_closed', 'no expense goes into a closed month'
);
select throws_ok(
  $$ select * from public.fn_ingest_expense('token-a', 'c0000000-0000-0000-0000-000000000005', 10000,
       '2026-10-10T12:00:00+07:00', 'Food', null, null) $$,
  'P0001', 'month_already_closed', 'nor into a month before it'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
update public.api_tokens set revoked_at = now();
select throws_ok(
  $$ update public.api_tokens set revoked_at = null $$, '42501', null, 'a revoked token stays revoked'
);
reset role;
set local role anon;
select throws_ok('lunch', 'P0001', 'unauthenticated', 'a revoked token is refused');
select lives_ok($$ select public.fn_ingest_options('token-b') $$, 'revoking a token leaves those of B alone');

select * from finish();
rollback;
