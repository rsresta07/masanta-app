# Forecast (Phone app)

The same calculation as the server, written again in TypeScript, so it works without a connection.

How it works, step by step: [Forecast (Backend)](https://github.com/rsresta07/masanta-api/blob/main/docs/forecast.md).

---

## 1. Which file mirrors which

| Here | `masanta-api` | Does |
|---|---|---|
| [core/predict.ts](../src/core/predict.ts) | `xlsx/predictor.go` | Next month |
| [core/outlook.ts](../src/core/outlook.ts) | `xlsx/outlook.go` | This month |
| [core/forecasters.ts](../src/core/forecasters.ts) | `xlsx/forecast.go` | A method per category, range, replay |
| [core/season.ts](../src/core/season.ts) | `xlsx/season.go` | Dashain, Tihar, time of year |
| [core/income.ts](../src/core/income.ts) | `xlsx/income.go` | Regular pay |
| [core/bs.ts](../src/core/bs.ts) | `bs/` | [Nepali and English months](./months.md) |

Same data must give the same numbers. Change the Go side first, then this one, then compare. [core/num.ts](../src/core/num.ts) rounds the way Go does, because JavaScript rounds halves below zero differently.

---

## 2. From data to screen

1. `getWorkspace` ([workspace.ts](../src/data/workspace.ts)) reads the months and runs the forecast.
2. `useWorkspace` keeps the answer until something changes.
3. The cards in [src/features/home/](../src/features/home/ThisMonth.tsx) show it.

Home shows money left to spend twice: from the accounts, and from the budget. `dailyParts` in [lib/forecast.ts](../src/lib/forecast.ts) works out both.

---

## 3. Tests

[tests/predict.test.ts](../tests/predict.test.ts) and [tests/app.test.ts](../tests/app.test.ts) check the calculations with made-up data: `npm test`.
