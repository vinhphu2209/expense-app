# Environments: dev / uat / prod

> Decision record: [ADR-0012 — Three environments on free tiers](../adr/0012-dev-uat-prod-environments.md).
> Related: [branching](../conventions/branching.md) · [database conventions](../conventions/database.md)

---

## 1. Overview

| | **dev** | **uat** | **prod** |
| --- | --- | --- | --- |
| Purpose | Build and test locally; CI | Acceptance testing on a real iPhone | Phú's real money data |
| Branches | any; PR previews | `develop`, `release/*`, `hotfix/*` | `main` (tag `v*`) |
| App | `pnpm dev` (localhost) · Vercel Preview per PR | Vercel Preview (branch alias) | Vercel Production |
| Database | Local Supabase (Docker, `supabase start`) · ephemeral Supabase in CI | Supabase project `expense-uat` | Supabase project `expense-prod` |
| Data | `seed.sql` (fictional) | Set up at first sign-in + test data created by hand (fictional) | Real. **Never copied to other envs.** |
| Auth ([ADR-0020](../adr/0020-email-and-password-sign-in.md)) | Seeded test user | Email + password, user created in the dashboard, sign-up disabled | Same as uat |
| Deploy trigger | — | Push to `develop` / `release/*` / `hotfix/*` | Tag `v*` on `main`, after Phú's go-ahead in chat |
| Migrations applied | `supabase db reset` | CI on push (§4) | CI on tag (§4) |

```mermaid
flowchart LR
  subgraph dev
    L[localhost + local Supabase]
    CI[CI: ephemeral Supabase]
    PRV[PR preview]
  end
  subgraph uat
    D[develop / release/* on Vercel Preview]
    DBU[(expense-uat)]
  end
  subgraph prod
    P[main on Vercel Production]
    DBP[(expense-prod)]
  end
  L -->|PR| CI --> D
  PRV -. reads .-> DBU
  D --> DBU
  D -->|release PR + tag| P --> DBP
```

## 2. Configuration & secrets

All variables are validated at startup by `src/env.ts`. Where each value lives:

| Variable | Exposed to browser | dev | uat | prod |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | `.env.local` | Vercel *Preview* | Vercel *Production* |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) | yes (RLS protects data) | `.env.local` | Vercel *Preview* | Vercel *Production* |
| `SUPABASE_SECRET_KEY` (`sb_secret_…`, bypasses RLS; optional, set it only once something uses it) | **no** | `.env.local` | — | — |
| `NEXT_PUBLIC_APP_ENV` | yes | `development` | `uat` | `production` |
| `SUPABASE_DB_URL` (session pooler connection string with the password; reaches one project only, unlike an access token) | **no** | — | GitHub Environment `uat` | GitHub Environment `production` |
| `BACKUP_DB_URL` (same form, with the read-only login `backup_reader`) | **no** | — | — | GitHub Environment `backup` |
| `BACKUP_AGE_RECIPIENT` (public key; the private key is only in Phú's password manager) | not a secret | — | — | GitHub *variable* in `production` and `backup` |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `PRODUCTION_URL` | not a secret | — | — | GitHub *variables* in `production` |

Rules:

- `.env.example` lists every variable with a placeholder. `.env.local` is git-ignored.
- **Public repo:** CI logs are public. Never `echo` a secret and never print env in debug steps. Fork PRs get no secrets, and workflows never use `pull_request_target`.
- The UI shows a coloured `UAT` badge when `NEXT_PUBLIC_APP_ENV !== "production"`, so the two installed PWAs can't be confused on the iPhone.

## 3. Deployment pipeline

GitHub Actions owns deployment order (database first, then app). Vercel's automatic Git deployment is **disabled for `main`** (`vercel.json` → `git.deploymentEnabled.main: false`). Production is deployed by the workflow using the Vercel CLI.

| Workflow | Trigger | Steps |
| --- | --- | --- |
| `ci.yml` | every PR, push to `develop`/`main` | Job `check`: install → `pnpm check` (typecheck, lint, format, markdownlint, unit) → build (placeholder Supabase env). Job `db`: start Supabase (DB, auth, API) → `db:reset` → pgTAP (`db:test`) → integration tests (`test:int`) → `db:types:check` (generated types match the schema). Job `e2e`: start Supabase → production build → Playwright on WebKit with the iPhone profile (`test:e2e`); not a required check yet |
| `pr-title.yml` | PR opened, edited, synchronized | commitlint on the PR title (re-runs on title edits) |
| `deploy-uat.yml` | push to `develop`, `release/**`, `hotfix/**`, or by hand | environment `uat` → `supabase db push` to `expense-uat` (Vercel deploys the preview itself). Until `SUPABASE_DB_URL` is set it only prints a warning |
| `deploy-prod.yml` | push tag `v*` | environment `production` (`v*` tags only; **push the tag only after Phú's go-ahead in chat**, [ADR-0022](../adr/0022-release-on-go-ahead-in-chat.md)) → check the tag and that Vercel and the migrations use the same project → build → encrypted backup → `supabase db push` to `expense-prod` → `vercel deploy --prebuilt --prod` → smoke test |
| `backup.yml` | every night at 02:17, or by hand | environment `backup` → `pg_dump` → encrypt → store (§5). Until it is set up it only prints a warning |

### First-time setup of UAT

Only Phú does these steps: they need his accounts and secrets.

1. Supabase: create the project `expense-uat` (region Singapore) and keep the database password in a password manager.
2. Supabase → Authentication → Sign In / Providers: turn off **Allow new users to sign up**, and under Email set the minimum password length to 12.
3. Supabase → Authentication → Users → **Add user**: create the one user, with **Auto Confirm User** on.
4. GitHub → Settings → Environments → `uat`: add the secret `SUPABASE_DB_URL`. Copy it from Supabase → **Connect** → Session pooler (GitHub runners have no IPv6) and put the password in it, percent-encoded if it has special characters.
5. Vercel → Settings → Environment Variables, for **Preview**: `NEXT_PUBLIC_APP_ENV` = `uat`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
6. GitHub → Actions → `deploy-uat` → **Run workflow** on `develop`, then redeploy `develop` on Vercel.

### First-time setup of production

Why it is split this way: [ADR-0021](../adr/0021-production-access-with-least-privilege.md). Steps 1–4 need Phú's accounts and secrets.

1. Supabase `expense-prod`: the same settings and user as UAT (steps 2 and 3 above), with a different password.
2. Supabase `expense-prod` → SQL Editor: create the read-only login for backups, with its own long password of letters and digits:

   ```sql
   create role backup_reader with login bypassrls password '<new password>';
   grant pg_read_all_data to backup_reader;
   ```

3. Create the backup key, then keep the whole file in the password manager. Only the line `age1…` (public key) may leave it:

   ```bash
   docker run --rm alpine:3.22 sh -c 'apk add -q age && age-keygen' > ~/expense-backup-key.txt
   ```

4. GitHub → Settings → Environments:
   - `production` (tags `v*` only, no required reviewer): secret `SUPABASE_DB_URL`, the session pooler string of `expense-prod`.
   - `backup` (branch `develop` only): secret `BACKUP_DB_URL`, the same string with the user `backup_reader.<project ref>` and its password.
   - The variables in §2.
5. Vercel → the project's Settings → Build and Deployment → OIDC Policies → **Vercel CLI** → Add. Choose **Custom provider**: the GitHub form cannot limit a policy to an environment, and `production` is what limits it to `v*` tags.
   - Issuer `https://token.actions.githubusercontent.com`, `aud` = `https://github.com/<owner>`, `workflow` = `deploy-prod`.
   - `sub` = `<prefix>:environment:production`. Get the prefix with `gh api repos/<owner>/<repo>/actions/oidc/customization/sub -q .sub_claim_prefix`.
   - Commands: `build` and `pull` for Production, and `deploy`. Token lifetime: 15 minutes.
6. GitHub → Actions → `backup` → **Run workflow** on `develop`.

## 4. Database migrations

- Migrations are applied **before** the app that needs them, so every migration must be backward compatible with the running app ([database §4](../conventions/database.md#4-migration-rules)).
- **One UAT database, several branches.** While a `release/*` branch is open, UAT must reflect that release. PRs labelled `db:migration` are therefore not merged into `develop` until the release is finished.
- PR previews read the UAT database. A PR whose migration is not yet on UAT is verified **locally**, not on its preview URL. The PR template asks for this.
- Rollback = **forward fix**. Write a new migration, release it as a hotfix. Restoring a backup is the last resort (§5).

## 5. Backups & recovery (prod)

The Supabase free tier has no point-in-time recovery, so we take our own backups:

- `backup.yml` runs nightly, and `deploy-prod.yml` takes a backup before each production migration. Both use `scripts/backup-database.sh`.
- The backup includes the schema `calo` when the database has it: calo-app shares the project `expense-prod`. The log says whether it is in the backup. Both logins can read it without a new grant: `backup_reader` through `pg_read_all_data` and `bypassrls`, `postgres` as a member of `calo_owner`. A login that cannot read it makes the backup fail; the schema is never left out silently.
- The dump is **encrypted** (`age`) for Phú's public key before it leaves the runner. Workflow artifacts in a public repo are downloadable by others, so an unencrypted dump would leak personal finance data.
- Retention: 14 days of artifacts. Phú also downloads a monthly copy to personal storage.
- Restore procedure and test log: [restore-backup.md](restore-backup.md).

## 6. Free-tier caveats

| Caveat | Impact | Mitigation |
| --- | --- | --- |
| Supabase pauses free projects after ~7 days without activity | UAT goes to sleep between releases | Resume from the dashboard before acceptance testing; prod is used daily |
| Supabase free plan allows 2 active projects | No hosted "dev" database | dev = local Docker + CI; revisit if upgrading ([ADR-0012](../adr/0012-dev-uat-prod-environments.md)) |
| Vercel Hobby has one Production + Preview environments only | UAT is a Preview deployment | Stable branch alias URL for `develop`; Preview env vars point to `expense-uat` |
| GitHub turns off scheduled workflows in a public repo after 60 days without activity | Backups stop | GitHub sends an email first; turn the workflow on again under Actions |
| No PITR on Supabase free | Data loss window up to 24 h | Nightly encrypted dumps + pre-migration dump |

Check these limits again before relying on them. Vendors change free tiers.
