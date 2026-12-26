# Nepali or English Months (Phone app)

A budget month can be a Nepali month (Poush 2083) or an English one (December 2026). The choice is in Settings, under Nepali or English months. Nepali is the default.

---

## 1. Overview

- [core/bs.ts](../src/core/bs.ts) holds both calendars. A month is a whole number in either, so the rest of the app only asks for "the month of this day" and "the next month".
- The setting `calendar` holds the choice: `english`, or empty for Nepali. It is loaded before the first screen is drawn.
- `changeCalendar` in [data/calendar.ts](../src/data/calendar.ts) moves everything over.

---

## 2. What the choice changes

| Part | With English months |
|---|---|
| Months, forecast, budget, limits | Run from the 1st to the last day of the English month |
| Dashain and Tihar | Still known: their days are looked up in October and November |
| Dates | The calendar shows the English month, with the Nepali day small |
| Bills | The day and the month are English ones |
| Planner, Year | January to December. Nepal's fiscal year is not offered: it starts in the middle of July |
| Cashew import | Builds English months |

---

## 3. Changing it

1. The app asks first, and keeps a safety copy. *Undo the last big change* in Settings brings it back.
2. An entry goes to the month of its date.
3. Amounts without a date move with their month: a bill added for a whole month, a total typed by hand, a balance corrected by hand. This month becomes this month, the one before it the one before. So no month gets two rents.
4. A category that would fall below zero, because money came back in the next month, is evened out with the nearest months.
5. A bill keeps its next due date. The 1st of Magh becomes the 15th.
6. An entry dated ahead can lie in a month that has not started. That month is made at once, with its bills.
7. Plans, debts and the history of goals move with their month.

What is left now, every account and every goal stay the same. All or nothing: a problem leaves everything as it was.

The [website](https://github.com/rsresta07/masanta-api/blob/main/docs/months-and-budget.md) has the same choice and moves things by the same rules. A backup carries the choice along, both ways.

---

## 4. Current Scope & Limitations

- The first month after a change can be a part of a month, which makes the forecast a little low until there are more months.
- Changing there and back gives the same months, except where step 4 or a bill due on the last days of a long month was involved.
- A month in which something was changed here stops following Cashew. After a change that can be two months, because it lies in both.

---

## 5. Source Files Reference

* [src/core/bs.ts](../src/core/bs.ts), [src/data/calendar.ts](../src/data/calendar.ts)
* [src/features/CalendarCard.tsx](../src/features/CalendarCard.tsx), [src/components/DateField.tsx](../src/components/DateField.tsx)
* [tests/calendar.test.ts](../tests/calendar.test.ts), and [tests/calendar-cases.json](../tests/calendar-cases.json): made-up budgets that the API is tested with too
