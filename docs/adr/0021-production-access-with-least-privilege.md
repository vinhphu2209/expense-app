# ADR-0021: Give each production workflow the least access it needs

- **Status:** Accepted (amended by [ADR-0022](0022-release-on-go-ahead-in-chat.md))
- **Date:** 2026-12-24
- **Deciders:** Phú
- **Proposed by:** Claude Code
- **Supersedes:** —
- **Related:** issue #11, [ADR-0012](0012-dev-uat-prod-environments.md), [ADR-0014](0014-public-repository.md)

## Context

The first design kept all production secrets in one GitHub Environment, `production`, which waits for Phú's approval. Two problems:

- The nightly backup would wait for an approval every night.
- Scheduled workflows run from `develop`. Without the approval, any merge into `develop` could reach a login that can change production data.

It also needed a long-lived Vercel token and a shared encryption secret. Whoever read that secret could open every backup.

## Decision

We will:

- Keep `production` (approval by Phú, `v*` tags only) as the only place with a login that can write to the production database.
- Run the nightly backup in a second environment, `backup` (no approval, `develop` only). Its database login, `backup_reader`, can read but not write.
- Encrypt backups with an `age` **public** key. The private key never reaches GitHub.
- Sign in to Vercel with OIDC: a token that lives for minutes, for this repository's release workflow and this project only.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Least privilege per workflow (chosen) | Backups run unattended; a leaked secret can neither change data nor open a backup | One more environment and database role to set up |
| One environment without approval | Simplest | Any merge into `develop` could change production data |
| One environment with approval | One place for secrets | No nightly backup unless Phú approves it every night |

## Consequences

- ✅ GitHub stores two production secrets, and only one of them can change data.
- ⚠️ If Phú loses the `age` key, the backups cannot be opened. It must be kept in the password manager.
- ⚠️ The read-only login can still read all data, so `BACKUP_DB_URL` stays a real secret.
