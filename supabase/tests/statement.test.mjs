import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { asRole, createDatabase, debtRow, newUser, shopWithDebt } from "./db.mjs";

let db, owner, visitor;
before(async () => { db = await createDatabase(); owner = await newUser(db, "owner@example.com"); visitor = asRole(db, "anon"); });
after(() => db.drop());
const see = async (token) => (await visitor.sql(`select public_statement($1) as s`, [token]))[0].s;
async function shopWithLink() {
  const { account, debt } = await shopWithDebt(owner, 9000);
  const contact = (await debtRow(db, debt)).contact_id;
  return { account, debt, contact, token: await owner.rpc("statement_link", { p_contact_id: contact, p_create: true }) };
}

test("whoever has the link sees this customer's balance and entries, and nothing else", async () => {
  const { debt, token } = await shopWithLink();
  await owner.rpc("record_payment", { p_debt_id: debt, p_amount: 2500 });
  const s = await see(token);
  assert.deepEqual([s.debts.length, s.debts[0].balance, s.debts[0].entries.map((e) => [e.kind, e.amount])], [1, 6500, [["payment", 2500], ["charge", 9000]]]);
  assert.deepEqual(Object.keys(s).sort(), ["account", "customer", "debts"], "no phone, email or photo");
  assert.equal(await see("0".repeat(32)), null);
  await assert.rejects(visitor.sql(`select * from statement_links`), /permission denied/);
});

test("the link rests while the customer is in the trash, and works again when they are back", async () => {
  const { contact, token } = await shopWithLink();
  await owner.rpc("trash_contact", { p_contact_id: contact });
  assert.equal(await see(token), null);
  await owner.rpc("restore_contact", { p_contact_id: contact });
  assert.equal((await see(token)).debts[0].balance, 9000);
});

test("turned off means off; only people who may edit can make or stop a link", async () => {
  const { account, contact, token } = await shopWithLink();
  const viewer = await newUser(db), stranger = await newUser(db);
  await db.sql(`insert into account_members values ($1, $2, 'viewer')`, [account, viewer.id]);
  assert.equal(await viewer.rpc("statement_link", { p_contact_id: contact }), token, "looking is fine");
  await assert.rejects(viewer.rpc("stop_statement_link", { p_contact_id: contact }), /not allowed/);
  await assert.rejects(stranger.rpc("statement_link", { p_contact_id: contact }), /not allowed/);
  await owner.rpc("stop_statement_link", { p_contact_id: contact });
  assert.equal(await see(token), null);
  assert.notEqual(await owner.rpc("statement_link", { p_contact_id: contact, p_create: true }), token, "a new link has a new address");
});
