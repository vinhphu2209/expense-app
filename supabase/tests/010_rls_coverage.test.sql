-- RLS and privilege coverage (#12). Pins the exact tables, policies, policy expressions, client
-- privileges and check constraints, so a missing, extra or over-permissive one fails CI.
begin;

select plan(29);

select tables_are(
  'public',
  array[
    'accounts', 'api_tokens', 'audit_log', 'budget_lines', 'budget_months', 'envelope_aliases',
    'envelope_groups', 'envelope_movements', 'envelopes', 'quick_templates', 'recurring_bills', 'repayments', 'settings',
    'transactions'
  ],
  'public has exactly the expected tables (a new table must be added here with RLS tests)'
);

select is(
  (select coalesce(array_agg(c.relname::text order by c.relname), '{}')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  '{}'::text[],
  'every public table has row level security enabled'
);

-- Exact policy sets: a missing select policy, an extra delete policy, etc. all fail here.
select policies_are('public', 'accounts', array[
  'accounts: select own rows', 'accounts: insert own rows', 'accounts: update own rows', 'accounts: delete own rows']);
select policies_are('public', 'envelope_groups', array[
  'envelope_groups: select own rows', 'envelope_groups: insert own rows',
  'envelope_groups: update own rows', 'envelope_groups: delete own rows']);
select policies_are('public', 'envelopes', array[
  'envelopes: select own rows', 'envelopes: insert own rows', 'envelopes: update own rows', 'envelopes: delete own rows']);
select policies_are('public', 'envelope_aliases', array[
  'envelope_aliases: select own rows', 'envelope_aliases: insert own rows',
  'envelope_aliases: update own rows', 'envelope_aliases: delete own rows']);
select policies_are('public', 'budget_months', array[
  'budget_months: select own rows', 'budget_months: insert own rows', 'budget_months: update own rows']);
select policies_are('public', 'budget_lines', array[
  'budget_lines: select own rows', 'budget_lines: insert own rows',
  'budget_lines: update own rows', 'budget_lines: delete own rows']);
select policies_are('public', 'transactions', array[
  'transactions: select own rows', 'transactions: insert own rows', 'transactions: update own rows']);
select policies_are('public', 'envelope_movements', array[
  'envelope_movements: select own rows', 'envelope_movements: insert own rows']);
select policies_are('public', 'settings', array[
  'settings: select own rows', 'settings: insert own rows', 'settings: update own rows']);
select policies_are('public', 'recurring_bills', array[
  'recurring_bills: select own rows', 'recurring_bills: insert own rows', 'recurring_bills: update own rows']);
select policies_are('public', 'repayments', array[
  'repayments: select own rows', 'repayments: insert own rows', 'repayments: update own rows']);
select policies_are('public', 'api_tokens', array[
  'api_tokens: select own rows', 'api_tokens: insert own rows', 'api_tokens: update own rows']);
select policies_are('public', 'quick_templates', array[
  'quick_templates: select own rows', 'quick_templates: insert own rows',
  'quick_templates: update own rows', 'quick_templates: delete own rows']);
select policies_are('public', 'audit_log', array['audit_log: select own rows']);

-- Every policy applies only to authenticated users and only to their own rows.
select is(
  (select coalesce(array_agg(tablename || ' / ' || policyname order by tablename, policyname), '{}')
     from pg_policies
    where schemaname = 'public'
      and (roles <> '{authenticated}'::name[]
           or coalesce(qual, '(( SELECT auth.uid() AS uid) = user_id)') <> '(( SELECT auth.uid() AS uid) = user_id)'
           or coalesce(with_check, '(( SELECT auth.uid() AS uid) = user_id)') <> '(( SELECT auth.uid() AS uid) = user_id)')),
  array['api_tokens / api_tokens: update own rows', 'envelope_movements / envelope_movements: insert own rows']::text[],
  'every policy is "to authenticated" with exactly (select auth.uid()) = user_id (movements also limit the reason, tokens can only be revoked)'
);
select is(
  (select with_check from pg_policies where policyname = 'api_tokens: update own rows'),
  '((( SELECT auth.uid() AS uid) = user_id) AND (revoked_at IS NOT NULL))',
  'a token can only be revoked, by its owner'
);
select is(
  (select with_check from pg_policies where policyname = 'envelope_movements: insert own rows'),
  $x$((( SELECT auth.uid() AS uid) = user_id) AND (reason = 'manual'::movement_reason))$x$,
  'clients insert only their own manual movements'
);

select is(
  (select coalesce(array_agg(distinct table_name::text), '{}')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'),
  '{}'::text[],
  'anon has no table privileges in public'
);

select is(
  (select coalesce(array_agg(c.relname::text order by c.relname), '{}')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'S'
      and (has_sequence_privilege('anon', c.oid, 'usage') or has_sequence_privilege('anon', c.oid, 'select')
           or has_sequence_privilege('authenticated', c.oid, 'update'))),
  '{}'::text[],
  'anon cannot use, and clients cannot setval, any sequence in public'
);

-- Default privileges, tested on fresh objects (existing objects revoke explicitly, so only new
-- ones prove the defaults): a new function and a new table must not be reachable by clients.
create function public.zz_default_privileges_probe() returns integer language sql as 'select 1';
create table public.zz_default_privileges_probe (id integer);
select ok(
  not has_function_privilege('anon', 'public.zz_default_privileges_probe()', 'execute')
    and not has_function_privilege('authenticated', 'public.zz_default_privileges_probe()', 'execute'),
  'a newly created function is executable by no client until a migration grants it'
);
select ok(
  not has_table_privilege('anon', 'public.zz_default_privileges_probe', 'select')
    and not has_table_privilege('authenticated', 'public.zz_default_privileges_probe', 'truncate'),
  'a newly created table gives anon nothing and clients no truncate'
);
drop table public.zz_default_privileges_probe;
drop function public.zz_default_privileges_probe();

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))),
  array[
    'fn_assert_month_open', 'fn_close_month', 'fn_close_month_with_parts', 'fn_cover_envelope', 'fn_create_month', 'fn_fund_available',
    'fn_fund_balances', 'fn_ingest_expense', 'fn_ingest_options', 'fn_initialize_user', 'fn_month_net', 'fn_open_debt', 'fn_pay_installments', 'fn_reopen_month', 'fn_repayments',
    'fn_save_budget', 'fn_start_over', 'fn_start_repayment', 'fn_stop_repayment', 'fn_take_back_installments', 'fn_undo_cover'
  ]::text[],
  'clients can execute exactly the functions granted to them'
);
select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (has_function_privilege('anon', p.oid, 'execute')
           or (p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')))),
  array['fn_close_month', 'fn_close_month_with_parts', 'fn_ingest_expense', 'fn_ingest_options', 'fn_reopen_month']::text[],
  'only the close functions and the ingest, which needs a token, run with more rights than the caller'
);
select is(
  (select coalesce(array_agg(c.relname::text order by c.relname), '{}')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and not coalesce(c.reloptions @> array['security_invoker=true'], false)),
  '{}'::text[],
  'every view applies the RLS of the querying user'
);

-- TRUNCATE is not subject to RLS, so clients must never hold it.
select is(
  (select coalesce(array_agg(distinct table_name::text || ':' || privilege_type), '{}')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')),
  '{}'::text[],
  'authenticated cannot truncate, reference or add triggers to public tables'
);

-- History tables: no client delete privilege at all; audit_log read-only; movements insert-only.
select is(
  (select coalesce(array_agg(table_name::text || ':' || privilege_type order by table_name, privilege_type), '{}')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and (privilege_type = 'DELETE'
           or (table_name = 'audit_log' and privilege_type <> 'SELECT')
           or (table_name = 'envelope_movements' and privilege_type = 'UPDATE'))),
  array[
    'accounts:DELETE', 'budget_lines:DELETE', 'envelope_aliases:DELETE',
    'envelope_groups:DELETE', 'envelopes:DELETE', 'quick_templates:DELETE'
  ]::text[],
  'clients may delete only configuration rows; history tables are protected by privileges'
);

-- Pin every check constraint so a dropped or renamed one fails CI (each is tested in 02x).
select is(
  (select array_agg(c.conrelid::regclass::text || '.' || c.conname order by c.conrelid::regclass::text, c.conname)
     from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public' and c.contype = 'c'),
  array[
    'accounts.ck_accounts_name_length', 'accounts.ck_accounts_opening_balance_safe',
    'api_tokens.ck_api_tokens_label_length', 'api_tokens.ck_api_tokens_token_hash_format',
    'budget_lines.ck_budget_lines_assigned_amount_safe', 'budget_lines.ck_budget_lines_note_length',
    'budget_lines.ck_budget_lines_pct_range',
    'budget_months.ck_budget_months_bhxh_salary_safe', 'budget_months.ck_budget_months_carried_in_safe',
    'budget_months.ck_budget_months_closed_result', 'budget_months.ck_budget_months_income_gross_safe',
    'budget_months.ck_budget_months_income_planned_safe', 'budget_months.ck_budget_months_month_first_day',
    'envelope_aliases.ck_envelope_aliases_alias_length',
    'envelope_groups.ck_envelope_groups_name_length',
    'envelope_movements.ck_envelope_movements_amount_positive',
    'envelope_movements.ck_envelope_movements_distinct_envelopes',
    'envelope_movements.ck_envelope_movements_has_envelope',
    'envelope_movements.ck_envelope_movements_month_first_day',
    'envelope_movements.ck_envelope_movements_note_length',
    'envelopes.ck_envelopes_description_length', 'envelopes.ck_envelopes_name_length',
    'envelopes.ck_envelopes_pour_only_for_funds', 'envelopes.ck_envelopes_pour_pct_range',
    'envelopes.ck_envelopes_target_only_for_funds',
    'quick_templates.ck_quick_templates_amount_positive', 'quick_templates.ck_quick_templates_label_length',
    'recurring_bills.ck_recurring_bills_distinct_accounts', 'recurring_bills.ck_recurring_bills_due_day_range',
    'recurring_bills.ck_recurring_bills_expected_amount_positive',
    'recurring_bills.ck_recurring_bills_expense_or_transfer', 'recurring_bills.ck_recurring_bills_months',
    'recurring_bills.ck_recurring_bills_name_length',
    'repayments.ck_repayments_amounts', 'repayments.ck_repayments_distinct_envelopes',
    'repayments.ck_repayments_first_month_first_day', 'repayments.ck_repayments_loan',
    'settings.ck_settings_emergency_target_months_range', 'settings.ck_settings_overspend_alert_pct_range',
    'transactions.ck_transactions_amount_positive', 'transactions.ck_transactions_bill_month', 'transactions.ck_transactions_bill_not_income',
    'transactions.ck_transactions_client_id_required',
    'transactions.ck_transactions_envelope_only_on_expense', 'transactions.ck_transactions_expense_has_envelope',
    'transactions.ck_transactions_merchant_length', 'transactions.ck_transactions_note_length',
    'transactions.ck_transactions_pending_only_expense', 'transactions.ck_transactions_transfer_distinct_accounts',
    'transactions.ck_transactions_transfer_has_to_account'
  ]::text[],
  'the set of check constraints is exactly the tested one'
);

select * from finish();

rollback;
