import { test } from "node:test";
import assert from "node:assert/strict";
import { addDebt, createDatabase, migrations, newUser, shopWithDebt } from "./db.mjs";

test("upgrading a database that is in use changes no balance, status, date or entry", async () => {
  const db = await createDatabase({ upTo: "0022" });
  try {
    const owner = await newUser(db);
    const { account, debt } = await shopWithDebt(owner, 12345, { p_due_date: "2026-01-31", p_repeat_day: 31, p_remind_days: 3 });
    await owner.rpc("record_payment", { p_debt_id: debt, p_amount: 2345 });
    const paid = await addDebt(owner, account, { p_contact_name: "Paid", p_amount: 700, p_currency: "USD" });
    await owner.rpc("record_payment", { p_debt_id: paid, p_amount: 900 });
    await addDebt(owner, account, { p_contact_name: "Nothing yet", p_amount: 0 });
    const [first] = await db.sql(`select id from transactions where debt_id = $1 and kind = 'payment'`, [debt]);
    await owner.rpc("undo_transaction", { p_tx_id: first.id });
    await owner.rpc("invite_member", { p_account_id: account, p_email: "waiting@example.com", p_role: "viewer" });
    const snapshot = async () => ({
      debts: await db.sql(`select id, contact_id, title, currency, status, due_date::text, repeat_day, remind_days, balance from debt_balances order by id`),
      entries: await db.sql(`select id, debt_id, kind, amount, method, note, occurred_at, reverses, created_by from transactions order by id`),
      people: await db.sql(`select account_id, user_id, role::text from account_members order by 1, 2`),
      contacts: await db.sql(`select id, name, phone, email from contacts order by id`),
    });
    const before = await snapshot();
    await db.apply(migrations().filter((m) => m.name.slice(0, 4) > "0022"));
    assert.deepEqual(await snapshot(), before);
    assert.equal((await db.sql(`select count(*) as n from transactions where recorded_at <> occurred_at`))[0].n, 0);
    assert.match((await db.sql(`select code from account_invites`))[0].code, /^[A-Z2-9]{8}$/);
    assert.equal((await owner.sql(`select count(*) as n from debt_balances`))[0].n, 3, "and the owner still sees everything");
    assert.equal(await owner.rpc("record_payment", { p_debt_id: debt, p_amount: 345 }), 12000);
  } finally { await db.drop(); }
});
