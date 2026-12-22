// A throwaway database with every migration applied, for the tests in this folder.
//   TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres npm run test:db
// It only ever creates and drops its own "dyonee_test_..." database, and refuses to run against a Supabase server.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/postgres";
if (/supabase\.(co|com|net)/i.test(ADMIN_URL)) throw new Error("These tests are for a local Postgres only.");

// Money is bigint. The app gets it as a number (it is far below 2^53), so the tests do too.
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(1082, (v) => v); // dates stay "YYYY-MM-DD"

/** Every migration in order. The two extensions a plain Postgres doesn't have are left out; shim.sql stands in for them. */
export function migrations(upTo = "9999") {
  const dir = join(here, "..", "migrations");
  return readdirSync(dir).filter((f) => f.endsWith(".sql") && f.slice(0, 4) <= upTo).sort()
    .map((f) => ({ name: f, sql: readFileSync(join(dir, f), "utf8").replace(/create extension if not exists pg_(cron|net);/g, "") }));
}

export async function createDatabase({ upTo } = {}) {
  const name = `dyonee_test_${randomUUID().slice(0, 8)}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.href, max: 8 });
  pool.on("error", () => null); // idle connections are closed by the server when the database is dropped
  await pool.query(readFileSync(join(here, "shim.sql"), "utf8"));
  const apply = async (list) => {
    for (const m of list) {
      try { await pool.query(m.sql); } catch (e) { throw new Error(`${m.name}: ${e.message}`); }
    }
  };
  await apply(migrations(upTo));
  return {
    url: url.href, pool, apply,
    /** As the database owner, past row-level security. */
    sql: async (text, params) => (await pool.query(text, params)).rows,
    async drop() {
      await pool.end();
      await admin.query(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}

/** A person using the app: their calls run as "authenticated" with their id, exactly like through the API. */
export async function newUser(db, email = `${randomUUID().slice(0, 8)}@example.com`, { provider = "email", confirmed = true, mailSent = false } = {}) {
  const [{ id }] = await db.sql(
    `insert into auth.users (email, raw_app_meta_data, email_confirmed_at, confirmation_sent_at) values ($1, $2, $3, $4) returning id`,
    [email, JSON.stringify({ provider, providers: [provider] }), confirmed ? new Date() : null, mailSent ? new Date() : null]);
  if (provider === "google") await db.sql(`insert into auth.identities (user_id, provider, identity_data) values ($1, 'google', $2)`, [id, JSON.stringify({ email, email_verified: true })]);
  return asRole(db, "authenticated", id, email);
}

export function asRole(db, role, id = null, email = null) {
  /** Run several calls in one transaction as this person. */
  async function session(fn) {
    const client = await db.pool.connect();
    try {
      await client.query("begin");
      await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role })]);
      await client.query(`set local role ${role}`);
      const out = await fn(async (text, params) => (await client.query(text, params)).rows, client);
      await client.query("commit");
      return out;
    } catch (e) { await client.query("rollback"); throw e; } finally { client.release(); }
  }
  const sql = (text, params) => session((q) => q(text, params));
  return {
    id, email, session, sql,
    /** Call a database function with named arguments, like supabase.rpc(). */
    async rpc(fn, args = {}) {
      const keys = Object.keys(args);
      const rows = await sql(`select * from ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})`, Object.values(args));
      const cols = rows[0] ? Object.keys(rows[0]) : [];
      return rows.length === 1 && cols.length === 1 && cols[0] === fn ? rows[0][fn] : rows;
    },
  };
}

/** A shop with one customer who owes `amount`. */
export async function shopWithDebt(user, amount = 10000, extra = {}) {
  const account = await user.rpc("create_account", { p_kind: "shop", p_name: "Test shop", p_locale: "en" });
  const debt = await addDebt(user, account, { p_amount: amount, ...extra });
  return { account, debt };
}

export const addDebt = (user, account, args = {}) => user.rpc("add_debt", {
  p_account_id: account, p_contact_name: "Yousef", p_contact_phone: "0501234567", p_direction: "owed_to_me", p_title: "", p_amount: 10000, ...args,
});

export const debtRow = async (db, id) => (await db.sql(`select * from debt_balances where id = $1`, [id]))[0];
/** "YYYY-MM-DD" today in Israel, moved by some days. */
export const day = async (db, offset = 0) => (await db.sql(`select ((now() at time zone 'Asia/Jerusalem')::date + $1::int)::text as d`, [offset]))[0].d;
