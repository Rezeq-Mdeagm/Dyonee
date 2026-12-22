import { test } from "node:test";
import assert from "node:assert/strict";
import { activityFacts, activityTitle } from "./activity.ts";
import type { ActivityRow } from "./api.ts";

const row = (over: Partial<ActivityRow>): ActivityRow => ({ at: "2026-12-22T10:00:00Z", who: "sami@shop.co", is_me: false, action: "payment", subject: "Rana", amount: 5000, currency: "ILS", details: {}, debt_id: null, ...over });

test("each line of the activity says what happened", () => {
  assert.equal(activityTitle("en", row({ action: "charge" })), "Debt added");
  assert.equal(activityTitle("en", row({ action: "undo", details: { undoOf: "payment" } })), "Payment undone");
  assert.equal(activityTitle("ar", row({ action: "customer_deleted" })), "حُذف زبون");
});

test("and the small print: method, day, note, what was edited, which access", () => {
  assert.deepEqual(activityFacts("en", row({ details: { method: "bit", on: "2026-12-19T10:00:00Z", note: "at the counter" } })), ["Bit", "for Dec 19, 2026", "at the counter"]);
  assert.deepEqual(activityFacts("en", row({ action: "edited", details: { fields: ["name", "due"], newDue: "2027-01-05" } })), ["name, due date: Jan 5, 2027"]);
  assert.deepEqual(activityFacts("en", row({ action: "role", details: { role: "viewer" } })), ["View only"]);
  assert.deepEqual(activityFacts("en", row({ details: { method: "carrier pigeon" } })), [], "an unknown method isn't shown as a code");
});
