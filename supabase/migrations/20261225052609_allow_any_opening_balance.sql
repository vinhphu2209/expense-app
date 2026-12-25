-- Migration: allow_any_opening_balance
-- Issue: #91
-- Backward compatible: yes (removes a check)
-- Rollback: forward-only; adding the check back needs every opening balance to follow it again.

begin;

-- "Set the balance" works the opening balance out backwards from the balance the user types. When
-- some spending was never recorded the result can have any sign, and the check refused the correction.
-- DESTRUCTIVE: drops a check only; no data is removed.
alter table public.accounts drop constraint ck_accounts_opening_balance_sign;

commit;
