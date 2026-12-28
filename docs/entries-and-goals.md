# Entries, Accounts and Goals (Phone app)

One entry moves the month, the account and the goal together. The rules are those of the server.

API side: [Entries and categories](https://github.com/rsresta07/masanta-api/blob/main/docs/entries-and-categories.md), [Goals and accounts](https://github.com/rsresta07/masanta-api/blob/main/docs/goals-and-accounts.md).

---

## 1. Kinds of entry

| On screen | Saved as |
|---|---|
| Spending, Income, Transfer, Lent, Borrowed | `expense`, `income`, `transfer`, `lent`, `borrowed` |
| To a goal | `expense` in the bucket `Future You` |

An entry can also be typed as one line, such as `coffee 150 #fun esewa`, and kept for one tap.

---

## 2. Workflows & Edge Cases

**Saving** (`insertEntry`): the entry is checked, then the month, the account, the goal and every later month change in one step. Editing takes the old version out first. Deleting puts everything back.

**Entries that repeat** (only in this app)

1. *Does it repeat?* on the add screen saves the entry and a rule that starts on its date.
2. Each time the app opens, the ones that came due are added on their own days, by the [chosen calendar](./months.md).
3. If one can't be added, for example without an exchange rate, the reason is shown and the app tries again next time.
4. They wait while Cashew updates are on, because Cashew then says what was paid.
5. Transfers, loans, entries that use a goal and goal money kept in another account can't repeat.
6. While [payments are captured](./payment-capture.md), a due entry is not added but waits under Payments to check.

**Bills** in *Bills and limits* are different: the whole month's amount is added at the start of a month, as on the website.

**Accounts**

- There are none at first. The person adds them, or a Cashew import or a backup brings them.
- *Saving* makes it a savings account: it stays out of what you can spend.
- A new name reaches everything that uses the account: entries, goals, its [QR code](./home-widgets.md) and [payment capture](./payment-capture.md).
- *Show it on Home* off only hides it from the row on Home. It still counts, and can be picked everywhere.
- A corrected balance can also correct what the month started with.

**Goals** are shown apart from account balances and are never part of spending.

- *Keep it in* puts goal money in another account than it came from, in one entry. The first account goes down; the goal then shows where the money came from and where it is kept. It is saved as `to_account`.
- Left alone, the money stays in the account it came from.
- *Add or take out* on a goal has the same choice. Taking out, *It is kept in* starts with an account that holds some of the goal.

---

## 3. Current Scope & Limitations

- A goal can't be renamed.
- Sharing a budget and bank CSV import exist only on the website.

---

## 4. Source Files Reference

* [src/data/entries.ts](../src/data/entries.ts), [src/data/repeats.ts](../src/data/repeats.ts), [src/data/recurring.ts](../src/data/recurring.ts)
* [src/data/accounts.ts](../src/data/accounts.ts), [src/data/goals.ts](../src/data/goals.ts)
* [src/app/entry.tsx](../src/app/entry.tsx), [src/app/accounts.tsx](../src/app/accounts.tsx), [src/app/goals.tsx](../src/app/goals.tsx)
* [src/lib/quickadd.ts](../src/lib/quickadd.ts), [src/lib/quickEntry.ts](../src/lib/quickEntry.ts): one line
