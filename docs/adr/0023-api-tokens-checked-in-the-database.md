# ADR-0023: Check API tokens in the database, without a secret key in the app

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Claude Code (technical decision, [ADR-0019](0019-agents-are-peers.md))
- **Proposed by:** Claude Code
- **Supersedes:** —
- **Related:** issue #42, [ADR-0007](0007-supabase-backend.md), [ADR-0014](0014-public-repository.md)

## Context

An iPhone Shortcut has no session, so row level security has no user to check. The server still has to write a transaction for the owner of the token. The usual way is the Supabase secret key, which bypasses row level security for every table and every user. Today no secret key is stored on Vercel.

## Decision

We will check the token inside Postgres. Two `security definer` functions, `fn_ingest_expense` and `fn_ingest_options`, take the token, find its owner by the SHA-256 hash, and act only for that user. The server calls them with the publishable key.

- A token has 256 random bits, so a fast hash without a salt is enough: there is nothing to guess.
- Only the hash is stored, and no client can read it. The token is shown once.
- Tokens are revoked, not deleted, so that the last use stays visible in the database.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Token checked in Postgres (chosen) | A leaked app environment still cannot read any data; the token can do two things only | Two functions that `anon` may execute; they need careful review and tests |
| Secret key on the server | Less SQL | One leaked variable opens the whole database |
| A long-lived session in the Shortcut | No new code in the database | The Shortcut could read and change everything, and sessions expire |

## Consequences

- ✅ `SUPABASE_SECRET_KEY` stays unused on Vercel.
- ⚠️ Anyone can call the two functions directly on the Supabase API, not only through `/api/ingest`. Without a valid token they do nothing.
- ⚠️ A stolen token can add false expenses until it is revoked in the settings.
