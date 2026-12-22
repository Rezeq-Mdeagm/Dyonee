import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { addDebt, createDatabase, debtRow, newUser, shopWithDebt } from "./db.mjs";

let db, owner, staff;
before(async () => { db = await createDatabase(); owner = await newUser(db, "owner@example.com"); staff = await newUser(db, "staff@example.com"); });
after(() => db.drop());
async function shop() {
  const s = await shopWithDebt(owner, 10000);
  await db.sql(`insert into account_members values ($1, $2, 'staff')`, [s.account, staff.id]);
  const contact = (await debtRow(db, s.debt)).contact_id;
  const second = await addDebt(owner, s.account, { p_contact_id: contact, p_amount: 500, p_title: "second" });
  return { ...s, contact, second };
}
const trash = (who, account) => who.rpc("list_trash", { p_account_id: account });
const visible = async (account) => (await owner.sql(`select id from debt_balances where account_id = $1`, [account])).map((d) => d.id).sort();

test("a deleted debt leaves every list and comes back whole", async () => {
  const { account, debt, second } = await shop();
  await staff.rpc("record_payment", { p_debt_id: debt, p_amount: 4000 });
  await staff.rpc("trash_debt", { p_debt_id: debt });
  assert.deepEqual(await visible(account), [second]);
  assert.equal((await owner.sql(`select count(*) as n from transactions where debt_id = $1`, [debt]))[0].n, 0, "its entries are out of the charts too");
  for (const f of ["record_payment", "add_charge"]) await assert.rejects(owner.rpc(f, { p_debt_id: debt, p_amount: 1 }), /debt.inTrash/);
  const [row] = await trash(owner, account);
  assert.deepEqual([row.kind, row.id, row.balance, row.deleted_by], ["debt", debt, 6000, "staff@example.com"]);
  await owner.rpc("restore_debt", { p_debt_id: debt });
  assert.equal((await debtRow(db, debt)).balance, 6000);
  assert.deepEqual(await trash(owner, account), []);
});

test("a deleted customer comes back with the debts that went with them, not with ones deleted before", async () => {
  const { account, debt, second, contact } = await shop();
  await owner.rpc("trash_debt", { p_debt_id: second });
  await owner.rpc("trash_contact", { p_contact_id: contact });
  assert.deepEqual(await visible(account), []);
  assert.deepEqual((await trash(owner, account)).map((r) => [r.kind, r.debts]), [["customer", 1], ["debt", 1]]);
  await assert.rejects(addDebt(owner, account, { p_contact_id: contact }), /contact not in this account/);
  await owner.rpc("restore_contact", { p_contact_id: contact });
  assert.deepEqual(await visible(account), [debt]);
  await owner.rpc("restore_debt", { p_debt_id: second });
  assert.deepEqual(await visible(account), [debt, second].sort());
});

test("bringing back one debt brings back its customer", async () => {
  const { account, debt, contact } = await shop();
  await owner.rpc("trash_contact", { p_contact_id: contact });
  await owner.rpc("restore_debt", { p_debt_id: debt });
  assert.deepEqual(await visible(account), [debt]);
  assert.equal((await owner.sql(`select count(*) as n from contacts where id = $1`, [contact]))[0].n, 1);
});

test("apps that are already installed delete rows directly: that goes to the trash too", async () => {
  const { account, debt, contact } = await shop();
  await staff.sql(`delete from debts where id = $1`, [debt]);
  assert.equal((await trash(owner, account)).length, 1);
  await staff.sql(`delete from contacts where id = $1`, [contact]);
  assert.deepEqual(await visible(account), []);
  assert.equal((await db.sql(`select count(*) as n from transactions where debt_id = $1`, [debt]))[0].n, 1, "nothing is lost");
  const viewer = await newUser(db);
  await db.sql(`insert into account_members values ($1, $2, 'viewer')`, [account, viewer.id]);
  await viewer.sql(`delete from debts where id = $1`, [debt]); // matches nothing they may delete
});

test("after 30 days it is really gone, sooner only when the owner empties the trash", async () => {
  const { account, debt, contact, second } = await shop();
  await owner.rpc("trash_debt", { p_debt_id: second });
  await db.sql(`update debts set deleted_at = now() - interval '29 days' where id = $1`, [second]);
  await db.sql(`select private.purge_old_trash()`);
  assert.equal((await db.sql(`select count(*) as n from debts where id = $1`, [second]))[0].n, 1);
  await db.sql(`update debts set deleted_at = now() - interval '31 days' where id = $1`, [second]);
  await db.sql(`select private.purge_old_trash()`);
  assert.equal((await db.sql(`select count(*) as n from debts where id = $1`, [second]))[0].n, 0);
  assert.equal((await debtRow(db, debt)).balance, 10000, "the rest is untouched");
  await owner.rpc("trash_contact", { p_contact_id: contact });
  assert.equal(await owner.rpc("empty_trash", { p_account_id: account }), 1);
  assert.equal((await db.sql(`select count(*) as n from contacts where id = $1`, [contact]))[0].n, 0);
  assert.equal((await db.sql(`select count(*) as n from debts where contact_id = $1`, [contact]))[0].n, 0);
});

test("removing a whole account still removes everything", async () => {
  const { account, debt } = await shop();
  await assert.rejects(staff.rpc("delete_account", { p_account_id: account }), /not allowed/);
  await owner.rpc("delete_account", { p_account_id: account });
  for (const [t, c] of [["accounts", "id"], ["debts", "account_id"], ["contacts", "account_id"], ["activity", "account_id"], ["account_members", "account_id"]]) assert.equal((await db.sql(`select count(*) as n from ${t} where ${c} = $1`, [account]))[0].n, 0, t);
  assert.equal((await db.sql(`select count(*) as n from transactions where debt_id = $1`, [debt]))[0].n, 0);
});

test("activity shows who did what, newest first, and keeps lines about things that are gone", async () => {
  const { account, debt, contact } = await shop();
  await staff.rpc("record_payment", { p_debt_id: debt, p_amount: 2500, p_method: "bit", p_note: "at the counter", p_at: new Date(Date.now() - 3 * 86_400_000).toISOString() });
  const [tx] = await db.sql(`select id from transactions where debt_id = $1 and kind = 'payment'`, [debt]);
  await owner.rpc("undo_transaction", { p_tx_id: tx.id });
  await staff.rpc("update_debt", { p_debt_id: debt, p_title: "", p_due_date: null, p_contact_name: "Yousef K.", p_contact_phone: "0501234567", p_currency: "USD" });
  await staff.rpc("update_debt", { p_debt_id: debt, p_title: "", p_due_date: null, p_contact_name: "Yousef K.", p_contact_phone: "0501234567", p_currency: "USD" }); // nothing changed: no line
  await staff.rpc("trash_contact", { p_contact_id: contact });
  await db.sql(`update account_members set role = 'viewer' where account_id = $1 and user_id = $2`, [account, staff.id]);
  const list = await owner.rpc("account_activity", { p_account_id: account });
  assert.deepEqual(list.map((a) => [a.action, a.who]), [
    ["role", null], ["customer_deleted", "staff@example.com"], ["edited", "staff@example.com"], ["undo", "owner@example.com"], ["payment", "staff@example.com"],
    ["charge", "owner@example.com"], ["joined", null], ["charge", "owner@example.com"]].filter(Boolean));
  const edited = list.find((a) => a.action === "edited");
  assert.deepEqual([edited.details.fields, edited.details.oldName, edited.details.newCurrency], [["name", "currency"], "Yousef", "USD"]);
  const payment = list.find((a) => a.action === "payment");
  assert.deepEqual([payment.amount, payment.details.method, payment.details.note, payment.is_me, payment.debt_id], [2500, "bit", "at the counter", false, null]);
  assert.ok(payment.details.on, "a payment written down later says which day it was");
  assert.equal((await owner.rpc("account_activity", { p_account_id: account, p_before: list[2].at, p_limit: 2 })).length, 2);
});

test("paging through the activity skips nothing, also when many entries were saved in one go", async () => {
  const { account, debt } = await shop();
  await db.sql(`insert into transactions (debt_id, kind, amount, created_by) select $1, 'charge', 100 + g, $2 from generate_series(1, 70) g`, [debt, owner.id]); // one moment
  await db.sql(`insert into transactions (debt_id, kind, amount, created_by, recorded_at) select $1, 'charge', 1000 + g, $2, now() - make_interval(hours => g) from generate_series(1, 40) g`, [debt, owner.id]);
  const seen = []; let before = null;
  for (;;) {
    const page = await owner.rpc("account_activity", { p_account_id: account, p_before: before, p_limit: 25 });
    seen.push(...page);
    if (page.length < 25) break;
    before = page.at(-1).at;
  }
  const amounts = seen.filter((a) => a.action === "charge").map((a) => a.amount);
  assert.equal(amounts.length, 70 + 40 + (await db.sql(`select count(*) as n from transactions t join debts d on d.id = t.debt_id where d.account_id = $1`, [account]))[0].n - 110);
  assert.equal(new Set(amounts.filter((a) => a > 100 && a < 171)).size, 70);
});

test("photos of removed customers are listed for the clean-up, others are not", async () => {
  const { contact } = await shop();
  await db.sql(`insert into storage.objects (bucket_id, name, created_at) values ('contact-photos', 'x/kept.jpg', now() - interval '3 days'), ('contact-photos', 'x/gone.jpg', now() - interval '3 days'), ('contact-photos', 'x/new.jpg', now())`);
  await db.sql(`update contacts set photo_path = 'x/kept.jpg' where id = $1`, [contact]);
  assert.deepEqual((await db.sql(`select * from orphan_photos()`)).map((r) => r.orphan_photos), ["x/gone.jpg"]);
  await assert.rejects(owner.sql(`select * from orphan_photos()`), /permission denied/);
});
