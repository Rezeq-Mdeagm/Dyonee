import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { addDebt, asRole, createDatabase, day, debtRow, newUser, shopWithDebt } from "./db.mjs";

let db, owner;
before(async () => { db = await createDatabase(); owner = await newUser(db); });
after(() => db.drop());
const entries = (debt) => db.sql(`select * from transactions where debt_id = $1 order by recorded_at, id`, [debt]);
const pay = (debt, amount, more = {}) => owner.rpc("record_payment", { p_debt_id: debt, p_amount: amount, ...more });
const charge = (debt, amount, more = {}) => owner.rpc("add_charge", { p_debt_id: debt, p_amount: amount, ...more });
const dayOfMonth = (iso) => Number(iso.slice(8));

test("partial payment, full payment, overpayment and undo keep balance and status right", async () => {
  const { debt } = await shopWithDebt(owner, 10000);
  assert.equal(await pay(debt, 2500), 7500);
  assert.deepEqual([(await debtRow(db, debt)).balance, (await debtRow(db, debt)).status], [7500, "open"]);
  assert.equal(await pay(debt, 7500), 0);
  assert.equal((await debtRow(db, debt)).status, "paid");
  assert.equal(await pay(debt, 1000), -1000); // kept as credit
  assert.equal((await debtRow(db, debt)).status, "paid");
  const last = (await entries(debt)).at(-1);
  assert.equal(await owner.rpc("undo_transaction", { p_tx_id: last.id }), 0);
  const second = (await entries(debt)).filter((e) => e.kind === "payment")[1];
  assert.equal(await owner.rpc("undo_transaction", { p_tx_id: second.id }), 7500);
  assert.equal((await debtRow(db, debt)).status, "open");
});

test("the same save sent twice is saved once", async () => {
  const { account, debt } = await shopWithDebt(owner, 10000);
  const key = randomUUID();
  assert.equal(await pay(debt, 3000, { p_key: key }), 7000);
  assert.equal(await pay(debt, 3000, { p_key: key }), 7000);
  const both = randomUUID();
  assert.deepEqual(await Promise.all([1, 2, 3].map(() => charge(debt, 500, { p_key: both }))), [7500, 7500, 7500]);
  assert.equal((await entries(debt)).length, 3);
  // a new debt, too: even when both arrive together
  const k = randomUUID();
  const ids = await Promise.all([1, 2, 3].map(() => addDebt(owner, account, { p_contact_name: "Once", p_key: k })));
  assert.deepEqual(new Set(ids), new Set([k]));
  assert.equal((await db.sql(`select count(*) as n from contacts where account_id = $1 and name = 'Once'`, [account]))[0].n, 1);
  // a key can't be used to reach an entry of another debt
  const { debt: other } = await shopWithDebt(owner);
  await assert.rejects(pay(other, 100, { p_key: key }), /not allowed/);
});

test("undo sent twice undoes once", async () => {
  const { debt } = await shopWithDebt(owner, 10000);
  await pay(debt, 4000);
  const p = (await entries(debt)).find((e) => e.kind === "payment");
  assert.deepEqual(await Promise.all([1, 2].map(() => owner.rpc("undo_transaction", { p_tx_id: p.id }))), [10000, 10000]);
  assert.equal((await entries(debt)).length, 3);
  await assert.rejects(owner.rpc("undo_transaction", { p_tx_id: (await entries(debt)).at(-1).id }), /undo_of_undo/);
});

test("two people paying at the same moment", async () => {
  const { debt } = await shopWithDebt(owner, 10000);
  const left = await Promise.all([6000, 4000].map((a) => pay(debt, a)));
  assert.equal(Math.min(...left), 0);
  const d = await debtRow(db, debt);
  assert.deepEqual([d.balance, d.status], [0, "paid"]);
});

test("a settled monthly tab that is used again is due on its next day, not overdue", async () => {
  const past = await day(db, -10);
  const { debt } = await shopWithDebt(owner, 50000, { p_due_date: past, p_repeat_day: dayOfMonth(past) });
  await pay(debt, 50000);
  await charge(debt, 2000);
  const d = await debtRow(db, debt);
  assert.equal(d.status, "open");
  assert.ok(d.due_date >= (await day(db)), `due ${d.due_date}`);
  assert.equal(dayOfMonth(d.due_date), dayOfMonth(past));
});

test("a settled one-time debt that is used again has no date; one still owed keeps its date", async () => {
  const { debt } = await shopWithDebt(owner, 5000, { p_due_date: await day(db, -20), p_remind_days: 2 });
  await charge(debt, 100);
  assert.equal((await debtRow(db, debt)).due_date, await day(db, -20));
  await pay(debt, 5100);
  await charge(debt, 700);
  assert.equal((await debtRow(db, debt)).due_date, null);
  // undoing that new amount brings the old date back
  await owner.rpc("undo_transaction", { p_tx_id: (await entries(debt)).at(-1).id });
  assert.equal((await debtRow(db, debt)).due_date, await day(db, -20));
});

test("a payment moves a monthly date one month, and undoing it moves it back", async () => {
  const today = await day(db);
  const { debt } = await shopWithDebt(owner, 50000, { p_due_date: today, p_repeat_day: dayOfMonth(today) });
  await pay(debt, 10000);
  const moved = (await debtRow(db, debt)).due_date;
  assert.ok(moved > today);
  await pay(debt, 5000);
  assert.equal((await debtRow(db, debt)).due_date, moved, "a second small payment doesn't jump another month");
  const [, first, second] = await entries(debt);
  await owner.rpc("undo_transaction", { p_tx_id: second.id });
  assert.equal((await debtRow(db, debt)).due_date, moved);
  await owner.rpc("undo_transaction", { p_tx_id: first.id });
  assert.equal((await debtRow(db, debt)).due_date, today);
});

test("undo leaves a due date alone when someone changed it since", async () => {
  const today = await day(db);
  const { debt } = await shopWithDebt(owner, 50000, { p_due_date: today, p_repeat_day: dayOfMonth(today) });
  await pay(debt, 10000);
  await owner.rpc("update_debt", { p_debt_id: debt, p_title: "", p_due_date: await day(db, 3), p_contact_name: "Yousef", p_contact_phone: "" });
  await owner.rpc("undo_transaction", { p_tx_id: (await entries(debt))[1].id });
  assert.equal((await debtRow(db, debt)).due_date, await day(db, 3));
});

test("day 31 falls on the last day of short months", async () => {
  const d = async (from, n) => (await db.sql(`select next_repeat_date($1, $2)::text as d`, [from, n]))[0].d;
  assert.equal(await d("2027-02-10", 31), "2027-02-28");
  assert.equal(await d("2028-02-10", 31), "2028-02-29");
  assert.equal(await d("2027-04-30", 31), "2027-04-30");
  assert.equal(await d("2027-12-15", 10), "2028-01-10");
});

test("an entry can carry the day it happened, within reason", async () => {
  const { debt } = await shopWithDebt(owner, 10000);
  const when = new Date(Date.now() - 5 * 86_400_000);
  await pay(debt, 100, { p_at: when.toISOString() });
  const e = (await entries(debt)).at(-1);
  assert.equal(e.occurred_at.getTime(), when.getTime());
  assert.ok(Date.now() - e.recorded_at.getTime() < 60_000, "when it was typed in stays visible");
  await assert.rejects(pay(debt, 100, { p_at: new Date(Date.now() + 3 * 86_400_000).toISOString() }), /tx.badDate/);
  await assert.rejects(pay(debt, 100, { p_at: "1990-01-01T00:00:00Z" }), /tx.badDate/);
});

test("amounts: nothing, negative and absurd are refused", async () => {
  const { account, debt } = await shopWithDebt(owner);
  for (const bad of [0, -5, 10_000_000_000, null]) {
    await assert.rejects(pay(debt, bad), /invalidAmount/);
    await assert.rejects(charge(debt, bad), /invalidAmount/);
  }
  await assert.rejects(addDebt(owner, account, { p_amount: -1 }), /invalidAmount/);
  await assert.rejects(addDebt(owner, account, { p_contact_name: "  " }), /nameRequired/);
  const zero = await addDebt(owner, account, { p_amount: 0, p_contact_name: "New customer" });
  assert.deepEqual([(await debtRow(db, zero)).balance, (await debtRow(db, zero)).status], [0, "open"]);
});

test("any mix of charges, payments and undos ends at the same balance as plain arithmetic", async () => {
  let seed = 42;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 6; round++) {
    const start = 100 + rnd(100000);
    const { debt } = await shopWithDebt(owner, start, round % 2 ? { p_due_date: await day(db, -rnd(60)), p_repeat_day: 1 + rnd(31) } : {});
    let expected = start;
    for (let i = 0; i < 25; i++) {
      const what = rnd(3);
      if (what === 2) {
        const all = await entries(debt);
        const undone = new Set(all.map((e) => e.reverses).filter(Boolean));
        const open = all.filter((e) => !e.reverses && !undone.has(e.id));
        if (!open.length) continue;
        const e = open[rnd(open.length)];
        expected += e.kind === "payment" ? e.amount : -e.amount;
        assert.equal(await owner.rpc("undo_transaction", { p_tx_id: e.id }), expected);
      } else {
        const amount = 1 + rnd(50000);
        expected += what ? -amount : amount;
        assert.equal(await (what ? pay : charge)(debt, amount), expected);
      }
      const d = await debtRow(db, debt);
      assert.deepEqual([d.balance, d.status], [expected, expected <= 0 ? "paid" : "open"]);
    }
  }
});

test("the calls of apps that are already installed still work", async () => {
  // Exactly the argument names the released website and Android app send.
  const account = await owner.rpc("create_account", { p_kind: "shop", p_name: "Old app", p_locale: "ar" });
  const debt = await owner.rpc("add_debt", {
    p_account_id: account, p_contact_name: "Old", p_contact_phone: null, p_direction: "owed_to_me", p_title: "", p_amount: 9000, p_due_date: null, p_contact_id: null,
    p_repeat_day: null, p_remind_days: null, p_contact_email: null, p_currency: "ILS",
  });
  assert.equal(await owner.rpc("record_payment", { p_debt_id: debt, p_amount: 1000, p_method: "other", p_note: null, p_method_detail: "cheque" }), 8000);
  assert.equal(await owner.rpc("add_charge", { p_debt_id: debt, p_amount: 500, p_note: null }), 8500);
  await owner.rpc("update_debt", { p_debt_id: debt, p_title: "x", p_due_date: null, p_contact_name: "Old", p_contact_phone: "", p_repeat_day: null, p_remind_days: null, p_contact_email: null, p_currency: null });
  assert.deepEqual(await owner.rpc("my_invites"), []);
  const service = asRole(db, "service_role");
  assert.equal((await service.sql(`select balance from debt_balances where id = $1`, [debt]))[0].balance, 8500);
});
