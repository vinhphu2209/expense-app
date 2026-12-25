-- Migration: create_api_tokens
-- Issue: #42 (P3-03)
-- Backward compatible: yes (new table and functions)
-- Rollback: forward-only; to undo, create a new migration dropping the functions and the table.

begin;

-- Lets an iPhone Shortcut log expenses without a session (ADR-0023).
create table public.api_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label         text not null,
  -- SHA-256 of the token in hex. The token itself is shown once and never stored.
  token_hash    text not null,
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint uq_api_tokens_token_hash unique (token_hash),
  constraint ck_api_tokens_label_length check (length(btrim(label)) between 1 and 30),
  constraint ck_api_tokens_token_hash_format check (token_hash ~ '^[0-9a-f]{64}$')
);

create index idx_api_tokens_user_id on public.api_tokens (user_id) where revoked_at is null;

create trigger trg_api_tokens_updated_at
  before update on public.api_tokens
  for each row execute function public.fn_set_updated_at();

alter table public.api_tokens enable row level security;
revoke all on table public.api_tokens from anon, authenticated;
-- Column by column: clients never read a hash, and can only revoke a token, not change it.
grant select (id, user_id, label, last_used_at, revoked_at, created_at, updated_at)
  on table public.api_tokens to authenticated;
grant insert (label, token_hash) on table public.api_tokens to authenticated;
grant update (revoked_at) on table public.api_tokens to authenticated;

create policy "api_tokens: select own rows" on public.api_tokens
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "api_tokens: insert own rows" on public.api_tokens
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "api_tokens: update own rows" on public.api_tokens
  for update to authenticated
  using ((select auth.uid()) = user_id)
  -- A revoked token never works again.
  with check ((select auth.uid()) = user_id and revoked_at is not null);

-- Owner of a valid token. SECURITY DEFINER because the caller has no session; the token replaces
-- the auth.uid() check. Not executable by clients.
create function public.fn_token_user(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  update public.api_tokens t set last_used_at = now()
   where t.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and t.revoked_at is null
  returning t.user_id into v_user;
  if v_user is null then
    raise exception 'unauthenticated';
  end if;
  return v_user;
end;
$$;

-- Names for the lists in a Shortcut. SECURITY DEFINER: see fn_token_user.
create function public.fn_ingest_options(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.fn_token_user(p_token);
begin
  return jsonb_build_object(
    'envelopes', (select coalesce(jsonb_agg(e.name order by g.sort_order, e.sort_order, e.name), '[]')
                    from public.envelopes e join public.envelope_groups g on g.id = e.group_id
                   where e.user_id = v_user and e.archived_at is null),
    'accounts', (select coalesce(jsonb_agg(a.name order by a.is_default desc, a.created_at, a.name), '[]')
                   from public.accounts a where a.user_id = v_user and a.archived_at is null)
  );
end;
$$;

-- Saves one expense for the owner of the token. SECURITY DEFINER: see fn_token_user. Without a known
-- envelope the expense is pending and waits for the user. The same p_client_id saves one row.
create function public.fn_ingest_expense(
  p_token text, p_client_id uuid, p_amount bigint, p_occurred_at timestamptz default null,
  p_envelope text default null, p_account text default null, p_note text default null)
returns table (amount bigint, envelope text, account text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := public.fn_token_user(p_token);
  v_envelope uuid;
  v_account uuid;
  v_saved public.transactions;
begin
  -- Checked here, because a constraint error would show the whole row to the caller.
  if p_client_id is null or p_amount is null or p_amount not between 1 and 9007199254740991
     or length(p_note) > 200 or length(p_envelope) > 200 then
    raise exception 'invalid_input';
  end if;

  select e.id into v_envelope from public.envelopes e
   where e.user_id = v_user and e.archived_at is null
     and (lower(e.name) = lower(btrim(p_envelope))
          or exists (select 1 from public.envelope_aliases x
                      where x.user_id = v_user and x.envelope_id = e.id and lower(x.alias) = lower(btrim(p_envelope))))
   -- A name wins over an alias of another envelope.
   order by lower(e.name) = lower(btrim(p_envelope)) desc, e.id
   limit 1;

  -- An unknown account is an error: the money would silently leave the wrong one.
  select a.id into v_account from public.accounts a
   where a.user_id = v_user and a.archived_at is null
     and case when p_account is null then a.is_default else lower(a.name) = lower(btrim(p_account)) end
   order by a.is_default desc, a.created_at, a.id
   limit 1;
  if v_account is null then
    raise exception 'not_found';
  end if;

  insert into public.transactions
    (user_id, client_id, source, type, amount, occurred_at, account_id, envelope_id, status, note)
  values
    (v_user, p_client_id, 'shortcut', 'expense', p_amount, coalesce(p_occurred_at, now()), v_account, v_envelope,
     case when v_envelope is null then 'pending' else 'confirmed' end::public.txn_status,
     -- Keeps a name that was not found, as a hint for choosing the envelope.
     coalesce(p_note, case when v_envelope is null then p_envelope end))
  on conflict (user_id, client_id) do nothing;

  -- After a retry the row may have been completed in the app; only another amount or a deleted
  -- row means that this is not the same entry.
  select t.* into strict v_saved from public.transactions t
   where t.user_id = v_user and t.client_id = p_client_id;
  if v_saved.deleted_at is not null or v_saved.type <> 'expense' or v_saved.amount <> p_amount then
    raise exception 'already_saved';
  end if;
  return query
    select v_saved.amount,
           (select e.name from public.envelopes e where e.id = v_saved.envelope_id),
           (select a.name from public.accounts a where a.id = v_saved.account_id);
end;
$$;

revoke all on function public.fn_token_user(text) from public, anon, authenticated;
revoke all on function public.fn_ingest_options(text) from public, anon, authenticated;
revoke all on function public.fn_ingest_expense(text, uuid, bigint, timestamptz, text, text, text)
  from public, anon, authenticated;
grant execute on function public.fn_ingest_options(text) to anon;
grant execute on function public.fn_ingest_expense(text, uuid, bigint, timestamptz, text, text, text) to anon;

commit;
