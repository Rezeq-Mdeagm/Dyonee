import { test } from "node:test";
import assert from "node:assert/strict";
import { ageBucket, balance, daysOverdue, toMinor } from "./money.ts";
import { isRtl, t } from "./i18n/index.ts";

test("toMinor parses amounts", () => {
  assert.equal(toMinor("12.5"), 1250);
  assert.equal(toMinor("1,240"), 124000);
  assert.equal(toMinor("abc"), null);
  assert.equal(toMinor("1.234"), null);
  assert.equal(toMinor("10,5"), 1050);
  assert.equal(toMinor("10,50"), 1050);
  assert.equal(toMinor("1,240.5"), 124050);
  assert.equal(toMinor("٥٠"), 5000);
  assert.equal(toMinor("١٢٫٥"), 1250);
  assert.equal(toMinor("۲۰"), 2000);
  assert.equal(toMinor("-5"), null);
  assert.equal(toMinor("100000000"), null);
});

test("balance sums charges and payments", () => {
  assert.equal(balance([{ kind: "charge", amount: 200000 }, { kind: "payment", amount: 76000 }]), 124000);
});

test("daysOverdue counts only open debts", () => {
  const today = new Date("2026-12-13T12:00:00");
  assert.equal(daysOverdue({ dueDate: "2026-12-07", status: "open" }, today), 6);
  assert.equal(daysOverdue({ dueDate: "2026-12-07", status: "paid" }, today), 0);
  assert.equal(ageBucket(45), "31-60");
});

test("i18n has every key in every language and marks RTL", () => {
  assert.equal(isRtl("ar"), true);
  assert.equal(isRtl("he"), true);
  assert.equal(isRtl("ru"), false);
  assert.equal(t("ar", "home.dueSoon"), "مستحقة قريباً");
  assert.equal(t("ru", "home.overdueDays", { count: 6 }), "Просрочено на 6 дн.");
});

import { dateFormat, formatDateTime, formatMoney, formatTotals, sumByCurrency, currenciesIn } from "./money.ts";
import { dueWithin } from "./lists.ts";

test("totals stay per currency and are never converted", () => {
  const rows = [{ currency: "USD" as const, b: 500 }, { currency: "ILS" as const, b: 1000 }, { currency: "USD" as const, b: 250 }];
  assert.deepEqual(sumByCurrency(rows, (r) => r.b), [{ currency: "ILS", amount: 1000 }, { currency: "USD", amount: 750 }]);
  assert.equal(formatTotals(sumByCurrency(rows, (r) => r.b), "en"), "₪10 · $7.50");
  assert.equal(formatTotals([], "en"), "₪0");
  assert.deepEqual(currenciesIn([]), ["ILS"]);
});

test("dueWithin keeps late debts and those due inside the window", () => {
  const today = new Date(2026, 11, 14, 12);
  const mk = (id: string, due: string | null, balance = 100, status = "open") => ({ id, due_date: due, balance, status });
  const rows = [mk("late", "2026-12-01"), mk("in3", "2026-12-17"), mk("in10", "2026-12-24"), mk("none", null), mk("paid", "2026-12-15", 0, "paid")];
  assert.deepEqual(dueWithin(rows, 3, today).map((d) => d.id), ["late", "in3"]);
  assert.deepEqual(dueWithin(rows, 14, today).map((d) => d.id), ["late", "in3", "in10"]);
});

import { rowsToCsv } from "./lists.ts";
test("rowsToCsv quotes commas and keeps Arabic", () => {
  assert.equal(rowsToCsv(["a", "b"], [["x,y", "علي"], [1, 'say "hi"']]), '﻿a,b\r\n"x,y",علي\r\n1,"say ""hi"""');
});

test("debtProgress leaves out undone charges", async () => {
  const { debtProgress } = await import("./api.ts");
  const txs = [
    { id: "a", kind: "charge" as const, amount: 10000, reverses: null },
    { id: "b", kind: "charge" as const, amount: 5000, reverses: null },
    { id: "c", kind: "adjustment" as const, amount: -5000, reverses: "b" },
  ];
  assert.deepEqual(debtProgress(txs, 10000), { charged: 10000, paid: 0, pct: 0 });
});

test("CSV export keeps the currency and does not run formulas", async () => {
  const { debtsToCsv } = await import("./lists.ts");
  const csv = debtsToCsv([{ balance: -1250, due_date: null, status: "paid", title: "", created_at: "", currency: "USD", contact: { name: "=HYPERLINK(1)", phone: null } }],
    ["n", "p", "t", "b", "c", "d", "s"]);
  assert.match(csv, /'=HYPERLINK\(1\),,,-12\.50,USD,,paid/);
});

test("a small late amount is never reported as 0% late", async () => {
  const { insightSummary } = await import("./insights.ts");
  const today = new Date("2026-12-14T12:00:00");
  const s = insightSummary([
    { id: "1", balance: 100, due_date: "2026-10-01", status: "open", contact_id: "a", contact: null },
    { id: "2", balance: 10_000_000, due_date: null, status: "open", contact_id: "b", contact: null },
  ], [], today);
  assert.equal(s.latePct, 1);
});

test("count of exactly 1 uses the singular", () => {
  assert.equal(t("en", "list.count", { count: 1 }), "1 debt");
  assert.equal(t("en", "list.count", { count: 3 }), "3 debts");
});

test("every language, Arabic too, writes numbers as 0-9", () => {
  const eastern = /[\u0660-\u066C\u06F0-\u06F9]/;
  const at = "2026-12-24T13:29:00Z";
  for (const l of ["ar", "he", "en", "ru"] as const) {
    const date = dateFormat(l, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(at));
    for (const s of [formatMoney(123_456_750, "ILS", l), formatDateTime(l, at), date]) {
      assert.doesNotMatch(s, eastern, `${l}: ${s}`);
      assert.match(s, /\d/, `${l}: ${s}`);
    }
  }
  assert.match(formatMoney(123_456_750, "ILS", "ar"), /1,234,567\.50/);
  assert.match(formatDateTime("ar", at), /24.*2026/);
});
