import { test } from "node:test";
import assert from "node:assert/strict";
import type { HistoryRow } from "./api.ts";
import { NO_MORE, canUndo, countMore, dayTitle, filterHistory, historyChoices, historyMessage, historyTitle, historyWhatsapp, sortHistory, historyDays, historyFacts, historyItems, historyReaches, historyTime, historyToCsv, historyToText, historyTotals, periodDays, signedAmount, type HistoryFilter } from "./history.ts";

const ahmad = { contact_id: "c1", title: "بقالة", currency: "ILS" as const, contact: { name: "أحمد منصور", phone: "050-123 4567", photo_path: null } };
const zoe = { contact_id: "c2", title: "", currency: "USD" as const, contact: { name: "Zoë Levi", phone: "+972 54-999 8877", photo_path: null } };
const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
let n = 0;
const entry = (debt: HistoryRow["debt"], kind: "charge" | "payment", amount: number, occurred_at: string, more: Partial<HistoryRow> = {}): HistoryRow => ({ id: `t${++n}`, debt_id: debt === ahmad ? "d1" : "d2", debt, kind, amount, method: kind === "payment" ? "cash" : null, method_detail: null, note: null, occurred_at, recorded_at: occurred_at, created_by: "u1", reverses: null, ...more });

const rows = [
  entry(ahmad, "payment", 10000, at(2026, 12, 22, 20, 3)),
  entry(ahmad, "charge", 5000, at(2026, 12, 22, 8, 15), { note: "خبز وحليب" }),
  entry(zoe, "payment", 700, at(2026, 12, 21, 23, 59), { method: "other", method_detail: "cheque" }),
  entry(ahmad, "payment", 2000, at(2026, 11, 3)),
];
const items = historyItems({ rows, undone: [rows[3]!.id] });
const everything: HistoryFilter = { query: "", kind: "all", days: { from: null, to: null } };
const find = (f: Partial<HistoryFilter>) => filterHistory(items, { ...everything, ...f }).map((x) => x.id.slice(1)).join();

test("every entry comes with its customer, once, and undone ones say so", () => {
  assert.deepEqual(items.map((x) => [x.name, x.currency, x.day, x.undone]), [["أحمد منصور", "ILS", "2026-12-22", false], ["أحمد منصور", "ILS", "2026-12-22", false], ["Zoë Levi", "USD", "2026-12-21", false], ["أحمد منصور", "ILS", "2026-11-03", true]]);
  assert.equal(historyItems({ rows: [rows[0]!, rows[0]!], undone: [] }).length, 1);
});

test("finds entries by name in any spelling, by phone, by what they were for, by amount and by kind", () => {
  assert.equal(find({}), "1,2,3,4");
  assert.deepEqual(["احمد", "zoe", "٠٥٤ ٩٩٩", "حليب", "احمد خبز", "بقاله", "nobody"].map((query) => find({ query })), ["1,2,4", "3", "3", "2", "2", "1,2,4", ""]);
  assert.deepEqual(["50", "٥٠", "7", "20.00", "51"].map((query) => find({ query })), ["2", "2", "3", "4", ""]);
  assert.deepEqual(["050", "٠٥٠"].map((query) => find({ query })), ["1,2,4", "1,2,4"], "the start of a phone number is not an amount");
  assert.deepEqual([find({ kind: "charge" }), find({ kind: "payment" }), find({ kind: "payment", query: "احمد" })], ["2", "1,3,4", "1,4"]);
});

test("an undo is a line of its own next to the entry it took back, and neither counts", () => {
  const paid = entry(ahmad, "payment", 2000, at(2026, 11, 3)), added = entry(ahmad, "charge", 500, at(2026, 11, 2));
  const undo = (of: HistoryRow, amount: number, d: number) => entry(ahmad, "charge", amount, at(2026, 12, d), { kind: "adjustment", reverses: of.id });
  const list = historyItems({ rows: [undo(paid, 2000, 6), undo(added, -500, 5), paid, added], undone: [paid.id, added.id] });
  assert.deepEqual(list.map((x) => signedAmount("en", x)), ["+₪20", "−₪5", "−₪20", "+₪5"]);
  assert.deepEqual(list.map((x) => [x.undone, !!x.undoes, canUndo(x)]), [[false, true, false], [false, true, false], [true, false, false], [true, false, false]]);
  assert.deepEqual([canUndo(items[0]!), historyTotals(list)], [true, { added: [], paid: [] }]);
  assert.deepEqual(historyFacts("en", list[0]!, "Sami"), ["Payment undone", "for Nov 3, 2026, 09:00", "Sami"]);
  assert.deepEqual(historyFacts("en", historyItems({ rows: [undo(paid, 2000, 6)], undone: [paid.id] })[0]!), ["Payment undone"], "the entry itself is still on its way");
  const only = (f: Partial<HistoryFilter>) => filterHistory(list, { ...everything, ...f }).map((x) => list.indexOf(x)).join();
  assert.deepEqual([only({ kind: "payment" }), only({ kind: "charge" }), only({ query: "20" })], ["0,2", "1,3", "0,2"]);
  assert.deepEqual([only({ more: { ...NO_MORE, state: "undone" } }), only({ more: { ...NO_MORE, state: "valid" } })], ["0,1,2,3", ""]);
  const csv = historyToCsv("en", list, {}).split("\r\n");
  assert.match(csv[1]!, /,Payment undone,20\.00,ILS,/);
  assert.match(csv[2]!, /,Added amount undone,-5\.00,ILS,/);
  assert.match(historyToText("en", list).split("\n")[0]!, /\+₪20 {2}Payment undone$/);
});

test("the first and the last day both count", () => {
  assert.deepEqual([["2026-12-21", null], ["2026-12-21", "2026-12-21"], [null, "2026-12-21"], ["2026-12-01", "2026-12-20"]].map(([from, to]) => find({ days: { from: from!, to: to! } })), ["1,2,3", "3", "3,4", ""]);
});

test("totals are per currency and leave out what was undone", () => {
  assert.deepEqual(historyTotals(items), { added: [{ currency: "ILS", amount: 5000 }], paid: [{ currency: "ILS", amount: 10000 }, { currency: "USD", amount: 700 }] });
});

test("while a long history still arrives, only periods that are complete count as complete", () => {
  const part = { rows, undone: [], complete: false };
  assert.deepEqual([{ from: null, to: null }, { from: "2026-11-03", to: null }, { from: "2026-11-04", to: null }].map((d) => historyReaches(part, d)), [false, false, true]);
  assert.equal(historyReaches({ ...part, complete: true }, { from: null, to: null }), true);
});

test("days are the person's own days", () => {
  assert.deepEqual(historyDays(items).map((d) => [d.day, d.items.length]), [["2026-12-22", 2], ["2026-12-21", 1], ["2026-11-03", 1]]);
  const now = new Date(2026, 11, 22, 1, 30);
  assert.deepEqual(["2026-12-22", "2026-12-21", "2026-12-20", "2025-12-31"].map((d) => dayTitle("en", d, now)), ["Today", "Yesterday", "Sunday, December 20", "Wednesday, December 31, 2025"]);
});

test("periods, also across a new year", () => {
  const now = new Date(2027, 0, 3, 12), none = { from: null, to: null };
  assert.deepEqual(periodDays("today", none, now), { from: "2027-01-03", to: null });
  assert.deepEqual(periodDays("week", none, now), { from: "2026-12-28", to: null });
  assert.deepEqual(periodDays("month", none, now), { from: "2027-01-01", to: null });
  assert.deepEqual(periodDays("last", none, now), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(periodDays("all", { from: "2026-02-01", to: null }, now), none);
  assert.deepEqual(periodDays("pick", { from: "2026-02-28", to: "2026-02-01" }, now), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(periodDays("pick", { from: "2026-02-01", to: null }, now), { from: "2026-02-01", to: null });
});

test("the small print says what it was, how it was paid, for what and by whom", () => {
  const one = (...a: Parameters<typeof entry>) => historyItems({ rows: [entry(...a)], undone: [] })[0]!;
  assert.deepEqual(historyFacts("en", items[0]!), ["Payment", "Cash"]);
  assert.deepEqual(historyFacts("en", items[1]!, "Sami"), ["Debt added", "خبز وحليب", "Sami"]);
  assert.deepEqual(historyFacts("en", items[2]!), ["Payment", "cheque"]);
  assert.deepEqual([signedAmount("en", items[0]!), signedAmount("en", items[1]!)], ["−₪100", "+₪50"]);
  // Without a note of its own, a debt says what it was for.
  assert.deepEqual(historyFacts("en", one(ahmad, "charge", 100, at(2026, 12, 1))), ["Debt added", "بقالة"]);
  assert.equal(historyTime("en", items[0]!), "20:03");
  // Written down two days later: the hour of the day itself is not known.
  const later = one(ahmad, "payment", 100, at(2026, 12, 1, 12), { recorded_at: at(2026, 12, 3, 18, 30) });
  assert.equal(historyTime("en", later), "");
  assert.match(historyFacts("en", later).at(-1)!, /^recorded .*18:30$/);
});

test("for Excel and as a message", () => {
  const csv = historyToCsv("en", items, { u1: "Sami" }).split("\r\n");
  assert.equal(csv.length, 5);
  assert.match(csv[0]!, /Date,Customer,Phone,Type,Amount,Currency,Payment method,Note,Recorded by,Status$/);
  assert.match(csv[1]!, /أحمد منصور,050-123 4567,Payment,-100\.00,ILS,Cash,,Sami,$/);
  assert.match(csv[4]!, /,-20\.00,ILS,Cash,,Sami,Undone$/);
  assert.ok(!historyToCsv("en", items, {}).includes("Recorded by"), "alone in the account: no such column");
  assert.match(historyToText("en", items).split("\n")[1]!, /أحمد منصور {2}\+₪50 {2}خبز وحليب$/);
  assert.equal(historyToText("en", items, 2).split("\n")[2], "… 4 transactions");
});

test("the finer filters, alone and together", () => {
  const more = (m: Partial<typeof NO_MORE>) => find({ more: { ...NO_MORE, ...m } });
  assert.deepEqual([more({}), more({ contact: "c1" }), more({ method: "cash" }), more({ method: "other" }), more({ currency: "USD" }), more({ by: "u1" }), more({ by: "u2" })], ["1,2,3,4", "1,2,4", "1,4", "3", "3", "1,2,3,4", ""]);
  assert.deepEqual([more({ state: "undone" }), more({ state: "valid" }), more({ min: "20" }), more({ max: "٢٠" }), more({ min: "20", max: "50" }), more({ min: "x" })], ["4", "1,2,3", "1,2,4", "3,4", "2,4", "1,2,3,4"]);
  assert.equal(more({ contact: "c1", method: "cash", state: "valid" }), "1");
  assert.equal(countMore({ ...NO_MORE, min: "5", state: "valid", max: " " }), 2);
});

test("only what occurs can be chosen, and amounts sort inside their currency", () => {
  const c = historyChoices(items);
  assert.deepEqual([c.contacts.map((x) => x.id).sort(), c.methods, c.by, c.currencies], [["c1", "c2"], ["cash", "other"], ["u1"], ["ILS", "USD"]]);
  const order = (s: Parameters<typeof sortHistory>[1]) => sortHistory(items, s).map((x) => x.id.slice(1)).join();
  assert.deepEqual([order("newest"), order("oldest"), order("largest"), order("smallest")], ["1,2,3,4", "4,3,2,1", "1,2,4,3", "4,2,1,3"]);
  assert.deepEqual([periodDays("yesterday", { from: null, to: null }, new Date(2027, 0, 1)), periodDays("year", { from: null, to: null }, new Date(2027, 4, 1))], [{ from: "2026-12-31", to: "2026-12-31" }, { from: "2027-01-01", to: null }]);
});

test("the message to send has a title and totals, and goes to the customer when one is chosen", () => {
  const title = historyTitle("en", "Shop", "pick", { from: "2026-12-01", to: null }, "Zoë");
  assert.equal(title, "Zoë: statement from Shop · Dec 1, 2026 – …");
  const lines = historyMessage("en", title, items).split("\n");
  assert.deepEqual([lines.length, lines.at(-2), lines.at(-1)], [7, "Debts added: ₪50", "Payments: ₪100 · $7"]);
  assert.match(historyWhatsapp("en", "T", items, "050-1234567"), /^https:\/\/wa\.me\/972501234567\?text=T%0A/);
  assert.match(historyWhatsapp("en", "T", items), /^https:\/\/wa\.me\/\?text=T%0A/);
});
