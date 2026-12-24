-- Migration: add_bill_to_transactions
-- Issue: #36 (P2-05a)
-- Backward compatible: yes (new nullable columns)
-- Rollback: forward-only; to undo, create a new migration dropping the trigger, function, index, constraints and
-- columns.

begin;

-- A bill is paid for a month when a transaction that is not deleted carries that bill and month.
-- Deleting the transaction makes the bill unpaid again.
alter table public.transactions
  add column bill_id uuid,
  add column bill_month date,
  add constraint fk_transactions_bill
    foreign key (user_id, bill_id) references public.recurring_bills (user_id, id),
  add constraint ck_transactions_bill_month
    check ((bill_id is null) = (bill_month is null)
           and (bill_month is null or extract(day from bill_month) = 1)),
  add constraint ck_transactions_bill_not_income check (bill_id is null or type <> 'income');

-- A bill can be paid only once per month.
create unique index uq_transactions_user_id_bill_id_bill_month
  on public.transactions (user_id, bill_id, bill_month)
  where bill_id is not null and deleted_at is null;

-- An edit that turns the payment into something else (another type, or money sent to another
-- account) no longer pays the bill, so the bill is unpaid again. Amount, date, note, paying account
-- and envelope can change without that.
create function public.fn_unlink_changed_bill_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.bill_id := null;
  new.bill_month := null;
  return new;
end;
$$;

create trigger trg_transactions_unlink_bill
  before update on public.transactions
  for each row
  when (old.bill_id is not null
        and (new.type <> old.type or new.to_account_id is distinct from old.to_account_id))
  execute function public.fn_unlink_changed_bill_payment();

commit;
