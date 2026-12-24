# ADR-0020: Sign in with email and password

- **Status:** Accepted
- **Date:** 2026-12-24
- **Deciders:** Claude Code (technical choice, [ADR-0019](0019-agents-are-peers.md))
- **Proposed by:** Claude Code
- **Supersedes:** —
- **Related:** issue #16, issue #18, [ADR-0007](0007-supabase-backend.md), [ADR-0009](0009-iphone-primary-device.md)

## Context

The app is used by one person from an installed iPhone PWA. The plan named magic links or Google sign-in. On iOS an installed PWA has its own cookie storage, separate from Safari. A link tapped in the Mail app opens in Safari, so the session would be created there and the PWA would stay signed out.

## Decision

We will sign in with email and password through a server action. iCloud Keychain can store and fill the password. There is no sign-up screen, and sign-up is disabled in every Supabase project; the user is created in the Supabase dashboard.

The session lives in `httpOnly` cookies with a lifetime of 400 days and is refreshed by `src/proxy.ts` on every visit. The browser never talks to Supabase directly.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| Email and password (chosen) | Works inside the PWA, no email service, Keychain fills it | One password to keep |
| Magic link | No password | Opens Safari instead of the PWA; email rate limits on the free tier |
| Six-digit email code | Works inside the PWA | Needs an own email template and service; slower |
| Google sign-in | Familiar | Needs a Google Cloud project; redirects out of the PWA |

## Consequences

- ✅ Positive: signing in needs no other app and happens rarely.
- ⚠️ Negative / trade-offs: a forgotten password is reset in the Supabase dashboard.
- 🔁 Follow-up work: Face ID (passkeys) can be added later without changing the data.
