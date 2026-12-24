-- Migration: add_month_close_options
-- Issue: #32 (P2-02)
-- Backward compatible: yes (new nullable or defaulted columns)
-- Rollback: forward-only; to undo, create a new migration dropping the columns.

begin;

create type public.surplus_option as enum ('keep_pouring', 'redistribute');
create type public.overspend_option as enum ('leave', 'one_fund', 'split_funds', 'next_month');

-- A fund's share of the month-end surplus (plan §3.2).
alter table public.envelopes
  add column pour_pct numeric(5, 2) not null default 0,
  add constraint ck_envelopes_pour_pct_range check (pour_pct between 0 and 100),
  add constraint ck_envelopes_pour_only_for_funds check (pour_pct = 0 or rollover);

-- Last choices in the month-close wizard (ADR-0018). Null overspend = never chosen yet.
alter table public.settings
  add column close_surplus public.surplus_option not null default 'keep_pouring',
  add column close_overspend public.overspend_option,
  add column close_overspend_fund_id uuid,
  add constraint fk_settings_close_overspend_fund
    foreign key (user_id, close_overspend_fund_id) references public.envelopes (user_id, id)
    on delete set null (close_overspend_fund_id);

-- carried_in: overspend that the previous month pushed into this one.
-- closed_*: the result shown after closing; null while the month is open.
alter table public.budget_months
  add column carried_in bigint not null default 0,
  add column closed_net bigint,
  add column closed_uncovered bigint,
  add column closed_unassigned bigint,
  add constraint ck_budget_months_carried_in_safe check (carried_in between 0 and 9007199254740991),
  add constraint ck_budget_months_closed_result
    check ((closed_at is null) = (closed_net is null)
       and (closed_at is null) = (closed_uncovered is null)
       and (closed_at is null) = (closed_unassigned is null));

commit;
