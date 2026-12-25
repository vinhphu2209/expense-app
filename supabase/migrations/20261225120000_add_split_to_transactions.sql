-- Migration: add_split_to_transactions
-- Issue: #38 (P2-06)
-- Backward compatible: yes (new nullable column)
-- Rollback: forward-only; to undo, create a new migration dropping the index and column.

begin;

-- One bill paid for several envelopes is one expense per envelope, all with the same split_id.
-- Views, funds and month close need no change, because each part is a normal expense.
alter table public.transactions add column split_id uuid;

create index idx_transactions_user_id_split_id
  on public.transactions (user_id, split_id)
  where split_id is not null;

commit;
