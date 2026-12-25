-- Covering an envelope below zero from others, and undoing it (#93).
begin;

select plan(48);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

set local role authenticated;
create function pg_temp.act_as(p_user uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true) $$;
create function pg_temp.env(p_name text) returns uuid language sql as
  $$ select id from public.envelopes where name = p_name $$;
create function pg_temp.fund(p_name text) returns bigint language sql as
  $$ select balance from public.fn_fund_balances('2026-10-01') where envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.left_of(p_name text) returns bigint language sql as
  $$ select assigned - spent + moved from public.v_envelope_month where month = '2026-10-01' and envelope_id = pg_temp.env(p_name) $$;
create function pg_temp.spend(p_name text, p_amount bigint) returns void language sql as
  $$ insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
     select 'expense', p_amount, a.id, pg_temp.env(p_name), '2026-10-10T12:00:00+07', gen_random_uuid() from public.accounts a where a.is_default $$;
-- p_sources: envelope name → amount
create function pg_temp.cover(p_name text, p_short bigint, p_sources jsonb) returns void language sql as
  $$ select public.fn_cover_envelope('2026-10-01', pg_temp.env(p_name), p_short,
       (select jsonb_agg(jsonb_build_object('envelope_id', pg_temp.env(s.key), 'amount', s.value::bigint)) from jsonb_each_text(p_sources) s)) $$;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.fn_initialize_user();
select set_config('test.b_fund', pg_temp.env('Emergency')::text, true);
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.fn_initialize_user();
select set_config('test.a_fund', pg_temp.env('Emergency')::text, true), set_config('test.a_sinking', pg_temp.env('Sinking')::text, true),
  set_config('test.a_shopping', pg_temp.env('Shopping & Beauty')::text, true);
reset role;
delete from public.budget_months where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;

-- Shopping −300,000; Sinking −400,000; Bills +150,000; Emergency +1,000,000; Family +100,000
select public.fn_save_budget('2026-10-01', 5000000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Bills'), 'pct', 0, 'assigned_amount', 150000, 'is_override', true),
  jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'pct', 0, 'assigned_amount', 1000000, 'is_override', true),
  jsonb_build_object('envelope_id', pg_temp.env('Family'), 'pct', 0, 'assigned_amount', 100000, 'is_override', true)));
select pg_temp.spend('Shopping & Beauty', 300000);
select pg_temp.spend('Sinking', 400000);
select is(public.fn_month_net('2026-10-01'), -150000::bigint, 'net before covering');

-- Rejected
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 200000, '{"Emergency": 1000}') $$, 'month_changed', 'rejects a shortfall that changed');
select throws_ok($$ select pg_temp.cover('Bills', 150000, '{"Emergency": 1000}') $$, 'month_changed', 'rejects an envelope that is not below zero');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Emergency": 300001}') $$, 'invalid_input', 'rejects more than the shortfall');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Emergency": 200000, "Family": 100001}') $$, 'invalid_input', 'rejects a total above the shortfall');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Family": 100001}') $$, 'month_changed', 'a source never gives more than it has');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Sinking": 1}') $$, 'month_changed', 'a source below zero gives nothing');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Emergency": 0}') $$, 'invalid_input', 'rejects a zero amount');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Shopping & Beauty": 1}') $$, 'invalid_input', 'rejects covering from itself');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{}') $$, 'invalid_input', 'rejects no sources');
select throws_ok($$ select public.fn_cover_envelope('2026-10-01', pg_temp.env('Shopping & Beauty'), 300000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 1), jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 1))) $$,
  'invalid_input', 'rejects the same source twice');
select throws_ok($$ select public.fn_cover_envelope('2026-10-01', pg_temp.env('Shopping & Beauty'), 300000, jsonb_build_array(
  jsonb_build_object('envelope_id', current_setting('test.b_fund'), 'amount', 1))) $$, 'month_changed', 'another user''s fund gives nothing');

-- Covered from two places, then a fund from a fund
select lives_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Bills": 150000, "Emergency": 150000}') $$, 'covers from a regular envelope and a fund');
select is(pg_temp.left_of('Shopping & Beauty'), 0::bigint, 'the envelope is back at zero');
select is(pg_temp.fund('Emergency'), 850000::bigint, 'the fund gave its part');
select is(public.fn_month_net('2026-10-01'), 0::bigint, 'only the part from a fund changes the net');
select throws_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Emergency": 150000}') $$, 'month_changed', 'a repeated request does not cover twice');
select lives_ok($$ select pg_temp.cover('Sinking', 400000, '{"Emergency": 250000}') $$, 'covers a part of a fund below zero');
select is(pg_temp.fund('Sinking'), -150000::bigint, 'the rest stays below zero');

-- Undo
select lives_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Sinking'), 250000) $$, 'undoes a move');
select results_eq($$ select pg_temp.fund('Emergency'), pg_temp.fund('Sinking') $$, $$ values (850000::bigint, -400000::bigint) $$, 'both balances are back');
select throws_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Sinking'), 250000) $$, 'month_changed', 'a repeated undo does nothing');
select is((select count(*) from public.transactions), 2::bigint, 'no money transactions were created');

select throws_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Shopping & Beauty'), 100000) $$, 'month_changed', 'rejects an undo of another amount');
select throws_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Shopping & Beauty'), pg_temp.env('Emergency'), 150000) $$, 'month_changed', 'rejects an undo in the other direction');

-- Two covers of the same pair are undone together
select pg_temp.cover('Sinking', 400000, '{"Emergency": 100000}');
select pg_temp.cover('Sinking', 300000, '{"Emergency": 50000}');
select lives_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Sinking'), 150000) $$, 'undoes two covers of a pair at once');
select is(pg_temp.fund('Sinking'), -400000::bigint, 'and the fund is back below zero');

-- An archived envelope gives nothing, but can still be covered
update public.envelopes set archived_at = now() where name in ('Family', 'Sinking');
select throws_ok($$ select pg_temp.cover('Sinking', 400000, '{"Family": 1000}') $$, 'month_changed', 'an archived fund gives nothing');
select lives_ok($$ select pg_temp.cover('Sinking', 400000, '{"Emergency": 1000}') $$, 'an archived fund can be covered');
select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Sinking'), 1000);
update public.envelopes set archived_at = null where name in ('Family', 'Sinking');

-- A fund covered from a regular envelope lowers the net by the same amount
select public.fn_undo_cover('2026-10-01', pg_temp.env('Bills'), pg_temp.env('Shopping & Beauty'), 150000);
select is(public.fn_month_net('2026-10-01'), 0::bigint, 'an undo between regular envelopes keeps the net');
select lives_ok($$ select pg_temp.cover('Sinking', 400000, '{"Bills": 150000}') $$, 'covers a fund from a regular envelope');
select is(public.fn_month_net('2026-10-01'), -150000::bigint, 'and the net falls by that amount');
select public.fn_undo_cover('2026-10-01', pg_temp.env('Bills'), pg_temp.env('Sinking'), 150000);

-- Another user
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.fn_undo_cover('2026-10-01', m.from_envelope_id, m.to_envelope_id, m.amount) from (values
  (current_setting('test.a_fund')::uuid, current_setting('test.a_shopping')::uuid, 150000::bigint)) m(from_envelope_id, to_envelope_id, amount) $$, 'month_changed', 'B cannot undo A''s cover');
select throws_ok($$ select public.fn_cover_envelope('2026-10-01', current_setting('test.a_sinking')::uuid, 400000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 1))) $$, 'month_changed', 'B cannot cover A''s fund');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

-- Later months: a fund gives only what they have not spent, and an older open month comes first
select public.fn_create_month('2026-11-01');
update public.budget_lines set assigned_amount = 0, is_override = true
 where budget_month_id = (select id from public.budget_months where month = '2026-11-01');
insert into public.transactions (type, amount, account_id, envelope_id, occurred_at, client_id)
  select 'expense', 800000, a.id, pg_temp.env('Emergency'), '2026-11-05T12:00:00+07', gen_random_uuid() from public.accounts a where a.is_default;
select is((select available from public.fn_fund_available('2026-10-01') where envelope_id = pg_temp.env('Emergency')), 50000::bigint, 'a fund gives only what later months leave');
select is((select available from public.fn_fund_available('2026-11-01') where envelope_id = pg_temp.env('Emergency')), 50000::bigint, 'the same in the last month');
select is((select available from public.fn_fund_available('2026-10-01') where envelope_id = pg_temp.env('Family')), 100000::bigint, 'a later month without changes keeps the balance');
select throws_ok($$ select pg_temp.cover('Sinking', 400000, '{"Emergency": 50001}') $$, 'month_changed', 'rejects money that a later month has spent');
select throws_ok($$ select public.fn_cover_envelope('2026-11-01', pg_temp.env('Sinking'), 400000, jsonb_build_array(
  jsonb_build_object('envelope_id', pg_temp.env('Emergency'), 'amount', 1))) $$, 'previous_month_open', 'rejects a month while an older one is open');

-- Covers survive a real close and reopen
select is(public.fn_month_net('2026-10-01'), 0::bigint, 'net before the close');
select public.fn_close_month('2026-10-01', 0,
  (select jsonb_agg(jsonb_build_object('envelope_id', envelope_id, 'before', balance, 'change', 0)) from public.fn_fund_balances('2026-10-01')),
  0, 0, 0, 'keep_pouring', null, null);
select throws_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Shopping & Beauty'), 150000) $$, 'month_already_closed', 'a cover cannot be undone after the close');
select lives_ok($$ select public.fn_reopen_month('2026-10-01') $$, 'reopens');
select is(pg_temp.left_of('Shopping & Beauty'), -150000::bigint, 'the cover is still there');
select lives_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Emergency'), pg_temp.env('Shopping & Beauty'), 150000) $$, 'and can be undone again');

-- An overspend carried in is not part of any envelope
reset role;
update public.budget_months set carried_in = 100000 where user_id = '11111111-1111-1111-1111-111111111111' and month = '2026-10-01';
set local role authenticated;
select lives_ok($$ select pg_temp.cover('Shopping & Beauty', 300000, '{"Bills": 150000}') $$, 'covers with an overspend carried in');
select is(public.fn_month_net('2026-10-01'), -250000::bigint, 'the carried overspend stays in the net');

-- A closed month is frozen
reset role;
update public.budget_months set closed_at = now(), closed_net = 0, closed_uncovered = 0, closed_unassigned = 0
 where user_id = '11111111-1111-1111-1111-111111111111' and month = '2026-10-01';
set local role authenticated;
select throws_ok($$ select pg_temp.cover('Sinking', 400000, '{"Emergency": 1000}') $$, 'month_already_closed', 'rejects covering in a closed month');
select throws_ok($$ select public.fn_undo_cover('2026-10-01', pg_temp.env('Bills'), pg_temp.env('Shopping & Beauty'), 150000) $$, 'month_already_closed', 'rejects an undo in a closed month');

select * from finish();

rollback;
