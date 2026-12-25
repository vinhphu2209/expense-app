-- Migration: create_quick_templates
-- Issue: #38 (P2-06)
-- Backward compatible: yes (new table)
-- Rollback: forward-only; to undo, create a new migration dropping the table.

begin;

-- An expense that is entered often. It only fills in the Quick-add screen; saving is a normal expense.
create table public.quick_templates (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Shown on the button and used as the note.
  label        text not null,
  -- Null when the amount is different every time.
  amount       bigint,
  envelope_id  uuid not null,
  account_id   uuid not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint fk_quick_templates_envelope
    foreign key (user_id, envelope_id) references public.envelopes (user_id, id) on delete cascade,
  constraint fk_quick_templates_account
    foreign key (user_id, account_id) references public.accounts (user_id, id) on delete cascade,
  constraint ck_quick_templates_label_length check (length(btrim(label)) between 1 and 30),
  constraint ck_quick_templates_amount_positive
    check (amount is null or amount between 1 and 9007199254740991)
);

create index idx_quick_templates_user_id on public.quick_templates (user_id, created_at);

create trigger trg_quick_templates_updated_at
  before update on public.quick_templates
  for each row execute function public.fn_set_updated_at();

alter table public.quick_templates enable row level security;
revoke all on table public.quick_templates from anon;
revoke truncate, references, trigger on table public.quick_templates from authenticated;

create policy "quick_templates: select own rows" on public.quick_templates
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "quick_templates: insert own rows" on public.quick_templates
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "quick_templates: update own rows" on public.quick_templates
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "quick_templates: delete own rows" on public.quick_templates
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
