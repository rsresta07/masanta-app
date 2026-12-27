# Screens (Phone app)

Every file in `src/app/` is a screen. New to that idea? Read [Learn Expo](./LEARN-EXPO.md#4-screens-are-files) first.

---

## 1. The screens

| Screen | File | For |
|---|---|---|
| Home | [(tabs)/index.tsx](<../src/app/(tabs)/index.tsx>) | This month, next month, accounts, reminders, latest transactions |
| Transactions | [(tabs)/transactions.tsx](<../src/app/(tabs)/transactions.tsx>) | All entries |
| Budget | [(tabs)/budget.tsx](<../src/app/(tabs)/budget.tsx>) | Needs, wants and savings of this month |
| Add or edit | [entry.tsx](../src/app/entry.tsx) | One entry; `/entry?id=12` edits, `/entry?check=3` starts from a payment to check |
| Payments to check | [captured.tsx](../src/app/captured.tsx) | What was read from notifications, and bills that are due |
| Accounts | [accounts.tsx](../src/app/accounts.tsx) | Money to spend and savings, each with its [QR code](./home-widgets.md) and Edit: name, balance, spending or saving, shown on Home |
| Goals | [goals.tsx](../src/app/goals.tsx) | Goals, and adding or taking out money |
| Lent and borrowed | [loans.tsx](../src/app/loans.tsx) | Open loans |
| Insights | [insights.tsx](../src/app/insights.tsx) | Charts |
| Past months | [months.tsx](../src/app/months.tsx) | See a month, or fill a gap |
| Edit month | [month/[id].tsx](<../src/app/month/[id].tsx>) | One month |
| Planner | [planner.tsx](../src/app/planner.tsx) | Cash flow, What if, Net worth, Debts, Year, Tags |
| Bills and limits | [bills.tsx](../src/app/bills.tsx) | What repeats, and limits per category |
| Categories | [categories.tsx](../src/app/categories.tsx) | Icon, color, type |
| Import from Cashew | [import.tsx](../src/app/import.tsx) | First import, and automatic updates |
| Settings | [settings.tsx](../src/app/settings.tsx) | Theme, [Nepali or English months](./months.md), [where spending comes from](./payment-capture.md), [lock](./app-lock.md), [notifications](./notifications.md), [widgets](./home-widgets.md), backup, exchange rates, starting over |

---

## 2. How they fit together

```
_layout.tsx              Stack: screens on top of each other
├── (tabs)/_layout.tsx   Home, Transactions, Budget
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
- **Amounts** are typed on the app's own number pad ([AmountField.tsx](../src/components/AmountField.tsx)), which also does sums. The rules are in [numpad.ts](../src/lib/numpad.ts).
- **Dates** are picked on a calendar of the chosen months, with the day in the other calendar small ([DateField.tsx](../src/components/DateField.tsx)).
