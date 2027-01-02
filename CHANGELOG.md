# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).
Process: [docs/conventions/documentation.md §4](docs/conventions/documentation.md#4-changelog).

## [Unreleased]

## [0.10.0] - 2027-01-02

### Added

- Start a month over: type in the money you have, what you owe and what each fund holds. The app works out what is left to divide and sets it as the income of the month. Earlier transactions stay.
- When a month closes with a surplus and a fund is below zero, the surplus can refill that fund first. The rest is divided by percentage as before. Dividing everything by percentage stays the default.

### Changed

- The budget page shows how much of the spending came from funds, and says when funds spent more than they get this month. Before, it could show money left over in a month that was over its income, without saying why.

## [0.9.0] - 2027-01-01

### Changed

- Typing an amount in the budget also updates its percentage, and typing a percentage replaces an amount typed before. The next month copies the updated percentages.

## [0.8.1] - 2026-12-30

### Changed

- New app icon: an open envelope with a gold coin. On iPhone, remove the app from the Home Screen and add it again to see it.

### Fixed

- Backups also contain the data of calo-app, which uses the same database.

## [0.8.0] - 2026-12-28

### Changed

- A fund balance grows only when the month is closed. Until then the planned contribution is shown next to it, not as money that is already in the fund. Setting a fund balance by hand no longer includes the planned contribution.

## [0.7.0] - 2026-12-28

### Added

- The budget page shows how much can still be spent after the money for the funds is set aside. Once that is used up, it shows how much can still go to the funds instead of a negative amount.

## [0.6.0] - 2026-12-28

### Added

- A month summary: where the money went, which envelopes went over budget, how much was kept compared with the plan, the largest expenses and the fund balances. It can be sent or saved as an image.

## [0.5.0] - 2026-12-25

### Added

- When a month is closed, its overspending can be divided over several ways to cover it: borrow from a fund and pay it back monthly, lower next month's budget of an envelope, take it from a fund, or carry it into next month.

### Changed

- Overspending can no longer be left as it is when a month is closed. It is taken from funds or carried into next month, and the month closes only when all of it is covered.

## [0.4.0] - 2026-12-25

### Added

- Expenses can be entered without a connection, also when the app is opened offline. They wait on the phone and are sent once when there is a connection again. Quick-add shows what is waiting, and month close warns about it.

## [0.3.0] - 2026-12-25

### Added

- An alert after saving an expense when its envelope is nearly used up or below zero. The threshold (80% by default) can be changed in the new settings page.
- Templates for expenses entered often: one tap on the Quick-add screen fills in the amount, envelope, account and note.
- Split one bill across several envelopes from the Quick-add screen.
- An API for iPhone Shortcuts to log expenses without opening the app, with tokens that are created and revoked in the settings. Expenses without a known envelope wait in the transaction list.

## [0.2.0] - 2026-12-25

### Added

- Next month's budget can be made before the month starts.
- Cover envelopes and funds below zero one by one, from the envelopes or funds you choose, and undo it while the month is open.
- Pay a large shortfall back in monthly installments, taken from the budget of an envelope you choose.

### Fixed

- An account balance can always be corrected, also when some spending was never recorded.

## [0.1.0] - 2026-12-24

### Added

- Releases to production after approval, and nightly encrypted backups with a tested way to restore them.
- Bills and debts: a list of what is due every month, with overdue months; marking one as paid records the expense, or the transfer that pays off a debt, and can be undone.
- Quick-add screen: save an expense, income or transfer with a keypad and suggested envelopes; links such as `/?amount=45k&note=lunch` fill it in.
- Transaction list by month with filters, editing and deleting.
- Monthly budget: income, percentages or amounts per envelope, and what is left.
- Funds with balances, targets, shares and history; accounts with balances and debts.
- Month close with a preview and a choice for every close: overspending can come from one fund, from all funds, from next month, or be left as it is. The latest closed month can be reopened.
- Sign-in with email and password, and the app frame with bottom navigation.
- Database support for fund balances, monthly summaries, saving a budget, closing and reopening a month, and a ready-made setup for a new user.
- Domain rules for money, months, budgets, envelope suggestions and month close with a choice of how overspending is handled.
- Database schema for accounts, envelopes, budgets and transactions, with per-user data isolation and an audit trail of every transaction change.
- Installable iPhone PWA support with Home Screen icon, full-screen standalone launch, and safe-area layout.
- Engineering foundation: GitFlow conventions, ADRs 0001–0015, PR/issue templates, environment design.
