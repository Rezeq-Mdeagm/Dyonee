// The daily reminder function, with an invented database and an invented Expo in place of the real ones.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stripTypeScriptTypes } from "node:module";

const dir = mkdtempSync(join(tmpdir(), "dyonee-notify-"));
after(() => rmSync(dir, { recursive: true, force: true }));

let tables, photos, removed, expo, asked, serve;
/** Enough of the Supabase client for this function: filters, parts of at most 1,000 rows, insert and delete. */
globalThis.__createClient = () => ({
  rpc: async (fn, args) => ({ data: fn === "cron_secret_matches" ? args.p_secret === "right" : photos, error: null }),
  storage: { from: () => ({ remove: async (names) => { removed.push(...names); return { error: null }; } }) },
  from(table) {
    const tests = []; let range = [0, 999], action = "select";
    const q = {
      select: () => q, order: () => q,
      eq: (k, v) => (tests.push((r) => r[k] === v), q), gt: (k, v) => (tests.push((r) => r[k] > v), q), gte: (k, v) => (tests.push((r) => r[k] >= v), q), lte: (k, v) => (tests.push((r) => r[k] <= v), q),
      not: (k) => (tests.push((r) => r[k] !== null), q), in: (k, list) => (tests.push((r) => list.includes(r[k])), q),
      range: (a, b) => { range = [a, b]; return q; }, delete: () => { action = "delete"; return q; },
      insert: async (rows) => { tables[table].push(...rows); return { error: null }; },
      then(ok, no) {
        const hit = tables[table].filter((r) => tests.every((t) => t(r)));
        if (action === "delete") { tables[table] = tables[table].filter((r) => !hit.includes(r)); return Promise.resolve({ error: null }).then(ok, no); }
        return Promise.resolve({ data: hit.slice(range[0], Math.min(range[1] + 1, range[0] + 1000)), error: null }).then(ok, no);
      },
    };
    return q;
  },
});
globalThis.Deno = { env: { get: () => "x" }, serve: (fn) => { serve = fn; } };
const source = readFileSync(new URL("../functions/daily-notify/index.ts", import.meta.url), "utf8")
  .replace(/^import \{ createClient \}.*$/m, "const createClient = globalThis.__createClient;");
writeFileSync(join(dir, "fn.mjs"), stripTypeScriptTypes(source));
await import(join(dir, "fn.mjs"));

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const inDays = (n) => { const d = new Date(today + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const debt = (id, days, over = {}) => ({ id, account_id: "shop", status: "open", due_date: inDays(days), remind_days: days, balance: 12000, currency: "ILS", contact: { name: "سارة" }, ...over });
function setUp({ debts, devices = [{ id: 1, user_id: "owner", push_token: "phone-1", locale: "en" }], reminders = [], answer = (m) => m.map(() => ({ status: "ok" })) }) {
  tables = { debt_balances: debts, account_members: [{ account_id: "shop", user_id: "owner" }], devices, reminders }; photos = []; removed = []; asked = []; expo = answer;
}
globalThis.fetch = async (url, init) => { const m = JSON.parse(init.body); asked.push(m); const a = expo(m); return Array.isArray(a) ? Response.json({ data: a }) : new Response("busy", { status: a }); };
const run = async (secret = "right") => { const res = await serve(new Request("http://x", { method: "POST", headers: { "x-cron-secret": secret } })); return res.status === 200 ? res.json() : res.status; };

test("only the daily job may start it", async () => {
  setUp({ debts: [debt("a", 1)] });
  assert.equal(await run("wrong"), 403);
  assert.equal(asked.length, 0);
});

test("a reminder is sent on its day, once, in the phone's language", async () => {
  setUp({ debts: [debt("a", 1), debt("b", 3, { remind_days: 2 }), debt("c", 0, { balance: 0 }), debt("d", 2, { status: "paid" })], devices: [{ id: 1, user_id: "owner", push_token: "p1", locale: "ar" }, { id: 2, user_id: "someone else", push_token: "p2", locale: "en" }] });
  assert.deepEqual(await run(), { reminders: 1, sent: 1, failed: 0, photosRemoved: 0 });
  assert.equal(asked[0].length, 1);
  assert.equal(asked[0][0].title, "سارة: دفعة مستحقة غداً");
  assert.deepEqual(asked[0][0].data, { debtId: "a" });
  assert.equal((await run()).sent, 0, "the second run of the day has nothing left to send");
  assert.equal(asked.length, 1);
});

test("Arabic says two days, 3-10 and 11 and more the way Arabic does", async () => {
  setUp({ debts: [debt("a", 2), debt("b", 7), debt("c", 14)], devices: [{ id: 1, user_id: "owner", push_token: "p1", locale: "ar" }] });
  await run();
  assert.deepEqual(asked[0].map((m) => m.title), ["سارة: دفعة مستحقة خلال يومين", "سارة: دفعة مستحقة خلال 7 أيام", "سارة: دفعة مستحقة خلال 14 يوماً"]);
});

test("a reminder that Expo refused or never got is not written down, so the next run sends it", async () => {
  setUp({ debts: [debt("a", 1)], answer: () => 503 });
  assert.deepEqual(await run(), { reminders: 0, sent: 0, failed: 1, photosRemoved: 0 });
  assert.equal(asked.length, 2, "tried twice");
  assert.equal(tables.reminders.length, 0);
  expo = (m) => m.map(() => ({ status: "ok" }));
  assert.equal((await run()).sent, 1);
  assert.equal(tables.reminders.length, 1);
});

test("a phone that no longer has the app is forgotten; the other phones still get theirs", async () => {
  setUp({
    debts: [debt("a", 1)], devices: [{ id: 1, user_id: "owner", push_token: "old", locale: "en" }, { id: 2, user_id: "owner", push_token: "new", locale: "en" }],
    answer: (m) => m.map((x) => (x.to === "old" ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } } : { status: "ok" })),
  });
  assert.deepEqual(await run(), { reminders: 1, sent: 1, failed: 1, photosRemoved: 0 });
  assert.deepEqual(tables.devices.map((d) => d.push_token), ["new"]);
});

test("nobody with the app: nothing is sent and nothing is claimed to be sent", async () => {
  setUp({ debts: [debt("a", 1)], devices: [] });
  assert.deepEqual(await run(), { reminders: 0, sent: 0, failed: 0, photosRemoved: 0 });
  assert.equal(tables.reminders.length, 0);
});

test("more than 1,000 debts are all looked at, 100 messages at a time", async () => {
  setUp({ debts: Array.from({ length: 2150 }, (_, i) => debt(`d${i}`, i % 2 ? 1 : 5, i % 2 ? {} : { remind_days: 1 })) });
  const r = await run();
  assert.equal(r.reminders, 1075);
  assert.equal(asked.length, 11);
  assert.ok(asked.every((m) => m.length <= 100));
});

test("photo files without a customer are removed", async () => {
  setUp({ debts: [] });
  photos = Array.from({ length: 150 }, (_, i) => `shop/${i}.jpg`);
  assert.equal((await run()).photosRemoved, 150);
  assert.equal(removed.length, 150);
});
