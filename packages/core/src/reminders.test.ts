import { test } from "node:test";
import assert from "node:assert/strict";
import { isPasswordOk, reminderDaysLeft, type DebtRow } from "./api.ts";
import { monthlySeries } from "./insights.ts";

const today = new Date("2026-12-13T12:00:00Z");
const debt: Pick<DebtRow, "due_date" | "remind_days" | "status" | "balance"> = { due_date: "2026-12-16", remind_days: 3, status: "open", balance: 500 };

test("reminderDaysLeft starts the set number of days before the due date", () => {
  assert.equal(reminderDaysLeft(debt, today), 3);
  assert.equal(reminderDaysLeft({ ...debt, remind_days: 2 }, today), null);
  assert.equal(reminderDaysLeft({ ...debt, due_date: "2026-12-13", remind_days: 0 }, today), 0);
  assert.equal(reminderDaysLeft({ ...debt, remind_days: null }, today), null);
  assert.equal(reminderDaysLeft({ ...debt, status: "paid" }, today), null);
  assert.equal(reminderDaysLeft({ ...debt, due_date: "2026-12-10" }, today), null);
});

test("monthlySeries takes undone entries back out", () => {
  const s = monthlySeries([
    { kind: "charge", amount: 1000, occurred_at: "2026-12-01" },
    { kind: "payment", amount: 400, occurred_at: "2026-12-02" },
    { kind: "adjustment", amount: 400, occurred_at: "2026-12-03" },
    { kind: "adjustment", amount: -1000, occurred_at: "2026-12-04" },
  ], 1, today);
  assert.deepEqual(s, [{ month: "2026-12", added: 0, collected: 0 }]);
});

test("password rule: 8+ characters with a letter and a number", () => {
  assert.equal(isPasswordOk("abc12345"), true);
  assert.equal(isPasswordOk("שלום1234"), true);
  assert.equal(isPasswordOk("abcdefgh"), false);
  assert.equal(isPasswordOk("12345678"), false);
  assert.equal(isPasswordOk("abc123"), false);
});
