# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).
Process: [docs/conventions/documentation.md §4](docs/conventions/documentation.md#4-changelog).

## [Unreleased]

### Added

- Sign-in with email and password, and the app frame with bottom navigation.
- Database support for fund balances, monthly summaries, saving a budget, closing and reopening a month, and a ready-made setup for a new user.
- Domain rules for money, months, budgets, envelope suggestions and month close with a choice of how overspending is handled.
- Database schema for accounts, envelopes, budgets and transactions, with per-user data isolation and an audit trail of every transaction change.
- Installable iPhone PWA support with Home Screen icon, full-screen standalone launch, and safe-area layout.
- Engineering foundation: GitFlow conventions, ADRs 0001–0015, PR/issue templates, environment design.
