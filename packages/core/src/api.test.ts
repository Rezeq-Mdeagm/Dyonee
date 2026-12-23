import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { asSaveError, isOffline } from "./net.ts";
import { addCharge, adminListUsers, authErrorText, dayBefore, daysAgo, fetchAll, isRealDate, listAllDebts, listHistory, localIsoDate, momentOf, recordPayment, respondInvite, summarize, trashDaysLeft } from "./api.ts";
import { monthlySeries } from "./insights.ts";

/** A database that answers rpc() calls from a list and remembers what it was asked. */
function fake(answers: { data?: unknown; error?: { message: string; code?: string } | null }[]) {
  const asked: { fn: string; args: Record<string, unknown> }[] = [];
  const db = { rpc: async (fn: string, args: Record<string, unknown>) => { asked.push({ fn, args }); const a = answers.shift()!; return { data: a.data ?? null, error: a.error ?? null }; } };
  return { db: db as unknown as SupabaseClient, asked };
}

test("a list longer than 1,000 rows is fetched to the end", async () => {
  const table = Array.from({ length: 2300 }, (_, i) => i);
  const parts: [number, number][] = [];
  const rows = await fetchAll<number>(async (from, to) => { parts.push([from, to]); return { data: table.slice(from, to + 1), error: null }; });
  assert.deepEqual(rows, table);
  assert.deepEqual(parts, [[0, 999], [1000, 1999], [2000, 2999]]);
  assert.deepEqual(await fetchAll(async () => ({ data: [], error: null })), []);
});

test("the admin sees every user, not only the first 1,000", async () => {
  const users = Array.from({ length: 1001 }, (_, id) => ({ id }));
  const db = { rpc: () => ({ range: async (from: number, to: number) => ({ data: users.slice(from, to + 1), error: null }) }) } as unknown as SupabaseClient;
  assert.equal((await adminListUsers(db)).length, 1001);
});

test("a failing part fails the whole list, instead of showing half of it", async () => {
  await assert.rejects(fetchAll(async (from) => (from ? { data: null, error: { message: "TypeError: Failed to fetch" } } : { data: Array(1000).fill(0), error: null })), /common.offline/);
});

test("the debts list pages through a fixed order", async () => {
  const calls: string[] = [];
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "neq", "order"]) q[m] = (...a: unknown[]) => { calls.push(`${m}:${a[0]}`); return q; };
  q.range = async () => ({ data: [], error: null });
  await listAllDebts({ from: () => q } as unknown as SupabaseClient, "a");
  assert.deepEqual(calls.filter((x) => x.startsWith("order")), ["order:created_at", "order:id"], "without a tie-breaker two pages could repeat or skip a row");
});

test("the history of all customers comes in parts, and never before it is known which entries were undone", async () => {
  const entries = Array.from({ length: 1200 }, (_, i) => ({ id: `e${i}` })), asked: string[] = [];
  let answerUndos = () => {};
  const db = { from: () => {
    const q: Record<string, unknown> = {}; let undos = false;
    for (const m of ["select", "eq", "is", "not", "order"]) q[m] = (...a: unknown[]) => { if (m === "not") undos = true; else if (m !== "select") asked.push(`${m}:${a.join()}`); return q; };
    q.range = (from: number, to: number) => undos ? new Promise((done) => { answerUndos = () => done({ data: [{ id: "u", reverses: "e1" }], error: null }); }) : Promise.resolve({ data: entries.slice(from, to + 1), error: null });
    return q;
  } } as unknown as SupabaseClient;
  const parts: [number, string[], boolean][] = [];
  const all = listHistory(db, "a", (p) => parts.push([p.rows.length, p.undone, p.complete]));
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(parts, [], "the first 1,000 wait for the undone ones");
  answerUndos();
  assert.deepEqual(await all.then((h) => [h.rows.length, h.undone, h.complete]), [1200, ["e1"], true]);
  assert.deepEqual(parts, [[1000, ["e1"], false]]);
  assert.ok(asked.includes("eq:debt.account_id,a"), "only this account");
  assert.deepEqual(asked.filter((x) => /^order:(occurred_at|id)/.test(x)).slice(-2), ["order:occurred_at,[object Object]", "order:id"], "a fixed order, so parts neither repeat nor skip a row");
});

test("a save carries its key; an older database is asked again without it", async () => {
  const ok = fake([{ data: 500 }]);
  assert.equal(await recordPayment(ok.db, "d", 100, "cash", undefined, undefined, { key: "k" }), 500);
  assert.deepEqual([ok.asked[0]!.args.p_key, ok.asked[0]!.args.p_at], ["k", null]);
  const old = fake([{ error: { message: "Could not find the function", code: "PGRST202" } }, { data: 700 }]);
  assert.equal(await addCharge(old.db, "d", 200), 700);
  assert.ok(!("p_key" in old.asked[1]!.args));
  // but never with the wrong date
  const dated = fake([{ error: { message: "Could not find the function", code: "PGRST202" } }]);
  await assert.rejects(addCharge(dated.db, "d", 200, undefined, { at: "2026-12-01T10:00:00Z" }), /common.needsUpdate/);
  assert.equal(dated.asked.length, 1);
});

test("a lost answer is not sent again by itself", async () => {
  const { db, asked } = fake([{ error: { message: "TypeError: Failed to fetch" } }]);
  await assert.rejects(recordPayment(db, "d", 100), /common.offline/);
  assert.equal(asked.length, 1);
});

test("accepting an invite with the wrong code says so", async () => {
  await assert.rejects(respondInvite(fake([{ data: null }]).db, "i", true, "x"), /inv.wrongCode/);
  await assert.rejects(respondInvite(fake([{ data: null }]).db, "i", false, "x"), /inv.wrongCode/, "declining with a wrong code too");
  assert.equal(await respondInvite(fake([{ data: null }]).db, "i", false), null, "an older database answers a plain decline with nothing");
  assert.equal(await respondInvite(fake([{ data: "acc" }]).db, "i", true), "acc");
});

test("what counts as no internet", () => {
  for (const m of ["TypeError: Failed to fetch", "Network request failed", "TypeError: Load failed", "The network connection was lost.", "The request timed out."]) assert.ok(isOffline(m), m);
  for (const m of ["canceling statement due to statement timeout", "not allowed", "common.nameRequired"]) assert.ok(!isOffline(m), m);
});

test("a lost answer to a money save says that trying again is safe", () => {
  assert.equal(asSaveError(new Error("common.offline")).message, "common.offlineSave");
  assert.equal(asSaveError(new TypeError("Failed to fetch")).message, "common.offlineSave");
  assert.equal(asSaveError(new Error("common.invalidAmount")).message, "common.invalidAmount");
});

test("a customer who owes nothing isn't counted as late", () => {
  const today = new Date(2026, 11, 22);
  assert.deepEqual(summarize([{ balance: 0, due_date: "2026-12-01", status: "open" }, { balance: 500, due_date: "2026-12-01", status: "open" }], today), { total: 500, overdue: 500, overdueCount: 1, open: 2 });
});

test("months follow the person's clock, and undone entries are in none of them", () => {
  const tz = process.env.TZ;
  process.env.TZ = "Asia/Jerusalem";
  try {
    const newYear = new Date("2026-12-31T23:30:00Z"); // half past one on 1 January in Israel
    const s = monthlySeries([
      { id: "a", kind: "payment", amount: 5000, occurred_at: "2026-12-31T23:15:00Z" },
      { id: "b", kind: "payment", amount: 40000, occurred_at: "2026-12-10T10:00:00Z" },
      { id: "c", kind: "adjustment", amount: 40000, occurred_at: "2026-12-31T23:20:00Z", reverses: "b" },
      { id: "d", kind: "adjustment", amount: 900, occurred_at: "2026-12-31T23:20:00Z", reverses: "older-than-the-chart" },
    ], 2, newYear);
    assert.deepEqual(s, [{ month: "2026-12", added: 0, collected: 0 }, { month: "2027-01", added: 0, collected: 5000 }]);
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

test("the trash counts down from 30 days", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  assert.equal(trashDaysLeft("2026-12-22T11:59:00Z", now), 30);
  assert.equal(trashDaysLeft("2026-11-23T12:00:00Z", now), 1);
  assert.equal(trashDaysLeft("2026-10-01T00:00:00Z", now), 0);
});

test("the day a payment happened: today is left to the database, an earlier day is saved as its noon", () => {
  const now = new Date(2026, 11, 22, 9, 30);
  assert.equal(momentOf("2026-12-22", now), null);
  const at = new Date(momentOf("2026-12-20", now)!);
  assert.equal(localIsoDate(at), "2026-12-20");
  assert.equal(at.getHours(), 12);
  assert.throws(() => momentOf("2026-12-23", now), /tx\.badDate/, "tomorrow hasn't happened");
  assert.throws(() => momentOf("1999-12-31", now), /tx\.badDate/);
  for (const bad of ["2026-02-31", "2026-13-01", "2026-1-5", "20-12-2026", "", "yesterday"]) assert.throws(() => momentOf(bad, now), /common\.invalidDate/, bad);
});

test("days are calendar days, also across months, years and the clock change", () => {
  assert.equal(dayBefore("2026-03-01"), "2026-02-28");
  assert.equal(dayBefore("2028-03-01"), "2028-02-29");
  assert.equal(dayBefore("2027-01-01"), "2026-12-31");
  assert.ok(isRealDate("2028-02-29") && !isRealDate("2027-02-29"));
  const now = new Date(2026, 11, 22, 0, 5);
  assert.equal(daysAgo(new Date(2026, 11, 21, 23, 55).toISOString(), now), 1, "ten minutes ago, but yesterday");
  assert.equal(daysAgo(new Date(2026, 11, 22, 0, 1).toISOString(), now), 0);
  assert.equal(daysAgo(new Date(2026, 9, 22, 12).toISOString(), now), 61, "summer time ended in between");
});

test("sign-in problems are explained, and text from a link is never repeated", (c) => {
  c.mock.method(console, "error", () => null);
  assert.equal(authErrorText("en", new Error("Invalid login credentials")), "Wrong email or password. Try again, or tap \"Forgot password?\".");
  assert.match(authErrorText("en", "Password is known to be weak and easy to guess, please choose a different one."), /data leaks/);
  assert.match(authErrorText("en", new TypeError("Failed to fetch")), /No internet/);
  assert.equal(authErrorText("en", "Your account is locked. Call 050-1234567"), "Something went wrong. Please try again.");
});
