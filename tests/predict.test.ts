/** The forecast itself, with made-up months. The same cases are in `xlsx/forecast_test.go` of the API. */
import assert from "node:assert/strict";
import test from "node:test";
import { predict, type MonthSheet } from "../src/core/predict";

test("the range of a category that comes up only some months reaches 0", () => {
  const turns = ["Gifts", "Repairs", "Clothes"];
  const months = Array.from({ length: 9 }, (_, i): MonthSheet => ({
    month: "Kartik 2083", start: 0, setAside: 0, income: 30000, budget: 0, incomes: {}, festive: 0, oneOffs: [],
    expenses: [
      { category: "Rent", bucket: "Fundamentals", amount: 10000 },
      { category: turns[2 - (i % 3)], bucket: "Fundamentals", amount: 3000 },
    ],
  }));
  const p = predict(months, { target: "Mangsir 2083", futurePct: 20, known: [], planned: [], festive: 0, festival: "" });
  assert.ok(Math.abs(p.predicted_total_expense - 13000) <= 1);
  for (const name of turns) {
    const c = p.category_predictions.find((x) => x.category === name)!;
    assert.ok(c.predicted_amount >= 500, `${name} has its share of the total`);
    assert.equal(c.low, 0);
    assert.ok(c.high >= 3000);
  }
});
