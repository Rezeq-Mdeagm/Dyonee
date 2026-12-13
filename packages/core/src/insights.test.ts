import { test } from "node:test";
import assert from "node:assert/strict";
import { ageBuckets, monthlySeries, topContacts } from "./insights.ts";
import { summarize } from "./api.ts";

const today = new Date("2026-12-13T12:00:00Z");

test("monthlySeries groups by month", () => {
  const s = monthlySeries(
    [
      { kind: "charge", amount: 1000, occurred_at: "2026-12-01T10:00:00Z" },
      { kind: "payment", amount: 400, occurred_at: "2026-12-05T10:00:00Z" },
      { kind: "charge", amount: 500, occurred_at: "2026-07-02T10:00:00Z" },
      { kind: "charge", amount: 999, occurred_at: "2026-01-02T10:00:00Z" },
    ],
    6,
    today,
  );
  assert.equal(s.length, 6);
  assert.deepEqual(s[0], { month: "2026-07", added: 500, collected: 0 });
  assert.deepEqual(s[5], { month: "2026-12", added: 1000, collected: 400 });
});

test("ageBuckets and summarize", () => {
  const debts = [
    { balance: 100, due_date: null, status: "open" },
    { balance: 200, due_date: "2026-12-01", status: "open" },
    { balance: 300, due_date: "2026-09-01", status: "open" },
    { balance: 999, due_date: "2026-09-01", status: "paid" },
  ];
  assert.deepEqual(ageBuckets(debts, today), { current: 100, d1to30: 200, d31to60: 0, d60plus: 300 });
  assert.deepEqual(summarize(debts, today), { total: 600, overdue: 500, overdueCount: 2, open: 3 });
});

test("topContacts merges debts per contact", () => {
  const r = topContacts([
    { balance: 300, status: "open", contact_id: "a", contact: { name: "A" } },
    { balance: 100, status: "open", contact_id: "a", contact: { name: "A" } },
    { balance: 600, status: "open", contact_id: "b", contact: { name: "B" } },
  ], 1);
  assert.deepEqual(r.top, [{ name: "B", balance: 600 }]);
  assert.equal(r.sharePct, 60);
});

import { reminderLinks, toInternational } from "./reminders.ts";
test("reminder links use international numbers", () => {
  assert.equal(toInternational("050-123-4567"), "972501234567");
  assert.equal(toInternational("+972 50 123 4567"), "972501234567");
  assert.equal(reminderLinks("050-123-4567", "hi there")?.whatsapp, "https://wa.me/972501234567?text=hi%20there");
  assert.equal(reminderLinks("", "x"), null);
});

import { completeLoginFromUrl } from "./api.ts";
test("completeLoginFromUrl reads tokens from the link", async () => {
  const calls: unknown[] = [];
  const db = { auth: { setSession: async (s: unknown) => { calls.push(s); return { error: null }; } } } as never;
  assert.equal(await completeLoginFromUrl(db, "dyonee://auth-callback#access_token=a&refresh_token=r&type=magiclink"), true);
  assert.deepEqual(calls, [{ access_token: "a", refresh_token: "r" }]);
  assert.equal(await completeLoginFromUrl(db, "dyonee://auth-callback"), false);
  await assert.rejects(completeLoginFromUrl(db, "x://y#error=access_denied&error_description=Link+expired"), /Link expired/);
});

import { debtsToCsv, filterDebts } from "./lists.ts";
test("filterDebts searches, filters and sorts", () => {
  const mk = (name: string, balance: number, due: string | null, status = "open", phone: string | null = null) =>
    ({ balance, due_date: due, status, title: "", created_at: "2026-12-01", contact: { name, phone } });
  const rows = [mk("Noa", 500, "2026-12-20"), mk("Yousef", 900, "2026-12-01"), mk("Rana", 100, null, "paid", "052-9871122")];
  const today = new Date("2026-12-13T10:00:00Z");
  assert.deepEqual(filterDebts(rows, "", "all", "due", today).map((r) => r.contact.name), ["Yousef", "Noa", "Rana"]);
  assert.deepEqual(filterDebts(rows, "", "overdue", "due", today).map((r) => r.contact.name), ["Yousef"]);
  assert.deepEqual(filterDebts(rows, "987", "all", "due", today).map((r) => r.contact.name), ["Rana"]);
  assert.deepEqual(filterDebts(rows, "", "open", "amount", today).map((r) => r.contact.name), ["Yousef", "Noa"]);
  assert.ok(debtsToCsv(rows, ["a", "b", "c", "d", "e", "f"]).startsWith("﻿a,b,c,d,e,f\r\nNoa,,,5.00"));
});
