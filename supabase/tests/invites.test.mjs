import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createDatabase, newUser, shopWithDebt } from "./db.mjs";

let db, owner, account;
before(async () => { db = await createDatabase(); owner = await newUser(db, "owner@example.com"); ({ account } = await shopWithDebt(owner)); });
after(() => db.drop());
const invite = async (email, role = "staff") => { const result = await owner.rpc("invite_member", { p_account_id: account, p_email: email, p_role: role }); const row = (await owner.rpc("account_people", { p_account_id: account })).find((p) => p.email === email); return { result, id: row.invite_id, code: row.code }; };
const mine = async (user) => { const r = await user.rpc("my_invites"); return Array.isArray(r) ? r : [r]; };
const answer = (user, id, accept = true, code) => user.rpc("respond_invite", { p_invite_id: id, p_accept: accept, ...(code === undefined ? {} : { p_code: code }) });
const sees = async (user) => (await user.sql(`select count(*) as n from debts where account_id = $1`, [account]))[0].n;

test("signing up with an invited address is not enough: the code from the link is needed", async () => {
  const { result, id, code } = await invite("worker@example.com");
  assert.equal(result, "invited_new");
  assert.match(code, /^[A-HJKMNP-Z2-9]{8}$/);
  const someone = await newUser(db, "worker@example.com"); // confirmed automatically, never shown to be theirs
  const [seen] = await mine(someone);
  assert.deepEqual([seen.needs_code, seen.invited_by], [true, ""]);
  await assert.rejects(answer(someone, id, true, " "), /share.needsCode/);
  await assert.rejects(answer(someone, id, false, ""), /share.needsCode/, "nor can they throw it away");
  assert.equal(await answer(someone, id, true, "WRONG234"), null);
  assert.equal(await sees(someone), 0);
  assert.equal(await answer(someone, id, true, `${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `), account);
  assert.equal(await sees(someone), 1);
});

test("an Android app from before this update, which can't ask for the code, gets a sentence that says where to go", async () => {
  const { id } = await invite("oldapp@example.com");
  const someone = await newUser(db, "oldapp@example.com");
  for (const [locale, words] of [["ar", /رمز الدعوة.*dyonee\.vercel\.app/], ["he", /קוד הזמנה.*dyonee\.vercel\.app/], ["ru", /код.*dyonee\.vercel\.app/], ["en", /invite code.*dyonee\.vercel\.app/]]) {
    await db.sql(`update accounts set locale = $2 where id = $1`, [account, locale]);
    await assert.rejects(answer(someone, id), words);
  }
  assert.equal(await sees(someone), 0);
  assert.equal((await mine(someone)).length, 1, "the invite is still waiting");
});

test("guessing stops after ten tries; inviting again makes a new code", async () => {
  const { id, code } = await invite("guess@example.com");
  const guesser = await newUser(db, "guess@example.com");
  for (let i = 0; i < 10; i++) assert.equal(await answer(guesser, id, true, "AAAAAAA" + (i % 8 + 2)), null);
  await assert.rejects(answer(guesser, id, true, code), /share.codeBlocked/);
  const again = await invite("guess@example.com");
  assert.notEqual(again.code, code);
  assert.equal(await answer(guesser, id, true, code), null);
  assert.equal(await answer(guesser, id, true, again.code), account);
});

test("turning an invite down: a wrong code changes nothing, the right one removes it", async () => {
  const { id, code } = await invite("no-thanks@example.com");
  const person = await newUser(db, "no-thanks@example.com");
  assert.equal(await answer(person, id, false, "WRONG234"), null);
  assert.equal((await mine(person)).length, 1, "still there");
  assert.equal(await answer(person, id, false, code), account);
  assert.equal((await mine(person)).filter(Boolean).length, 0);
  assert.equal(await sees(person), 0, "and no access");
});

test("a proven address needs no code: Google, or confirmed by email", async () => {
  for (const [email, how] of [["g@example.com", { provider: "google" }], ["c@example.com", { mailSent: true }]]) {
    const { id } = await invite(email, "viewer");
    const user = await newUser(db, email, how);
    const [seen] = await mine(user);
    assert.deepEqual([seen.needs_code, seen.invited_by], [false, "owner@example.com"]);
    assert.equal(await answer(user, id), account);
  }
});

test("an invite is only for its own address, and only the owner sees the code", async () => {
  const { id, code } = await invite("someone@example.com");
  const other = await newUser(db, "other@example.com", { provider: "google" });
  await assert.rejects(answer(other, id, true, code), /share.inviteGone/);
  const viewer = await newUser(db);
  await db.sql(`insert into account_members values ($1, $2, 'viewer')`, [account, viewer.id]);
  assert.ok((await viewer.rpc("account_people", { p_account_id: account })).every((p) => p.code === null));
  await assert.rejects(viewer.sql(`select * from account_invites`), /permission denied/);
});

test("asking whether addresses use Dyonee has an hourly limit", async () => {
  const nosy = await newUser(db);
  const acc = await nosy.rpc("create_account", { p_kind: "personal", p_name: "x" });
  let answered = 0;
  await assert.rejects(async () => { for (let i = 0; i < 100; i++) { await nosy.rpc("email_has_account", { p_account_id: acc, p_email: `n${i}@example.com` }); answered++; } }, /share.tooManyLookups/);
  assert.equal(answered, 40);
  await assert.rejects(nosy.rpc("invite_member", { p_account_id: acc, p_email: "owner@example.com", p_role: "staff" }), /share.tooManyLookups/);
  await db.sql(`update private.lookups set at = now() - interval '2 hours'`);
  assert.equal(await nosy.rpc("email_has_account", { p_account_id: acc, p_email: "OWNER@example.com " }), true);
});
