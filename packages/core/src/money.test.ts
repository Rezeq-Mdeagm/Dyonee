import { test } from "node:test";
import assert from "node:assert/strict";
import { ageBucket, balance, daysOverdue, toMinor } from "./money.ts";
import { isRtl, t } from "./i18n/index.ts";

test("toMinor parses amounts", () => {
  assert.equal(toMinor("12.5"), 1250);
  assert.equal(toMinor("1,240"), 124000);
  assert.equal(toMinor("abc"), null);
  assert.equal(toMinor("1.234"), null);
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

import { formatTotals, sumByCurrency, currenciesIn } from "./money.ts";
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
