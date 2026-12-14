import { test } from "node:test";
import assert from "node:assert/strict";
import { insightSummary } from "./insights.ts";

const today = new Date(2026, 11, 14, 12);
const d = (id: string, contact: string, balance: number, due: string | null) =>
  ({ id, balance, due_date: due, status: "open", contact_id: contact, contact: { name: contact } });

test("insightSummary: who is late, what is due this week, and how this month went", () => {
  const s = insightSummary(
    [d("a", "Ali", 1000, "2026-12-01"), d("b", "Bob", 500, "2026-11-01"), d("c", "Ali", 300, "2026-12-16"), d("e", "Eve", 200, null)],
    [
      { kind: "charge", amount: 2000, occurred_at: "2026-12-02T10:00:00Z" },
      { kind: "payment", amount: 600, occurred_at: "2026-12-05T10:00:00Z" },
      { kind: "payment", amount: 400, occurred_at: "2026-11-05T10:00:00Z" },
    ],
    today,
  );
  assert.deepEqual(s.late.map((x) => [x.id, x.days]), [["b", 43], ["a", 13]]);
  assert.deepEqual(s.soon.map((x) => [x.id, x.days]), [["c", 2]]);
  assert.equal(s.customers, 3);
  assert.equal(s.total, 2000);
  assert.equal(s.latePct, 75);
  assert.equal(s.changePct, 50);
  assert.equal(s.paidBackPct, 50);
  assert.equal(s.bestMonth?.month, "2026-12");
});
