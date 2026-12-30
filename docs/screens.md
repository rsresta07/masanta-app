# Screens (Phone app)

Every file in `src/app/` is a screen. New to that idea? Read [Learn Expo](./LEARN-EXPO.md#4-screens-are-files) first.

---

## 1. The screens

| Screen | File | For |
|---|---|---|
| Home | [(tabs)/index.tsx](<../src/app/(tabs)/index.tsx>) | Accounts, the [graph](#4-the-graph-on-home), this month and next month, reminders, where it will go, latest transactions |
| Where it will go | [forecast.tsx](../src/app/forecast.tsx) | Every category of the forecast. *See more* on Home |
| Past guesses | [guesses.tsx](../src/app/guesses.tsx) | Every past forecast next to what was spent. *See more* on Home |
| Transactions | [(tabs)/transactions.tsx](<../src/app/(tabs)/transactions.tsx>) | All entries; the date stays on top while scrolling. What the list shows is chosen in a popup |
| Budget | [(tabs)/budget.tsx](<../src/app/(tabs)/budget.tsx>) | Needs, wants and savings of this month |
| Add or edit | [entry.tsx](../src/app/entry.tsx) | One entry; `/entry?id=12` edits, `/entry?check=3` starts from a payment to check |
| Payments to check | [captured.tsx](../src/app/captured.tsx) | What was read from notifications, and bills that are due |
| Accounts | [accounts.tsx](../src/app/accounts.tsx) | Money to spend and savings, each with its [QR code](./home-widgets.md) and a pencil |
| Add or edit an account | [account.tsx](../src/app/account.tsx) | Name, balance, currency, spending or saving, shown on Home; `/account?name=LSL` edits |
| Goals | [goals.tsx](../src/app/goals.tsx) | Goals, and adding or taking out money |
| Lent and borrowed | [loans.tsx](../src/app/loans.tsx) | Open loans |
| Insights | [insights.tsx](../src/app/insights.tsx) | Charts. A month tapped in one is picked in all, and under Where it went |
| More | [more.tsx](<../src/app/(tabs)/more.tsx>) | Every page that is not in the bar |
| Past months | [months.tsx](../src/app/months.tsx) | See a month, or fill a gap |
| Edit month | [month/[id].tsx](<../src/app/month/[id].tsx>) | One month: its budget and how to divide it on top, and corrections of what fills in by itself folded under it |
| Planner | [planner.tsx](../src/app/planner.tsx) | Cash flow, What if, Net worth, Debts, Year, Tags |
| Bills and limits | [bills.tsx](../src/app/bills.tsx) | What repeats, and limits per category |
| Categories | [categories.tsx](../src/app/categories.tsx) | Icon, color, type |
| Import from Cashew | [import.tsx](../src/app/import.tsx) | First import, and automatic updates |
| Settings | [settings/index.tsx](../src/app/settings/index.tsx) | Theme, [Nepali or English months](./months.md), [where spending comes from](./payment-capture.md), [lock](./app-lock.md), [notifications](./notifications.md), [widgets](./home-widgets.md), exchange rates, starting over. Each is one row that says how it is set. What can be changed unfolds under it; `/settings?open=lock` starts with one unfolded |
| Backup | [settings/backup.tsx](../src/app/settings/backup.tsx) | Saving, restoring, and [undoing the last big change](./backup.md) |

---

## 2. How they fit together

```
_layout.tsx              Stack: screens on top of each other
├── (tabs)/_layout.tsx   Home, Transactions, Budget, More
├── entry                opens from below
├── all other screens    from More
├── NavBar               drawn once, so it stays under every page
├── Welcome              the questions of the first start; shows nothing afterwards
├── NoticeTaps           shows nothing; opens the page a notification is about
└── LockCover            drawn once, over everything while locked
```

- [Welcome.tsx](../src/features/Welcome.tsx) asks a new phone about [notifications](./notifications.md), the [lock](./app-lock.md) and [reading payments](./payment-capture.md), one at a time. "Not now" always works, and Settings has all three. Where payments can't be read, such as in Expo Go, there are two questions. A phone that had Masanta before is not asked.
- `_layout.web.tsx` replaces the outer layout in the browser preview.
- [Crash.tsx](../src/features/Crash.tsx) catches a screen that fails, instead of the app closing.

---

## 3. Where the parts are

| Folder | Holds |
|---|---|
| `src/components/` | Parts without knowledge of the budget: buttons, cards, bar, chart, date and amount fields |
| `src/features/` | Parts that know the budget: category picker, entry row, the cards on Home, the planner tabs |
| `src/lib/` | Helpers without a screen, mostly the same as on the website |

- **Colors and text styles** come from [theme.ts](../src/theme.ts), with light and dark. The reasons are in [DESIGN.md](../DESIGN.md).
- **Fields** all have the same box, with their name inside it (`fieldBox` in [ui.tsx](../src/components/ui.tsx)).
- **Amounts** are typed on the app's own number pad ([AmountField.tsx](../src/components/AmountField.tsx)), which also does sums. A tap in the number moves the cursor; the tick closes the pad. The amount of an entry has it as a popup with the accounts in it (`AmountSheet`). The rules are in [numpad.ts](../src/lib/numpad.ts).
- **Dates** are picked on a calendar of the chosen months, with the day in the other calendar small ([DateField.tsx](../src/components/DateField.tsx)). A time is picked in [TimeField.tsx](../src/components/TimeField.tsx).

---

## 4. The graph on Home

[MoneyGraph.tsx](../src/features/home/MoneyGraph.tsx) shows what accounts held at the end of each day. It stands at today; a finger on it shows the amount of that day, until Home is left. The button next to the amount opens a popup:

| Choice | Options |
|---|---|
| Accounts | One or more. At first every account that is money to spend |
| Time | Last 30 days, this month, or from a chosen month until today |
| Type | Line, filled line, bars |

- The choice is kept in the setting `graph` ([graph.ts](../src/lib/graph.ts)).
- No balance per day is stored. [history.ts](../src/data/history.ts) starts at the balance each month ended with and takes the entries off again, day by day.
- An entry without an account changes no balance, so it does not show.
- One account is in its own currency; more are added up in NPR with today's rates.
- Over a longer time, bars show only every so many days. A line has every day.
- The website does not have it.
