# PLAN — Personal Expense App ("Budget & Expense" v2)

> Source of truth for **what to build**. Either agent updates it through a PR when a decision is made ([ADR-0019](adr/0019-agents-are-peers.md)). Business rules come from Phú: ask with an issue labelled `needs-decision`, never invent them. Live task status is on the GitHub Project board ([issues conventions](conventions/issues.md)).

---

## 0. Goals

Replace the "Budget & Expense" Google Sheet with a **personal PWA** that:

1. **Logs every transaction** at the moment money is spent (almost always a MoMo transfer/payment), in ≤ 5 seconds (Quick-add).
2. Keeps the existing **percentage-of-income allocation framework** (4 groups, savings funds).
3. Tracks **balance per fund**, **BNPL debt** (Shopee Later…), and **recurring bills**.
4. **Automates month close**: pours the surplus into the funds and lets the user choose how overspending is handled ([ADR-0018](adr/0018-user-chosen-month-close-options.md)).
5. Makes logging on **iPhone** as frictionless as possible without a native app.

### Non-goals

- Multi-user / shared expenses.
- Native iOS/Android app, App Store distribution.
- Bank account tracking or bank integrations (SePay, open banking…).
- Any MoMo API integration (MoMo offers no personal API).
- Android-specific automation.
- Investment advice.

---

## 1. Decisions

Summary only. The full records (context, options, consequences) are ADR-0002 … ADR-0010 in [`docs/adr/`](adr/README.md). D*n* = ADR-000(*n*+1).

| # | Decision | Rationale |
| --- | --- | --- |
| D1 | **PWA + Quick-add** is the primary (and only) input method | No API/export from MoMo; fast manual entry is the foundation |
| D2 | **Envelope budgeting model** (YNAB-style) | The sheet mixes "spending" and "saving"; envelopes separate them |
| D3 | Money stored as **BIGINT VND** (no decimals) | VND has no subunit; avoids float errors |
| D4 | Fixed timezone **Asia/Ho_Chi_Minh**; month = calendar month | Matches the current sheet |
| D5 | Envelopes have **stable ids**; renaming keeps history | The sheet lost history when renaming Health → HealthFund etc. |
| D6 | Supabase (Postgres) as backend | Free tier, Auth, RLS, Power BI can connect to Postgres |
| D7 | UI text in Vietnamese; code, comments, commits and **all docs in English** | Readable for agents and portfolio |
| D8 | Primary device: **iPhone** (Safari PWA, Add to Home Screen) | No notification reading on iOS → capture helpers use iOS Shortcuts |
| D9 | Only **MoMo** is tracked (plus Cash and BNPL liabilities); no bank accounts | Matches real usage |

---

## 2. Tech stack

- **Framework:** Next.js (App Router, latest stable) + TypeScript `strict`
- **UI:** Tailwind CSS + shadcn/ui; mobile-first, designed for iPhone viewport 390×844 first
- **PWA:** web app manifest + service worker ([ADR-0024](adr/0024-offline-entries-in-local-storage.md)): installable to iPhone Home Screen, standalone display, offline queue for Quick-add
- **DB/Auth:** Supabase (Postgres, Row Level Security, Supabase Auth — email and password ([ADR-0020](adr/0020-email-and-password-sign-in.md)); session must persist in the installed PWA)
- **Validation:** Zod (shared by forms and API)
- **Data fetching:** Server Actions / Route Handlers; TanStack Query if client caching is needed
- **Tests:** Vitest (unit, money logic), Playwright (e2e, run with WebKit + iPhone device profile)
- **Deploy:** Vercel (frontend) + Supabase cloud
- **Package manager:** pnpm

### iOS PWA constraints to design around

- Installed only via Safari → Share → **Add to Home Screen**; no install prompt API.
- No Web Share Target, no reading notifications from other apps, limited background execution.
- Storage can be evicted if the app is unused for a long time → server (Supabase) is the source of truth; local storage is only an offline queue.
- Respect safe areas (`env(safe-area-inset-*)`), use `inputmode="numeric"` for the amount field, avoid 100vh bugs (`dvh`).

---

## 3. Domain model

### 3.1 Account (where the money physically is)

Seed accounts: `MoMo` (default, asset), `Cash` (asset), `Shopee Later` (liability). Optional: `MoMo Ví Trả Sau` (liability) if used.
No bank accounts (D9). Money arriving from outside (salary into MoMo) is an `income` transaction on MoMo.

### 3.2 Envelope (what the money is for)

| Group | Envelope | `rollover` | Notes |
| --- | --- | --- | --- |
| Fixed Expenses | Home, Bills | false | |
| Fixed Expenses | Family | **true** | Fund (FamilyFund) |
| Living Expenses | Food & Groceries, Transport | false | Food and Groceries were merged |
| Incidental Expenses | Entertainment, Shopping & Beauty | false | Shopping and Beauty were merged |
| Incidental Expenses | Health | **true** | Fund (HealthFund) |
| Investment - Saving | Sinking, Emergency, Investment, Wedding, Dating, Study | **true** | Accumulating funds |

That is 6 **regular envelopes** (`rollover = false`) and 8 **funds** (`rollover = true`). Miscellaneous is retired; it stays as an archived envelope so history keeps its category.

Every fund has two settings that the user edits in the app: a `target_amount`, and a **pour percentage** (its share of the month-end surplus; all shares add up to 100%). The repository never contains the real values.

- `rollover = false`: gets a fresh budget each month; **leftover at month end goes through the Month-close rule**.
- `rollover = true` (fund): leftover **carries over** → the envelope has a running **balance**. Spending from a fund (Dating, Study, Health) reduces its balance. A balance can go negative; the negative amount carries over too.
- A fund contribution is **planned** until its month is closed ([ADR-0027](adr/0027-contributions-count-at-month-close.md)). The app shows the balance without the contributions of open months, and those next to it. Spending uses the balance first, then the planned contributions; a fund is below zero only when both are used up. The month close, covers and alerts work with both together.

### 3.3 Transaction (money event)

- `expense`: money spent. Requires `account_id` + `envelope_id`.
- `income`: money in (salary, freelance). Has `account_id`, no envelope (goes to "To be assigned").
- `transfer`: between two accounts (MoMo → Cash withdrawal, MoMo → pay Shopee Later). **Does not touch envelopes**, is not spending.

> Buying with Shopee Later = `expense` (envelope Shopping, account Shopee Later) **at purchase time**. Paying it off later = `transfer` MoMo → Shopee Later. Spending lands in the right month, and the debt shows as the negative balance of the Shopee Later account.

### 3.4 Monthly budget

Per month: `income_planned` = **the income actually received** (one number, no Gross or BHXH input; [#4](https://github.com/vinhphu2209/expense-app/issues/4)) and, per envelope, `pct` + `assigned_amount`.

- Default `assigned_amount = round(income_planned * pct, -3)` (round to thousands).
- Manual **override** allowed, but the UI must show an "overridden" badge (the November sheet had InvestmentFund at 10% but planned 4,218,000 — a silent mismatch).
- `pct` and the amount follow each other: typing a percentage computes the amount again and removes the override; typing an amount keeps it to the đồng and sets `pct` to its share of the income, rounded to two decimals and at most 100. When the income changes, typed amounts stay and their `pct` is updated. Without an income, `pct` stays as it is.
- Constraint: sum of `pct` should be 100% → UI warns otherwise, unless the amounts add up to exactly the income (rounded percentages can be a few hundredths off). The next month copies the rounded percentages, so its amounts can differ slightly.
- The screen also shows the split between regular envelopes and funds, as a percentage and an amount. The total spending includes spending from funds, so the screen shows both parts once a fund was spent from.
- An open month shows **what can still be spent** without touching the funds: the `net` of §3.5. It is never shown as a negative amount. When `net < 0`, the screen shows how much of this month's fund contributions would be left if they covered the overspend; when they are not enough, it shows how much is missing beyond them. What funds already gave regular envelopes this month is taken off the contributions, and installments are added; setting a fund balance by hand is neither. The screen also says when the budget does not add up to the income. When `net ≥ 0` but funds spent more than they get this month, it says by how much: the month as a whole can be over its income although regular envelopes have money left. This is information only: the user still chooses how to cover the overspend.

### 3.5 Month close

Runs when the user taps **"Close month"** ([ADR-0018](adr/0018-user-chosen-month-close-options.md)). An already closed month cannot be closed again unless it is reopened.

```text
net = Σ (assigned − spent ± moved by hand) over regular envelopes − overspend carried in from the previous month
```

Overspent and underspent regular envelopes offset each other. Fund envelopes are not part of `net`; their own leftover stays in the fund.

**Surplus (`net > 0`)** is poured into the funds by their pour percentages. Amounts are whole VND and always add up to exactly `net`. When a fund has reached its target, the user chooses:

| Option | Effect |
| --- | --- |
| `keep_pouring` (default, as in the budget file) | The target is only shown as progress |
| `redistribute` | A fund is filled up to its target; the rest goes to the other funds by their percentages. If every fund is full, the rest stays unassigned |

When there is a shortfall to refill, the user also chooses ([ADR-0028](adr/0028-refill-funds-below-zero-first.md)). Both choices combine freely:

| Option | Effect |
| --- | --- |
| `by_percentage` (default) | Balances below zero make no difference |
| `refill_first` | Funds below zero are brought to zero first; the rest is poured as above, also into the refilled funds |

- A surplus smaller than the total shortfall goes only to the funds below zero, in proportion to how far each is below zero.
- The part of a shortfall that a plan pays back (see below), or has paid back in later months, is not refilled. What goes beyond the plan is.
- Archived funds below zero are refilled too, but get no share of the rest.

**Overspend (`net < 0`)**: the user chooses in the wizard:

| Option | Effect |
| --- | --- |
| `one_fund` | Taken from one fund the user picks (Emergency is one of them) |
| `split_funds` | Taken from all funds by their pour percentages |
| `next_month` | Carried into next month and subtracted from that month's `net` |
| `combined` | Divided by the user over the parts below ([ADR-0026](adr/0026-combine-ways-to-cover-overspending.md)) |

A combination has any number of parts, which add up to exactly the overspend: from a fund for good; borrowed from a fund and paid back in monthly installments from the budget of a chosen regular envelope, starting next month; taken from next month's budget of a regular envelope, up to what is left after installments; carried into next month.

- A fund never gives more than its positive balance. When the chosen funds do not have enough, the month cannot be closed: the user picks another way ([ADR-0025](adr/0025-cover-overspending-before-closing.md)).
- Overspending cannot be left as it is. Months closed that way earlier keep their result.
- Every option shows a preview of all fund balances before the user confirms, and of the lowered budgets and installments of a combination.
- The first time, no overspend option is preselected. Later the last choice is preselected and can be changed; after a combination nothing is preselected.
- The result is recorded as `envelope_movements` rows. **No money transactions are created**, because money does not physically move.
- Next month's budget is created by copying the closed month's income and percentages. It can also be created ahead from the budget page; closing then keeps it as it is.
- Months are closed in order. Expenses and the budget of a closed month, and of every month before it, are frozen. Old data is therefore imported before the first close.
- A month with expenses that have no envelope yet (pending) cannot be closed.
- **Reopen:** the latest closed month can be reopened to add a forgotten expense. Its movements are undone with opposite movements, budget cuts and all installments of its loans included, then it can be closed again.

**Covering one by one:** before closing, the user can cover each envelope or fund below zero from one or more envelopes and funds, with free amounts. Nothing is preselected. A source never gives more than it has, and an item never receives more than it is missing. Each move is a `manual` movement in the oldest open month and can be undone while that month is the oldest open one. A fund gives only what later months have not already spent. What is left alone follows the rules above: a regular envelope counts in `net`, a fund stays below zero until its contributions or a surplus refill it.

**Paying back monthly:** a shortfall that is too large for one month can be paid back in installments. A fund below zero stays below zero and gets a fixed amount every month; a regular envelope is first covered from a fund, and then pays that fund back. The user picks which envelope's budget pays, the total and the monthly amount. Each installment is a `manual` movement added when the budget of a month is created, starting with the next month; a month without a budget is skipped, and the last installment is only what is left. One shortfall has one running plan, and what was already paid back is not paid again. Stopping a plan keeps the installments up to the current month. Undoing a cover also ends its plans and takes back everything they paid.

#### Starting over

"Thêm → Bắt đầu lại" sets the accounts, the fund balances and the income of the active month in one step ([ADR-0029](adr/0029-start-a-month-over-by-setting-balances.md)). Nothing is deleted.

```text
income to divide = accounts + income still to come − debt paid this month − fund balances + already used this month
```

It needs every earlier month closed and every expense in an envelope. It cannot be saved when the result is below zero.

### 3.6 Income: Gross → Net

The user enters the income actually received. Gross and BHXH are not asked for (the nullable columns stay in the schema, unused). A Gross → Net calculator is an idea for Phase 4, with its own tests and a cited source for the rules.

### 3.7 Audit trail

Every update/delete of a transaction writes to `audit_log` (before/after JSON). No hard deletes — use `deleted_at`.

---

## 4. Database schema (draft)

> **Status:** the core tables are implemented in `supabase/migrations/` (P0-03, #12) with RLS, same-user composite foreign keys and pgTAP tests. Differences from this draft: every child table has `user_id`; `audit_log` is written by a trigger; `envelope_movements` is insert-only. `settings.month_close_split` (keyed by envelope names, against ADR-0006) is replaced by a pour percentage per fund plus the options in §3.5, added in P2-02 (#32); `settings.emergency_target_months` is then no longer used. `recurring_bills` (P2-05a, #36) also covers `debts`: a bill has an envelope, or a liability account that it pays off, plus an optional last month for installments; it is paid when a transaction that is not deleted has its `bill_id` and `bill_month`. `transaction_splits` is replaced by one expense per envelope with a shared `transactions.split_id` (P2-06, #38), so that views, funds and month close need no special case. `quick_templates` has no usage count: templates keep their order. `api_tokens` (P3-03, #42) also has `revoked_at`. `categorize_rules` is added by the task that uses it. The migrations are the source of truth; this draft is kept for context.

```sql
-- Money is BIGINT VND. All timestamps timestamptz. RLS on every table: user_id = auth.uid().

create type account_type as enum ('asset','liability');
create type txn_type as enum ('expense','income','transfer');
create type txn_source as enum ('quickadd','manual','shortcut','import','system');
create type txn_status as enum ('confirmed','pending');  -- pending = inbox, needs envelope

create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users,
  name text not null,
  type account_type not null default 'asset',
  opening_balance bigint not null default 0,
  is_default boolean not null default false,
  archived_at timestamptz
);

create table envelope_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  sort_order int not null default 0
);

create table envelopes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  group_id uuid not null references envelope_groups,
  name text not null,
  rollover boolean not null default false,
  target_amount bigint,              -- funds only
  description text,
  icon text,
  sort_order int not null default 0,
  archived_at timestamptz
);

create table envelope_aliases (       -- old sheet names -> envelope (Health, HealthFund, ...)
  envelope_id uuid references envelopes,
  alias text not null
);

create table budget_months (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  month date not null,               -- always day 1
  income_planned bigint not null default 0,
  income_gross bigint,
  bhxh_salary bigint,
  closed_at timestamptz,
  unique (user_id, month)
);

create table budget_lines (
  budget_month_id uuid references budget_months on delete cascade,
  envelope_id uuid references envelopes,
  pct numeric(5,2) not null default 0,
  assigned_amount bigint not null default 0,
  is_override boolean not null default false,
  note text,
  primary key (budget_month_id, envelope_id)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  occurred_at timestamptz not null default now(),
  type txn_type not null,
  amount bigint not null check (amount > 0),
  account_id uuid not null references accounts,
  to_account_id uuid references accounts,     -- transfer only
  envelope_id uuid references envelopes,      -- expense only
  note text,
  merchant text,                               -- payee / recipient label
  tags text[] default '{}',
  source txn_source not null default 'quickadd',
  status txn_status not null default 'confirmed',
  client_id uuid,                              -- idempotency key from offline queue / Shortcut
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, client_id),
  check ((type = 'transfer') = (to_account_id is not null)),
  check (type <> 'expense' or envelope_id is not null or status = 'pending')
);

create table transaction_splits (            -- Phase 2: one bill across envelopes
  transaction_id uuid references transactions on delete cascade,
  envelope_id uuid references envelopes,
  amount bigint not null check (amount > 0)
);

create table envelope_movements (            -- month close, manual re-allocation
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  month date not null,
  from_envelope_id uuid references envelopes, -- null = "To be assigned"
  to_envelope_id uuid references envelopes,
  amount bigint not null,
  reason text not null,                       -- 'month_close' | 'manual'
  created_at timestamptz default now()
);

create table recurring_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  envelope_id uuid references envelopes,
  account_id uuid references accounts,
  expected_amount bigint,
  due_day int check (due_day between 1 and 31),
  active boolean default true
);

create table debts (                          -- BNPL installments
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  account_id uuid references accounts,        -- liability account
  name text not null,
  amount bigint not null,
  due_date date not null,
  paid_txn_id uuid references transactions,
  status text not null default 'open'         -- open | paid
);

create table quick_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  label text not null,                        -- "Coffee", "Grab home"
  amount bigint,
  envelope_id uuid references envelopes,
  account_id uuid references accounts,
  usage_count int default 0
);

create table categorize_rules (               -- suggest envelope from note/merchant
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  pattern text not null,                      -- case-insensitive substring
  envelope_id uuid references envelopes,
  priority int default 0
);

create table api_tokens (                     -- personal token for iOS Shortcuts (Phase 3)
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  token_hash text not null,
  label text,
  created_at timestamptz default now(),
  revoked_at timestamptz
);

create table settings (
  user_id uuid primary key,
  default_account_id uuid references accounts,
  month_close_split jsonb not null default '{"Investment":50,"Wedding":30,"Sinking":20}',
  emergency_envelope_id uuid references envelopes,
  overspend_alert_pct int default 80
);

create table audit_log (
  id bigserial primary key,
  user_id uuid not null,
  table_name text not null,
  row_id uuid not null,
  action text not null,                       -- insert | update | delete
  before jsonb,
  after jsonb,
  at timestamptz default now()
);
```

Required views (SQL views or functions):

- `v_envelope_month` — per envelope × month: assigned, spent, available, carried_in.
- `v_fund_balance` — current balance of `rollover = true` envelopes.
- `v_account_balance` — balance per account (opening + income − expense ± transfers).
- `v_month_summary` — income, total assigned, total spent, leftover, saving rate.

All views must exclude `deleted_at is not null` and `status = 'pending'` from spending.

---

## 5. Screens

| # | Screen | Content |
| --- | --- | --- |
| S1 | **Quick-add** (default screen on launch) | Numeric keypad auto-focused; envelope chips (top 6 by frequency + time of day); account defaults to MoMo; optional note; Save; split a bill across envelopes; template strip ("Coffee 25k"…). Supports URL params `?amount=&envelope=&note=` for Shortcut deep links |
| S2 | **Transactions** | List grouped by day; filter by month/envelope/account/source; tap to edit, swipe to delete; **Inbox** tab (status pending) |
| S3 | **Monthly budget** | Same layout as the sheet: group → envelope: %, Assigned, Spent, Available, progress bar; header: Income, Assigned, Spent, Leftover; regular/funds split; warning if Σ% ≠ 100 |
| S4 | **Funds** | Per fund: balance, target, % reached, pour percentage, history of movements and spending |
| S5 | **Accounts & Debts** | MoMo / Cash / BNPL balances; a separate "Bills and debts" screen (`/bills`) lists what is overdue, due this month and paid, and records the payment. "Start over" (`/start-over`) sets everything the user has and owes at once (§3.5) |
| S6 | **Month close** | Wizard: net result → choose an option (§3.5) → preview fund balances → Confirm |
| S7 | **Insights** | **Month summary** (`/summary`): what was kept (income − all spending) next to the plan (income − regular budgets), envelopes over budget, spending by envelope, largest expenses, fund balances; shared or saved as an image that is drawn on the phone. Later: this month vs 3-month avg, burn rate |
| S8 | **Settings** | Envelopes/groups, fund targets and pour percentages, month-close defaults, accounts, templates, rules, API token for Shortcuts, export CSV |

---

## 6. Roadmap & tasks

Owner key: **CC** = Claude Code (VS Code), **AG** = Antigravity, **P** = Phú. Owners are only a suggested starting split: either agent takes any unclaimed issue ([ADR-0019](adr/0019-agents-are-peers.md)). Each row becomes one GitHub issue titled `[<ID>] …`. Live status is on the Project board.

### Phase 0 — Foundation (target: one weekend)

#### P0-00 Engineering foundation (before any app code)

| ID | Task | Owner | Acceptance criteria |
| --- | --- | --- | --- |
| P0-00a | GitHub repo (public), `main` + `develop`, rulesets, merge settings, labels, milestones, Project board, security features, LICENSE, real username in CODEOWNERS | P + CC | Settings match [branching §7](conventions/branching.md#7-repository-settings-that-enforce-this) and [ADR-0014](adr/0014-public-repository.md); issues created for every row of §6 |
| P0-00b | CI: `ci.yml` (typecheck, lint, unit, pgTAP, e2e) + PR-title lint; commitlint + lefthook locally | CC | A PR with a bad title or failing test cannot merge (needs P0-01) |
| P0-00c | Environments: Supabase `expense-uat` + `expense-prod`, Vercel project, GitHub Environments `uat`/`production`, `deploy-uat.yml`, `deploy-prod.yml`, `backup.yml`, restore runbook | CC + P | Tag `v0.1.0` deploys to prod; restore tested on UAT ([environments](operations/environments.md)) |
| P0-00d | Architecture docs: C4 context + container, deployment, data model (ERD), security model, API | CC | Mermaid diagrams render on GitHub; linked from `docs/README.md` |

#### P0 app foundation

| ID | Task | Owner | Acceptance criteria |
| --- | --- | --- | --- |
| P0-01 | Scaffold Next.js + TS strict + Tailwind + shadcn + pnpm + ESLint/Prettier + Vitest | CC | `pnpm dev`, `pnpm test`, `pnpm lint` green |
| P0-02 | Supabase project, Supabase CLI, `.env.example` | CC | `supabase db reset` works locally |
| P0-03 | Migrations for §4 schema + RLS on every table | CC | Test: user A cannot read user B's data |
| P0-04 | Generate DB types → `src/lib/db.types.ts`; domain types + Zod schemas in `src/lib/domain/` | CC | This is the **contract** for UI; AG imports it, never redefines |
| P0-05 | Seed: groups, envelopes, aliases, accounts (MoMo default, Cash, Shopee Later) from the current budget file (structure only, fictional numbers) | CC | Seed is idempotent |
| P0-06 | Auth + mobile app shell + bottom nav; session persists in installed PWA (parent of 06a/06b) | CC + AG | Can log in on a real iPhone from the Home Screen icon and stay logged in after closing the app |
| P0-06a | Supabase auth clients (`src/lib/supabase/`), `src/proxy.ts`, email and password sign-in | CC | Session persists in the installed PWA; unauthenticated `(app)` routes redirect to login |
| P0-06b | Login screen, app shell, bottom nav (on top of P0-06a) | AG | Works at 390×844 with safe areas; screenshots attached |
| P0-07 | PWA manifest, icons (incl. `apple-touch-icon`), standalone mode, safe areas | AG | Add to Home Screen on iPhone opens full-screen with correct icon and status bar |

### Phase 1 — MVP that replaces the sheet (1–2 weeks)

| ID | Task | Owner | Acceptance criteria |
| --- | --- | --- | --- |
| P1-01 | Money utils: format VND; parse "45k" / "1tr2" / "1.250.000" → integer | CC | ≥ 15 unit test cases |
| P1-02 | Server actions: create/update/soft-delete transaction (audit rows are written by trigger `trg_transactions_audit`); idempotent by `client_id` (`on conflict do nothing`) | CC | Unit + integration tests; double submit → one row |
| P1-03 | **S1 Quick-add** | AG | Log one expense in ≤ 5 s and ≤ 3 taps after typing the amount, on iPhone |
| P1-04 | Smart envelope chips (frequency + time of day) | CC (logic) + AG (UI) | `rankEnvelopes(history, now)` has tests |
| P1-05 | **S2 Transactions** list + edit | AG | Filter by month/envelope; edits write audit |
| P1-06 | Views `v_envelope_month`, `v_month_summary` | CC | Numbers match a hand-calculated sample month |
| P1-07 | **S3 Monthly budget** + edit pct/override | AG | Warns when Σ% ≠ 100; override badge visible |
| P1-08 | Create new month from previous | CC | |
| P1-09 | Import Sep–Dec history from the sheet (CSV) as **monthly aggregates** (one transaction per envelope per month, `source=import`) + fund opening balances | CC | Monthly Actual totals match the sheet |
| P1-10 | E2E: login → quick-add → visible in Budget (Playwright, WebKit iPhone profile) | AG | Green |

**Milestone:** run the app in parallel with the sheet for **2 weeks**, reconcile weekly. If numbers match, retire the sheet.

### Phase 2 — Funds, Debts, Month close (1 week)

| ID | Task | Owner | Acceptance criteria |
| --- | --- | --- | --- |
| P2-01 | `v_fund_balance`, `v_account_balance` | CC | Tests cover transfers + BNPL |
| P2-02 | **Month-close engine** (pure function + DB transaction) | CC | Tests: surplus poured exactly, every overspend option, fund with too little balance, fund at target (both options), carried overspend, double close rejected |
| P2-03 | **S6 Month close wizard** | AG | All §3.5 options selectable with a live preview; cannot close twice |
| P2-04 | **S4 Funds** | AG | |
| P2-05 | BNPL debts + recurring bills (**S5**) | CC (model) + AG (UI) | Bills appear every month; marking paid creates a transaction |
| P2-06 | Quick templates + split transaction | AG | |
| P2-07 | Overspend alert (≥ 80% of envelope) shown on Quick-add after saving | AG | |

### Phase 3 — iPhone capture helpers (1 week)

Goal: make logging happen *right after* paying in MoMo, without leaving the PWA-only approach.

| ID | Task | Owner | Acceptance criteria |
| --- | --- | --- | --- |
| P3-01 | Offline queue for Quick-add (save locally when offline, sync with `client_id`) | AG | Airplane mode → save → reconnect → exactly one row |
| P3-02 | Quick-add deep link: `/add?amount=45000&envelope=food&note=...` prefills and focuses Save | AG | Works from a Home Screen bookmark and from Shortcuts "Open URL" |
| P3-03 | Personal API token (S8) + `POST /api/ingest` (token auth, Zod-validated, idempotent by `client_id`, lands in Inbox if envelope missing) | CC | Same request twice → one row; revoked token → 401 |
| P3-04 | **iOS Shortcut "Log expense"**: asks amount + picks envelope → calls `/api/ingest`. Document setup steps in `docs/guides/ios-shortcuts.md` | CC (API + doc) | Phú can log from the Shortcut / Siri / Home Screen icon / Back Tap without opening the PWA (no Action Button, [#5](https://github.com/vinhphu2209/expense-app/issues/5)) |
| P3-05 | **iOS Personal Automation**: "When MoMo is closed" → run "Log expense" (or open the deep link). Documented, optional | CC (doc) | Documented with screenshots; Phú tests on device |
| P3-06 | Receipt-screenshot flow (optional): Shortcut takes a MoMo receipt screenshot → "Extract Text from Image" → sends raw text to `/api/ingest` → server parses amount/recipient → Inbox | CC | Parser tested on ≥ 10 real (redacted) MoMo receipts |
| P3-07 | Suggest envelope from `categorize_rules` + **Inbox UI** to confirm pending items, create a rule from one item | CC (logic) + AG (UI) | |
| P3-08 | Daily reminder via Web Push (installed PWA) if nothing logged today | AG + CC | Opt-in; can be disabled in Settings |

### Phase 4 — Insights & polish (ongoing)

- S7 Insights: month summary with a shareable image ([#120](https://github.com/vinhphu2209/expense-app/issues/120), done), 6-month trend, burn rate ("Food runs out on day X").
- Gross → Net calculator (BHXH, PIT) with tests and cited rules.
- CSV export; Power BI connection to Postgres (read-only role).
- Weekly digest (email or Telegram).
- LLM-assisted categorization for ambiguous notes.

---

## 7. Migration from the Google Sheet

1. Export each month tab (2026-09 to 2026-12) to CSV. The files stay on Phú's machine.
2. Map old category names → new envelopes via `envelope_aliases`:
   - `Health`, `HealthFund` → Health
   - `Study`, `StudyFund` → Study
   - `Sinking Fund`, `SinkingFund` → Sinking
   - `Emergency Fund`, `EmergencyFund` → Emergency
   - `Investment`, `InvestmentFund` → Investment
   - `Family`, `FamilyFund` → Family
   - `Food`, `Groceries` → Food & Groceries
   - `Shopping`, `Beauty` → Shopping & Beauty
   - `Miscellaneous` → Miscellaneous (archived envelope, history only)
   - `ML` → Dating ([#1](https://github.com/vinhphu2209/expense-app/issues/1)). Its September amounts are imported into Dating, so September totals still match the sheet.
   - Fund targets are entered by Phú in Settings, not imported.
3. Each month × envelope with Actual > 0 → one transaction `source=import`, `occurred_at` = last day of month, note "Imported from sheet".
4. Budget lines from the Allocation % / Planned columns.
5. Fund opening balances: **Phú enters actual current balances manually**.

---

## 8. Definition of Done (every task)

The canonical checklist lives in [pull requests §7](conventions/pull-requests.md#7-definition-of-done-pr-checklist) and is copied into every PR by the template. In short: CI green, money logic tested, RLS + pgTAP for new tables, works at 390×844, no secrets or real data, docs + CHANGELOG updated, merged by its author (ADR-0019).

---

## 9. Open questions

Each question becomes an issue labelled `needs-decision`. Product rules are answered in this file; decisions with lasting architectural impact also get an ADR.

1. ~~`ML` envelope~~ → merged into Dating via alias ([#1](https://github.com/vinhphu2209/expense-app/issues/1)).
2. ~~Sheet note numbers as fund targets~~ → changed on 2026-12-24: every fund has a target, set in Settings (originally [#2](https://github.com/vinhphu2209/expense-app/issues/2)).
3. ~~Emergency target~~ → changed on 2026-12-24: a target set by the user, like every other fund (originally [#3](https://github.com/vinhphu2209/expense-app/issues/3)).
4. ~~Budget income~~ → Net ([#4](https://github.com/vinhphu2209/expense-app/issues/4)).
5. ~~Primary phone~~ → iPhone ([ADR-0009](adr/0009-iphone-primary-device.md)).
6. ~~Primary bank~~ → not tracked; MoMo only ([ADR-0010](adr/0010-track-momo-only.md)).
7. ~~Action Button~~ → no; use Siri, a Home Screen icon or Back Tap instead ([#5](https://github.com/vinhphu2209/expense-app/issues/5)).
8. ~~Overspending at month close~~ → the user chooses in the app (§3.5, [ADR-0018](adr/0018-user-chosen-month-close-options.md)).
