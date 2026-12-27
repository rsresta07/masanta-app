# Notifications (Phone app)

Reminders the phone shows by itself, also while the app is closed. Off until switched on, at the first start or in Settings. Nothing is sent over the internet.

Why it works this way: [Decision 1](./adr/0001-lock-capture-notifications.md).

---

## 1. Overview

```
app/_layout.tsx             at every start, and after every change
└── src/notices.ts          hands the plan to the phone, only when it differs
    └── src/data/notices.ts what to say and when, plain calculations with tests
features/NoticeTaps.tsx     opens the page a tapped notice is about
```

---

## 2. What is said, and when

| Kind | When | Opens |
|---|---|---|
| Bills | 9:00, two days before and on the day. Weekly ones only on the day | Bills and limits |
| Budget and limits | At once, when an entry brings one to 80% or 100% | Budget |
| Nothing added | 19:00, 3 and 7 days after the date of the last entry | Add, Import from Cashew or Payments to check |
| End of the month | 19:00 on the last two days of the [month](./months.md) | Home |
| Backup | 19:00, 30 days after the last one. Not while Cashew updates are on | Settings |

Each kind has its own switch. Bills due on the same day share one notice.

| Setting | Holds |
|---|---|
| `notices` | `1` when on |
| `notices-off` | The kinds switched off, with commas between |
| `notices-said` | The budgets and limits already mentioned this month |

None of them is in a backup.

---

## 3. Workflows & Edge Cases

- The plan covers 30 days and is made again whenever the app opens or something changes.
- A text never holds an amount, because it can be read on a locked phone. Names of bills and categories do show.
- A budget or limit is mentioned once at 80% and once at 100% per month. What was already reached when notifications are switched on is not mentioned.
- If the phone does not allow notifications, Settings says so and has a button to its settings.

---

## 4. Current Scope & Limitations

- Without opening the app for 30 days the plan runs out.
- Android may show a notice some minutes late: the app does not ask for exact alarms.
- Some phones stop reminders of apps they consider unused.
- The package also contains Google's push service. It is not set up and the app never starts it.
- The browser preview has no notifications.

---

## 5. Source Files Reference

* [src/data/notices.ts](../src/data/notices.ts), [src/notices.ts](../src/notices.ts)
* [src/features/NoticesCard.tsx](../src/features/NoticesCard.tsx), [src/features/NoticeTaps.tsx](../src/features/NoticeTaps.tsx)
* [tests/notices.test.ts](../tests/notices.test.ts)
