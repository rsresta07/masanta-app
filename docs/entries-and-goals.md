# Entries, Accounts and Goals (Phone app)

One entry moves the month, the account and the goal together. The rules are those of the server.

API side: [Entries and categories](https://github.com/rsresta07/masanta-api/blob/main/docs/entries-and-categories.md), [Goals and accounts](https://github.com/rsresta07/masanta-api/blob/main/docs/goals-and-accounts.md).

---

## 1. Kinds of entry

| On screen | Saved as |
|---|---|
| Spending, Income, Transfer, Lent, Borrowed | `expense`, `income`, `transfer`, `lent`, `borrowed` |
| Transfer, into a goal | `expense` in the bucket `Future You` |
| Upcoming | A planned cost, not an entry until *I paid it* |
| Subscription, Repeats | The entry, and a rule that adds the next ones |

An entry can also be typed as one line, such as `coffee 150 #fun esewa`, and kept for one tap ([below](#one-line)).

---

## 2. Workflows & Edge Cases

**The form** has *Spending*, *Income* and *Transfer* on top, and under the first two the type. A popup with the number pad and the accounts opens first (*Set amount* closes it). Then the form asks for the title, category, account, goal, date and time, then the rest. Date and time start as now.

- *Lent* is under Spending and *Borrowed* under Income; choosing one switches to it. *Upcoming* and *Subscription* are only for spending.
- *Upcoming* asks for a month instead of a date. It then shows on Home under *Planned costs*, which is hidden while there are none.

- A category is picked in the row, or in a popup with all of them. The search there forgives a small typo, as the titles do, and `petrol` finds Transportation. *New* opens a page to make one, with its name, icon, color and type; it is chosen right away.
- While a title is typed, titles used before and category names are suggested. One that is known, picked or typed in full, also picks the category it was filed under last. A category the person picked stays.
- Every entry has an account; it starts with the one used last, or else the first you pay from. An older or imported entry without one keeps none until one is picked.
- Accounts show all they hold. How much of it is for goals is on Accounts.

### One line

Words that name an account are found by [smart.ts](../src/lib/smart.ts): the account's own name, the start of it, or its bank under any of its names, so `laxmi sunrise` finds `LSL`. If two accounts fit, neither is taken.

The words that are left are the title. Its category is the first of these that fits:

1. A category with that name.
2. A title used before.
3. A category among the words: `Bhatbhateni groceries`.
4. One of the first two with a small typo, or a title that starts the same.
5. A category about the same thing (`sameSort` in [look.ts](../src/lib/look.ts)): `petrol` goes to Transportation.

What was understood shows under the line, and the category and account can be changed there. If nothing fits, it asks; the answer is known the next time, because the title was used. A line kept as a button is saved at once, unless it has to ask. A line that names no account gets the usual one, which a kept line shows first.

### Loans

Loans stay as they are when the money comes back: *Got it back* or *I paid it back*, on the entry or under *Lent and borrowed*, adds an entry below 0. Lists say *settled*, or what is not back yet; the amount is blue while the loan is open and grey after. When one person has several loans, the oldest is settled first.

**Saving** (`insertEntry`): the entry is checked, then the month, the account, the goal and every later month change in one step. Editing takes the old version out first. Deleting puts everything back.

**Entries that repeat** (only in this app)

*Subscription* is for a service you pay for, *Repeats* for anything else, income too; they work the same. *Custom* repeats every so many days, weeks, months or years, counted from the first date.

1. *Subscription* or *Repeats* on the add screen, or *Does it repeat?* for savings, saves the entry and a rule that starts on its date.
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
- Entries that repeat, bills and imported entries have no time, and come last on their day.
- Sharing a budget and bank CSV import exist only on the website.

---

## 4. Source Files Reference

* [src/data/entries.ts](../src/data/entries.ts), [src/data/repeats.ts](../src/data/repeats.ts), [src/data/recurring.ts](../src/data/recurring.ts)
* [src/data/accounts.ts](../src/data/accounts.ts), [src/data/goals.ts](../src/data/goals.ts)
* [src/app/entry.tsx](../src/app/entry.tsx), [src/app/accounts.tsx](../src/app/accounts.tsx), [src/app/goals.tsx](../src/app/goals.tsx)
* [src/lib/titles.ts](../src/lib/titles.ts): what to suggest. [src/lib/loans.ts](../src/lib/loans.ts): how a loan stands. [src/features/SettleLoan.tsx](../src/features/SettleLoan.tsx)
* [src/lib/quickadd.ts](../src/lib/quickadd.ts), [src/lib/quickEntry.ts](../src/lib/quickEntry.ts), [src/lib/smart.ts](../src/lib/smart.ts): one line
