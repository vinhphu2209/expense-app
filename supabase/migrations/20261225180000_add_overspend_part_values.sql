-- Migration: add_overspend_part_values
-- Issue: #113
-- Backward compatible: yes (new enum values)
-- Rollback: forward-only; unused values do no harm.

-- In a migration of its own: a new enum value cannot be used in the transaction that adds it.
begin;

-- Taken from what a regular envelope gets, to cover the overspending of the month before (ADR-0026).
alter type public.movement_reason add value 'budget_cut';
-- The last close covered the overspending in several ways; nothing is preselected next time.
alter type public.overspend_option add value 'combined';

commit;
