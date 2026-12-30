/** One typed line, and finding what is not written exactly. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BudgetMonth, CategoryLook } from "../src/core/types";
import { usualAccount } from "../src/lib/currency";
import { sameSort } from "../src/lib/look";
import { planQuickLine, type QuickPick } from "../src/lib/quickEntry";
import { find, near, takeAccount } from "../src/lib/smart";
import type { UsedTitle } from "../src/lib/titles";

const ACCOUNTS = ["Cash", "eSewa", "LSL", "PCBL", "Khalti", "NICA savings"];
const months = [{ id: 1, name: "Poush 2083", start_date: "2026-12-16", end_date: "2027-01-13", expenses: [], incomes: [], accounts: ACCOUNTS.map((account) => ({ account, amount: 0, currency: "NPR" })) }] as unknown as BudgetMonth[];
const look = (name: string, bucket: string) => ({ name, bucket, icon: "", color: "" }) as CategoryLook;
const looks = [look("Dining Out", "Fun Bucket"), look("Groceries", "Fundamentals"), look("Transportation", "Fundamentals"), look("Salary", ""), look("Emergency", "Future You")];
const titles: UsedTitle[] = [{ title: "Netflix family", kind: "expense", category: "Entertainment", bucket: "Fun Bucket" }];

const plan = (line: string, pick?: QuickPick) => {
  const r = planQuickLine({ line, date: "2026-12-30", today: "2026-12-30", months, looks, titles, pick });
  assert.ok(r.ok, line);
  return r.plan;
};
/** Title, category, account, and whether it has to be asked. */
const read = (line: string, pick?: QuickPick) => {
  const p = plan(line, pick);
  return [p.entries[0].name, p.entries[0].category, p.entries[0].account, p.unsure];
};

test("one line finds the title, the category and the account", () => {
  const p = plan("Bhatbhateni laxmi sunrise 2000").entries[0];
  assert.deepEqual([p.name, p.category, p.account, p.amount, p.bucket, p.kind], ["Bhatbhateni", "Groceries", "LSL", 2000, "Fundamentals", "expense"]);
  assert.deepEqual(read("coffee 150 esewa"), ["Coffee", "Dining Out", "eSewa", false]);
  assert.deepEqual(read("groceries 500 cash"), ["", "Groceries", "Cash", false]);
  assert.deepEqual(read("grocries 500"), ["", "Groceries", "", false]);
  assert.deepEqual(read("gyan store groceries 500 from nic asia"), ["Gyan store", "Groceries", "NICA savings", false]);
  assert.deepEqual(read("netflix 500"), ["Netflix", "Entertainment", "", false]);
  assert.deepEqual(read("netflx family 500"), ["Netflix family", "Entertainment", "", false]);
  assert.deepEqual(read("+salary 30000 prime commercial bank"), ["", "Salary", "PCBL", false]);
  assert.equal(plan("+salary 30000").entries[0].kind, "income");
});

test("a line without an account gets the usual one, and says so", () => {
  const at = (line: string, lastAccount: string, pick?: QuickPick) => {
    const r = planQuickLine({ line, date: "2026-12-30", today: "2026-12-30", months, looks, titles, pick, lastAccount });
    assert.ok(r.ok);
    return [r.plan.entries[0].account, r.plan.accountGuessed];
  };
  assert.deepEqual(at("groceries 500", "LSL"), ["LSL", true]);
  assert.deepEqual(at("groceries 500", "Closed bank"), ["Cash", true]);
  assert.deepEqual(at("groceries 500 esewa", "LSL"), ["eSewa", false]);
  assert.deepEqual(at("groceries 500", "LSL", { account: "Khalti" }), ["Khalti", false]);
  assert.equal(usualAccount([{ account: "RD", savings: true }, { account: "Cash" }], ""), "Cash");
  assert.equal(usualAccount([], "LSL"), "");
});

test("one line that nothing explains is asked about, and what was picked wins", () => {
  assert.deepEqual(read("zumba 900 khalti"), ["", "Zumba", "Khalti", true]);
  assert.deepEqual(read("zumba 900 khalti", { category: "Groceries", account: "" }), ["Zumba", "Groceries", "", false]);
  assert.deepEqual(read("bhatbhateni 900", { category: "" })[3], true);
  assert.equal(plan("zumba 900 #fun", { category: "Groceries", bucket: "Fundamentals" }).entries[0].bucket, "Fun Bucket");
  assert.deepEqual([plan("emergency 500 #future").entries[0].bucket, plan("laptop 500 #future").unsure], ["Future You", false]);
  const split = plan("mart 3000 = food 2000 + household");
  assert.deepEqual(split.entries.map((e) => [e.name, e.category, e.amount]), [["Mart", "Food", 2000], ["Mart", "Household", 1000]]);
  assert.equal(split.unsure, false);
});

test("an account is found by its bank's name, never by chance", () => {
  const at = (line: string, accounts = ACCOUNTS) => takeAccount(line.split(" "), accounts).account;
  assert.equal(at("momo laxmi sunrise bank"), "LSL");
  assert.equal(at("laxmi sunrise momo"), "LSL");
  assert.equal(at("momo laxmi sunrize"), "LSL");
  assert.equal(at("momo lsbl"), "LSL");
  assert.equal(at("momo lsl", ["Laxmi Sunrise"]), "Laxmi Sunrise");
  assert.equal(at("momo from new tara bank", ["NTB"]), "NTB");
  assert.deepEqual(takeAccount(["momo", "from", "LSL"], ACCOUNTS), { account: "LSL", rest: ["momo"] });
  assert.equal(at("momo lunch sunday"), undefined);
  assert.equal(at("coffee himalayan java", ["HBL"]), undefined);
  assert.equal(at("laxmi sunrise"), undefined); // nothing would be left to say what it was
  assert.equal(at("esewa topup"), undefined);
  assert.equal(at("momo laxmi sunrise", ["LSL", "LSL savings"]), undefined); // which of the two?
});

test("searching forgives a small typo and knows related words", () => {
  const names = ["Groceries", "Dining Out", "Transportation"].map((name) => ({ name }));
  assert.deepEqual(find("grocr", names, (o) => o.name).map((o) => o.name), ["Groceries"]);
  assert.deepEqual(find("out", names, (o) => o.name).map((o) => o.name), ["Dining Out"]);
  assert.deepEqual(find("zumba", names, (o) => o.name), []);
  assert.equal(near("cash", "cast"), false);
  assert.equal(sameSort("petrol", names)?.name, "Transportation");
  assert.equal(sameSort("toffee", names), undefined);
});
