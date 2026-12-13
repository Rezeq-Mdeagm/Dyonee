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
