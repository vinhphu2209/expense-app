# ADR-0024: Keep unsent entries in localStorage and one page in a small service worker

- **Status:** Accepted
- **Date:** 2026-12-25
- **Deciders:** Claude Code (technical decision, [ADR-0019](0019-agents-are-peers.md))
- **Proposed by:** Claude Code
- **Supersedes:** —
- **Related:** issue #40, [ADR-0002](0002-pwa-quick-add-as-only-input.md), [ADR-0009](0009-iphone-primary-device.md)

## Context

An expense must not get lost when the phone has no connection, or when the answer of the server never arrives. The installed app must also open without a connection. iOS has no background sync, so nothing can be sent while the app is closed. The server already recognises a repeated `client_id`.

## Decision

We will write every Quick-add entry to the phone before sending it, and remove it only when the server confirms it.

- Each entry has its own key in `localStorage`, with the user's id in the key. Another user on the same phone does not see it, and the server refuses it under another session.
- Waiting entries are sent again with the same `client_id` when the app opens, comes to the front or gets a connection, and every 30 seconds while it is open.
- A database error counts as "no answer", because the entry may be saved. An entry that the server refuses later (for example because the month was closed) stays on the phone with the reason. The user sends it again or deletes it.
- A hand-written service worker, `public/sw.js`, keeps the last Quick-add page with its scripts, styles and fonts. The network comes first; the kept page is used when there is no answer in 5 seconds. No other page is kept, because their numbers would be outdated.
- Signing out deletes the kept page, since it shows the names of envelopes and accounts. Waiting entries stay until their owner signs in again.

## Options considered

| Option | Pros | Cons |
| --- | --- | --- |
| localStorage and a small service worker (chosen) | No dependency; written before the request starts; easy to test | We maintain about 200 lines of service worker |
| IndexedDB | Room for much more data | Asynchronous, and more code for a handful of small entries |
| Serwist | Ready-made caching strategies | A build plugin and a precache of the whole app, for one page |
| `experimental.useOffline` of Next.js | Built in | Experimental; pending requests are lost when the app is closed |

## Consequences

- ✅ An entry reaches the server exactly once, also when the first answer got lost.
- ⚠️ Waiting entries are sent only while the app is open.
- ⚠️ iOS may delete the storage of an app that is unused for a long time. The Quick-add screen therefore shows what is waiting, and month close and sign-out warn about it.
- ⚠️ A link that fills in an entry (`/?amount=…`) opens an empty form without a connection.
- ⚠️ After a new version is deployed, a page that was opened from the phone's copy may be unable to send until the app is opened again with a connection. The entries wait meanwhile.
- 🔁 A change to what the Quick-add page loads from other addresses needs a change in `public/sw.js`.
