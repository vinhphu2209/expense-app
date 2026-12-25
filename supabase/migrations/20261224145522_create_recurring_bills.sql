-- Migration: create_recurring_bills
-- Issue: #36 (P2-05a)
-- Backward compatible: yes (new table)
-- Rollback: forward-only; to undo, create a new migration dropping the table.

begin;

-- What is due every month. Paid as an expense (envelope_id) or, for a debt, as a transfer to the
-- liability account (to_account_id), which is not spending (ADR-0003). Installments are a bill
-- with a last month; a one-off debt has the same first and last month.
create table public.recurring_bills (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name             text not null,
  -- Usual account the payment comes from; can be changed for each payment.
  account_id       uuid not null,
  envelope_id      uuid,
  to_account_id    uuid,
  expected_amount  bigint,
  -- A day that a month does not have means its last day.
  due_day          smallint not null,
  first_month      date not null,
  last_month       date,
  archived_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint uq_recurring_bills_user_id_id unique (user_id, id),
  constraint fk_recurring_bills_account
    foreign key (user_id, account_id) references public.accounts (user_id, id),
  constraint fk_recurring_bills_envelope
    foreign key (user_id, envelope_id) references public.envelopes (user_id, id),
  constraint fk_recurring_bills_to_account
    foreign key (user_id, to_account_id) references public.accounts (user_id, id),
  constraint ck_recurring_bills_name_length check (length(btrim(name)) between 1 and 60),
  constraint ck_recurring_bills_expense_or_transfer check ((envelope_id is null) <> (to_account_id is null)),
  constraint ck_recurring_bills_distinct_accounts check (to_account_id is null or to_account_id <> account_id),
  constraint ck_recurring_bills_expected_amount_positive
    check (expected_amount is null or expected_amount between 1 and 9007199254740991),
  constraint ck_recurring_bills_due_day_range check (due_day between 1 and 31),
  constraint ck_recurring_bills_months
    check (extract(day from first_month) = 1
           and (last_month is null or (extract(day from last_month) = 1 and last_month >= first_month)))
);

create index idx_recurring_bills_user_id on public.recurring_bills (user_id) where archived_at is null;

create trigger trg_recurring_bills_updated_at
  before update on public.recurring_bills
  for each row execute function public.fn_set_updated_at();

alter table public.recurring_bills enable row level security;
revoke all on table public.recurring_bills from anon;
-- Bills are stopped with archived_at, so that their payments stay linked.
revoke delete, truncate, references, trigger on table public.recurring_bills from authenticated;

create policy "recurring_bills: select own rows" on public.recurring_bills
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "recurring_bills: insert own rows" on public.recurring_bills
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "recurring_bills: update own rows" on public.recurring_bills
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

commit;
