# Data and Storage (Phone app)

Everything is in one SQLite file on the phone, `budget.db`. There is no server, no account and no loading state.

---

## 1. Overview

```
screen
├── useData(read)      reads, and reads again after every change
├── useWorkspace()     months, forecast, goals: worked out once per change
└── change(work)       writes, all or nothing, then updates every screen
        │
   src/data/*          one file per topic, plain functions with (db, ...)
        │
   src/data/phoneDb.ts expo-sqlite          (tests use tests/nodeDb.ts instead)
```

- `change` returns the problem in words, or `""` when it worked. A `UserError` is shown as written; anything else becomes "Something went wrong. Nothing was changed."
- `src/core/` and `src/data/` know nothing about screens, so the tests run on a computer without a phone.

---

## 2. Tables

| Table | Holds |
|---|---|
| `months` | One month, [Nepali or English](./months.md): dates, start, income, budget, percentages, `lent`, `source` |
| `month_incomes`, `month_expenses` | Income by source, spending by category |
| `month_accounts` | Balance per account; `start_amount` when the month did not begin with what the last one ended with |
| `entries` | Every entry; `external_id` is its id in Cashew |
| `categories` | Icon, color, type |
| `goals`, `goal_moves`, `goal_places` | Goals, every movement, and which account holds the money |
| `recurring` | Bills and pay. With a `last_day` it is an entry that repeats on its own day. `every`, `unit` and `starts_on` are for the frequency `custom` |
| `allowances`, `planned` | Limits, one-time costs |
| `debts`, `debt_balances` | What you owe, now and per month |
| `tags` | Tagged amounts |
| `account_prefs` | `savings`: kept apart from money to spend. `hidden`: not in the row on Home |
| `account_qrs` | [The QR code of an account](./home-widgets.md), and whether the widget shows it |
| `captured` | [Payments to check](./payment-capture.md), and those dealt with in the last 90 days. Not in a backup |
| `rates` | NPR per unit of a currency |
| `settings` | Small values by name, see below |

`STEPS` in [schema.ts](../src/data/schema.ts) holds one step per version. The file remembers the last one it ran, and the app runs newer ones when it opens. **Never change a step that was released; add one at the end.**

| Setting | Holds |
|---|---|
| `theme`, `hide-amounts` | Look |
| `welcome` | The question of the first start to ask next: empty for the first, `lock`, `payments`, or `done` |
| `calendar` | `english`, or empty for [Nepali months](./months.md) |
| `app-lock`, `app-lock-after` | [App lock](./app-lock.md) |
| `notices`, `notices-off`, `notices-said` | [Notifications](./notifications.md) |
| `graph` | What the [graph on Home](./screens.md#4-the-graph-on-home) shows |
| `last-account`, `quick-lines` | The account used last, and lines kept as buttons |
| `widget-amounts`, `widget-goal` | [Widgets](./home-widgets.md) |
| `last-backup`, `backup-later`, `backup-shown` | When to remind about a backup, and the day Home last did |
| `safety-copy` | Everything as it was before the last restore, erase, replacing import or change of months |
| `due-problem` | Why a repeating entry could not be added |
| `rates-date` | How old the exchange rates are |
| `capture`, `capture-since`, `capture-sources`, `bills-checked`, `bills-until` | [Payment capture](./payment-capture.md) |
| `cashew-auto`, `cashew-parts`, `cashew-offered`, `cashew-export`, `cashew-problem` | [Cashew updates](./cashew-updates.md) |

---

## 3. When the app opens

`wakeUp` in [store.ts](../src/store.ts) runs at the start and each time the app comes to the front:

1. Makes the months up to today, at most 24.
2. Adds repeating entries that came due. While payments are captured, they and the bills wait to be checked instead.
3. Updates the screens, only if something can differ.
4. Looks for a newer Cashew export, when that is switched on.
5. Takes over the payments read while it was closed.
6. Plans the [notifications](./notifications.md) again.
7. Hands the [widgets](./home-widgets.md) what they show.

None of it may throw, or the app would close each time it is opened.

---

## 4. Privacy

- The app sends nothing about you. Its only request is for exchange rates, when you ask for them in Settings: Nepal Rastra Bank first, then open.er-api.com.
- Android's own backup to a Google account is switched off (`allowBackup` in `app.json`).
- The [app lock](./app-lock.md) keeps people out of the app, not out of the files.
- The database is not encrypted by the app. It is in the app's private storage.
- Removing the app removes the data. [Save backups](./backup.md).

---

## 5. Source Files Reference

* [src/store.ts](../src/store.ts): reading and changing
* [src/data/schema.ts](../src/data/schema.ts), [src/data/db.ts](../src/data/db.ts), [src/data/phoneDb.ts](../src/data/phoneDb.ts)
* [src/data/workspace.ts](../src/data/workspace.ts): what most screens read
* [src/data/rates.ts](../src/data/rates.ts)
