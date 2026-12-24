# Restore a production backup

> Related: [environments §5](environments.md#5-backups--recovery-prod) · [ADR-0021](../adr/0021-production-access-with-least-privilege.md)

Use this when production data is lost or damaged. For a bug in a migration, write a forward fix instead.

A backup holds our own tables and the sign-in user, with the password hash. It is encrypted for Phú's `age` key, so only Phú can open it. **Without that key every backup is useless.**

## 1. What you need

- Docker, running.
- The `age` key file, from the password manager.
- A backup: GitHub → Actions → `backup` (nightly) or `deploy-prod` (before each release) → a run → Artifacts. Unzip it to get `expense-prod.tar.age`. Artifacts are kept for 14 days.

## 2. Restore into an empty project

Never restore over existing data. The script refuses to, and changes nothing.

1. Create a new Supabase project. The free plan allows two active projects, so pause `expense-uat` first. Do not delete the damaged project yet.
2. Apply the migrations of the released version: check out its tag, then run `pnpm exec supabase db push --remote="<session pooler URL>"`. Do **not** create a user.
3. Restore. Type the command yourself, so the password does not end up in a chat or a file:

   ```bash
   RESTORE_DB_URL="<session pooler URL>" scripts/restore-database.sh expense-prod.tar.age <key file>
   ```

4. Point the app at the new project: Vercel → Environment Variables → Production, then the secret `SUPABASE_DB_URL` in the GitHub environment `production` and `BACKUP_DB_URL` in `backup` ([environments §3](environments.md#first-time-setup-of-production)). Release again.
5. Sign in with the same email and password. Compare the account balances with the real ones.

The restore runs in one transaction with triggers off: either everything comes back exactly as it was, or nothing does.

## 3. Tests

| Date | What | Result |
| --- | --- | --- |
| 2026-12-24 | Local database with fictional data → backup with the read-only login → restore into an empty copy | All 13 tables identical (checksum per table) |
| 2026-12-24 | Wrong key, damaged file, target that already has data | Refused, nothing written |

Still to do before `1.0.0`: a restore into a hosted Supabase project.
