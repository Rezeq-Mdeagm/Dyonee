import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { addDebt, asRole, createDatabase, debtRow, newUser, shopWithDebt } from "./db.mjs";

let db, owner, staff, viewer, stranger, account, debt, contact;
before(async () => {
  db = await createDatabase();
  [owner, staff, viewer, stranger] = await Promise.all([1, 2, 3, 4].map(() => newUser(db)));
  ({ account, debt } = await shopWithDebt(owner, 90000));
  contact = (await debtRow(db, debt)).contact_id;
  await db.sql(`insert into account_members values ($1, $2, 'staff'), ($1, $3, 'viewer')`, [account, staff.id, viewer.id]);
});
after(() => db.drop());
const count = async (who, table) => (await who.sql(`select count(*) as n from ${table}`))[0].n;

test("members see the account, strangers and visitors see nothing", async () => {
  for (const who of [owner, staff, viewer]) for (const t of ["accounts", "contacts", "debts", "transactions", "debt_balances", "contact_balances"]) assert.equal(await count(who, t), 1, t);
  for (const t of ["accounts", "contacts", "debts", "transactions", "debt_balances", "contact_balances", "account_members", "reminders"]) assert.equal(await count(stranger, t), 0, t);
  const visitor = asRole(db, "anon");
  for (const t of ["accounts", "contacts", "debts", "transactions", "debt_balances", "account_members", "devices", "admins", "account_invites", "activity"]) await assert.rejects(count(visitor, t), /permission denied/, t);
});

test("staff can add, pay and edit; viewers and strangers can't", async () => {
  assert.equal(await staff.rpc("add_charge", { p_debt_id: debt, p_amount: 100 }), 90100);
  assert.equal(await staff.rpc("record_payment", { p_debt_id: debt, p_amount: 100 }), 90000);
  const [tx] = await db.sql(`select id from transactions where debt_id = $1 limit 1`, [debt]);
  const tries = (who) => [
    () => who.rpc("add_charge", { p_debt_id: debt, p_amount: 1 }), () => who.rpc("record_payment", { p_debt_id: debt, p_amount: 1 }),
    () => who.rpc("undo_transaction", { p_tx_id: tx.id }), () => addDebt(who, account), () => addDebt(who, account, { p_contact_id: contact }),
    () => who.rpc("update_debt", { p_debt_id: debt, p_title: "", p_due_date: null, p_contact_name: "X", p_contact_phone: "" }),
    () => who.rpc("trash_debt", { p_debt_id: debt }), () => who.rpc("trash_contact", { p_contact_id: contact }),
    () => who.rpc("restore_debt", { p_debt_id: debt }), () => who.rpc("restore_contact", { p_contact_id: contact }), () => who.rpc("log_reminder", { p_debt_id: debt, p_channel: "sms" }),
  ];
  for (const t of tries(viewer)) await assert.rejects(t(), /not allowed/);
  for (const t of tries(stranger)) await assert.rejects(t(), /not allowed|debt.gone/); // no hint whether it exists
  await assert.rejects(stranger.rpc("account_activity", { p_account_id: account }), /not allowed/);
  await assert.rejects(stranger.rpc("list_trash", { p_account_id: account }), /not allowed/);
  await assert.rejects(staff.rpc("empty_trash", { p_account_id: account }), /not allowed/);
  assert.equal((await debtRow(db, debt)).balance, 90000);
});

test("nobody can write money past the functions", async () => {
  for (const who of [owner, staff]) {
    await assert.rejects(who.sql(`insert into transactions (debt_id, kind, amount, created_by) values ($1, 'payment', 90000, $2)`, [debt, owner.id]), /permission denied/);
    await assert.rejects(who.sql(`update transactions set amount = 1 where debt_id = $1`, [debt]), /permission denied/);
    await assert.rejects(who.sql(`delete from transactions where debt_id = $1`, [debt]), /permission denied/);
    await assert.rejects(who.sql(`update debts set status = 'paid' where id = $1`, [debt]), /permission denied/);
    await assert.rejects(who.sql(`insert into debts (account_id, contact_id, direction) values ($1, $2, 'owed_to_me')`, [account, contact]), /permission denied/);
    await assert.rejects(who.sql(`update contacts set name = 'x' where id = $1`, [contact]), /permission denied/);
    await assert.rejects(who.sql(`update contacts set deleted_at = now() where id = $1`, [contact]), /permission denied/);
    await assert.rejects(who.sql(`update account_members set role = 'owner'`), /permission denied/);
    await assert.rejects(who.sql(`insert into account_members values ($1, $2, 'owner')`, [account, stranger.id]), /permission denied/);
  }
  assert.deepEqual([(await debtRow(db, debt)).balance, (await debtRow(db, debt)).status], [90000, "open"]);
});

test("what the apps still write directly works, for the right people only", async () => {
  await staff.sql(`update contacts set photo_path = 'a.jpg' where id = $1`, [contact]);
  assert.equal((await db.sql(`select photo_path from contacts where id = $1`, [contact]))[0].photo_path, "a.jpg");
  await viewer.sql(`update contacts set photo_path = 'b.jpg' where id = $1`, [contact]); // matches no row
  await stranger.sql(`update contacts set photo_path = 'b.jpg' where id = $1`, [contact]);
  assert.equal((await db.sql(`select photo_path from contacts where id = $1`, [contact]))[0].photo_path, "a.jpg");
  await owner.sql(`update accounts set name = 'Renamed' where id = $1`, [account]);
  await staff.sql(`update accounts set name = 'Hijacked' where id = $1`, [account]);
  assert.equal((await db.sql(`select name from accounts where id = $1`, [account]))[0].name, "Renamed");
  await assert.rejects(owner.sql(`update accounts set kind = 'personal' where id = $1`, [account]), /permission denied/);
});

test("a debt can't be tied to another account's customer", async () => {
  const other = await shopWithDebt(stranger);
  await assert.rejects(addDebt(stranger, other.account, { p_contact_id: contact }), /contact not in this account/);
});

test("a suspended person is locked out at once", async () => {
  await db.sql(`update auth.users set banned_until = '2999-01-01' where id = $1`, [staff.id]);
  assert.equal(await count(staff, "debts"), 0);
  assert.equal(await count(staff, "account_members"), 0);
  await assert.rejects(staff.rpc("add_charge", { p_debt_id: debt, p_amount: 1 }), /debt.gone|not allowed/);
  await db.sql(`update auth.users set banned_until = null where id = $1`, [staff.id]);
  assert.equal(await count(staff, "debts"), 1);
});

test("visitors can call only the customer's statement, and every table is protected", async () => {
  const open = await db.sql(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`);
  assert.deepEqual(open.map((f) => f.proname), ["public_statement"], "a page that a customer opens without signing in");
  const bare = await db.sql(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
  assert.deepEqual(bare, []);
  const loose = await db.sql(`select p.proname from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')`);
  assert.deepEqual(loose, [], "functions that run as the database owner must fix their search_path");
  // and that stays so for what is added later
  await db.sql(`create function added_later() returns int language sql as 'select 1'`);
  assert.equal((await db.sql(`select has_function_privilege('anon', 'added_later()', 'execute') as x`))[0].x, false);
  await db.sql(`drop function added_later()`);
});

test("admin functions refuse everyone who isn't the admin", async () => {
  for (const fn of ["admin_users()", "admin_accounts()", `admin_account_people('${account}')`, `admin_account_debts('${account}')`, `admin_delete_account('${account}')`, `admin_delete_debt('${debt}')`,
    `admin_delete_user('${viewer.id}')`, `admin_set_suspended('${viewer.id}', true)`, `admin_confirm_email('${viewer.id}')`, `admin_add_member('${account}', 'x@y.zz', 'owner')`])
    await assert.rejects(owner.sql(`select * from ${fn}`), /not_admin/, fn);
  const admin = await newUser(db, "dyonee.app@gmail.com", { provider: "google" });
  assert.ok((await admin.rpc("admin_users")).length >= 5);
  await admin.rpc("admin_delete_debt", { p_debt: debt });
  assert.equal(await debtRow(db, debt), undefined);
  await owner.rpc("restore_debt", { p_debt_id: debt });
  assert.equal((await debtRow(db, debt)).balance, 90000);
});

test("nobody becomes admin by taking the admin's address", async () => {
  const fresh = await createDatabase();
  try {
    await assert.rejects(newUser(fresh, "dyonee.app@gmail.com"), /only sign in with Google/);
    const sneaky = await newUser(fresh, "sneaky@example.com");
    await assert.rejects(fresh.sql(`update auth.users set email = 'Dyonee.App@gmail.com' where id = $1`, [sneaky.id]), /only sign in with Google/);
    await fresh.sql(`update auth.users set email = 'other@example.com' where id = $1`, [sneaky.id]);
  } finally { await fresh.drop(); }
});
