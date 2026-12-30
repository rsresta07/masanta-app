import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOfMonth, toDay } from "@/core/bs";
import type { Outlook } from "@/core/types";
import { dailyParts } from "@/lib/forecast";
import { formatMoney } from "@/lib/currency";
import { formatNPR } from "@/lib/format";
import { BACK, cursorNear, press, pressAt, readable, shownAt, total } from "@/lib/numpad";

const type = (keys: string[], signed = false) => keys.reduce((t, k) => press(t, k, signed), "");

test("the number pad adds up like a person expects", () => {
  assert.equal(total("120+80"), 200);
  assert.equal(total("100−20×3"), 40);
  assert.equal(total("100÷3"), 33.33);
  assert.equal(total("0.1+0.2"), 0.3);
  assert.equal(total("500+"), 500, "an unfinished sum counts as far as it goes");
  assert.equal(total("−50+20"), -30);
  assert.equal(total("5÷0"), null);
  assert.equal(total(""), null);
});

test("keys that make no sense are ignored", () => {
  assert.equal(type(["0", "0", "5"]), "5");
  assert.equal(type([".", "5", "5", "5", "."]), "0.55");
  assert.equal(type(["+", "7", "+", "×", "2"]), "7×2");
  assert.equal(type(["−", "5"]), "5");
  assert.equal(type(["−", "5"], true), "−5");
  assert.equal(type(["1", "2", BACK]), "1");
  assert.equal(type(["00", "5", "00"]), "500");
  assert.equal(type(["5", ".", "1", "00"]), "5.10");
  assert.equal(type([..."1234567890"]), "123456789");
  assert.equal(readable("1200+80.5"), "1,200 + 80.5");
  assert.equal(readable("−1500"), "−1,500");
});

test("amounts keep their decimals", () => {
  assert.equal(formatNPR(1234.567), "NPR 1,234.57");
  assert.equal(formatNPR(20.5), "NPR 20.50");
  assert.equal(formatNPR(5000), "NPR 5,000");
  assert.equal(formatNPR(-0.001), "NPR 0");
  assert.equal(formatMoney(1234.56), "NPR 1,234.56");
});

test("a day has its Nepali date", () => {
  assert.equal(dayOfMonth(toDay("2026-12-25")), 10);
  assert.equal(dayOfMonth(toDay("2026-12-16")), 1);
  assert.equal(dayOfMonth(toDay("2026-12-15")), 29);
});

test("what can be spent each day comes from the accounts and from the budget", () => {
  const o = { budget: 10000, spent: 2500.5, planned: 0, kept_back: 0, days_left: 10 } as Outlook;
  const { accounts, budget } = dailyParts(o, 50);
  assert.equal(formatNPR(accounts.perDay), "NPR 5");
  assert.equal(formatNPR(budget!.perDay), "NPR 749.95");
  assert.equal(formatNPR(budget!.left), "NPR 7,499.50");
  assert.equal(dailyParts({ ...o, planned: 500 }, 50).accounts.left, 0, "never below 0");
  assert.equal(dailyParts({ ...o, budget: 0 }, 50).budget, null);
});

test("the cursor can be in the middle of a number or a sum", () => {
  const at = (marked: string, key: string, signed = false) => {
    const r = pressAt(marked.replace("|", ""), marked.indexOf("|"), key, signed);
    return `${r.text.slice(0, r.at)}|${r.text.slice(r.at)}`;
  };
  const cases: [string, string, string][] = [
    ["1|50", "2", "12|50"], ["12|50", BACK, "1|50"], ["|50", BACK, "|50"], ["|50", "1", "1|50"], ["5|", "0", "50|"],
    ["1|2", "00", "100|2"], ["|5", "0", "|5"], ["1|05", BACK, "|5"], // no zeros in front
    ["12|34", ".", "12.|34"], ["1|234", ".", "1|234"], ["1.|5", ".", "1.|5"], ["1.2|5", "3", "1.2|5"], ["1|.5", BACK, "0|.5"],
    ["12|34", "+", "12+|34"], ["12|+34", "×", "12×|34"], ["12+|34", "−", "12−|34"], ["|12", "+", "|12"],
    ["1|+2", BACK, "|2"], ["1+2|+3", BACK, "1+|3"], ["1+|2", BACK, "1|2"], ["12345|6789", "1", "12345|6789"],
  ];
  for (const [from, key, to] of cases) assert.equal(at(from, key), to, `${from} ${key}`);
  assert.equal(at("|12", "−", true), "−|12");
  assert.equal(at("|−12", "−", true), "|−12");
});

test("a tap finds its place in the number as it is shown", () => {
  assert.equal(shownAt("1200+80", 1), 1);
  assert.equal(shownAt("1200+80", 2), 3); // after "1,2"
  assert.equal(shownAt("1200+80", 5), 7); // after "1,200 +"
  assert.equal(cursorNear("1200", 0.1), 0);
  assert.equal(cursorNear("1200", 1.1), 1);
  assert.equal(cursorNear("1200", 2.6), 2);
  assert.equal(cursorNear("1200", 99), 4);
});
