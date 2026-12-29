# Restore a production backup

> Related: [environments §5](environments.md#5-backups--recovery-prod) · [ADR-0021](../adr/0021-production-access-with-least-privilege.md)

Use this when production data is lost or damaged. For a bug in a migration, write a forward fix instead.

A backup holds our own tables and the sign-in user, with the password hash. It also holds the schema `calo` when the database has it: [calo-app](https://github.com/vinhphu2209/calo-app) keeps its data in the same production project. It is encrypted for Phú's `age` key, so only Phú can open it. **Without that key every backup is useless.**

## 1. What you need

- Docker, running.
- The `age` key file, from the password manager.
- A backup: GitHub → Actions → `backup` (nightly) or `deploy-prod` (before each release) → a run → Artifacts. Unzip it to get `expense-prod.tar.age`. Artifacts are kept for 14 days.

## 2. Restore into an empty project

Never restore over existing data. The script refuses to, and changes nothing.

1. Create a new Supabase project. The free plan allows two active projects, so pause `expense-uat` first. Do not delete the damaged project yet.
2. Apply the migrations of the released version: check out its tag, then run `pnpm exec supabase db push --remote="<session pooler URL>"`. Do **not** create a user.
3. If the backup has the schema `calo` (the log of the backup says so), set that schema up too. In a checkout of calo-app on `main`, run `scripts/hosted-setup.sh | pbcopy`, then paste and run it in the SQL Editor of the new project. It creates the role `calo_owner`, the tables and their access rules; the backup only brings the data. Without this step the restore refuses to start.
4. Restore. Type the command yourself, so the password does not end up in a chat or a file:

   ```bash
   RESTORE_DB_URL="<session pooler URL>" scripts/restore-database.sh expense-prod.tar.age <key file>
   ```

5. Point the app at the new project: Vercel → Environment Variables → Production, then the secret `SUPABASE_DB_URL` in the GitHub environment `production` and `BACKUP_DB_URL` in `backup` ([environments §3](environments.md#first-time-setup-of-production)). Release again.
6. Create the login `backup_reader` in the new project ([environments §3](environments.md#first-time-setup-of-production), step 2).
7. Point calo-app at the new project: steps 2 and 3 of its [hosting guide](https://github.com/vinhphu2209/calo-app/blob/main/docs/hosting.md). If `calo_owner` could sign in before, set its password and the secret `CALO_DB_URL` again.
8. Sign in to both apps with the same email and password. Compare the account balances with the real ones.

The restore runs in one transaction with triggers off: either everything comes back exactly as it was, or nothing does. The one exception is `calo.schema_migrations`: it keeps what the setup in step 3 wrote, because that is what the new project really has.

## 3. Tests

| Date | What | Result |
| --- | --- | --- |
| 2026-12-24 | Local database with fictional data → backup with the read-only login → restore into an empty copy | All 13 tables identical (checksum per table) |
| 2026-12-24 | Wrong key, damaged file, target that already has data | Refused, nothing written |
| 2026-12-29 | Local database with fictional data in `public` and `calo` → backup with the read-only login and with `postgres` → restore into an empty copy where step 3 created `calo_owner` | All tables identical (checksum per table), except `calo.schema_migrations` as described above; `calo_owner` owns the tables, and another user sees no rows |
| 2026-12-29 | Backup without `calo` → target without it, and target with it | All tables of the backup identical, `calo` stays empty |
| 2026-12-29 | Backup with `calo` → target without it, or with one of its tables missing; backup with a login that cannot read `calo` | Refused, nothing written |

Still to do before `1.0.0`: a restore into a hosted Supabase project.
